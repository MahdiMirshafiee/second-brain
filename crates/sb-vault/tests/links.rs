// SPDX-License-Identifier: GPL-3.0-or-later
use std::fs;

use sb_vault::{NotePath, Vault};
use serde_json::{json, Value};
use tempfile::tempdir;

fn graph(vault: &Vault) -> Value {
    serde_json::to_value(vault.link_graph().unwrap()).unwrap()
}

#[test]
fn resolves_only_explicit_prose_links_including_cycles_and_self_links() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    fs::create_dir(root.join("طرح")).unwrap();
    fs::write(root.join("طرح/روز.md"), "[[A]]").unwrap();
    fs::write(
        root.join("A.md"),
        r#"---
title: "[[metadata]]"
---
[[A]] [[روز|امروز]] [[طرح/روز.md]] [[طرح/روز]] [[../escape]]
`[[inline]]` \[[escaped]]

    [[indented]]

~~~md
[[fenced]]
~~~
"#,
    )
    .unwrap();
    let vault = Vault::open(root).unwrap();
    let day = json!({"source":"A.md","status":"resolved","target":"طرح/روز.md"});
    assert_eq!(
        graph(&vault)["links"],
        json!([
            {"source":"A.md","status":"resolved","target":"A.md"},
            day, day, day,
            {"source":"A.md","status":"missing","title":"../escape"},
            {"source":"طرح/روز.md","status":"resolved","target":"A.md"}
        ])
    );
}

#[test]
fn recomputes_both_ends_after_save_rename_and_removal() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    fs::create_dir(root.join("b")).unwrap();
    fs::write(root.join("b/x.md"), "[[a]]").unwrap();
    fs::write(root.join("x.md"), "").unwrap();
    let vault = Vault::open(root).unwrap();
    let a = NotePath::try_from("a.md".to_owned()).unwrap();
    let revision = vault.create_note(&a, "[[x]] [[x.md]]").unwrap();
    assert_eq!(
        graph(&vault)["links"][0],
        json!({
            "source":"a.md","status":"ambiguous","title":"x","candidates":["b/x.md","x.md"]
        })
    );
    assert_eq!(graph(&vault)["links"][1]["target"], "x.md");
    fs::rename(root.join("b/x.md"), root.join("b/y.md")).unwrap();
    vault.save_note(&a, "[[y]]", &revision).unwrap();
    assert_eq!(
        graph(&vault)["links"],
        json!([
            {"source":"a.md","status":"resolved","target":"b/y.md"},
            {"source":"b/y.md","status":"resolved","target":"a.md"}
        ])
    );
    fs::remove_file(root.join("b/y.md")).unwrap();
    assert_eq!(
        graph(&vault),
        json!({
            "nodes":["a.md","x.md"],
            "links":[{"source":"a.md","status":"missing","title":"y"}]
        })
    );
}
