// SPDX-License-Identifier: GPL-3.0-or-later
use sb_vault::{LinkGraph, Note, NotePath, Revision, VaultChange, VaultCommand, VaultError};
use serde::{de::DeserializeOwned, Serialize};
use serde_json::{from_value, to_value, Value};

fn round_trip<T: DeserializeOwned + Serialize>(value: &Value) {
    let decoded: T = from_value(value.clone()).unwrap();
    assert_eq!(&to_value(decoded).unwrap(), value);
}

#[test]
fn desktop_contracts_round_trip_without_field_changes() {
    let examples: Value = serde_json::from_str(include_str!("contracts.json")).unwrap();
    round_trip::<Vec<VaultCommand>>(&examples["commands"]);
    round_trip::<Vec<VaultChange>>(&examples["changes"]);
    round_trip::<Vec<VaultError>>(&examples["errors"]);
    let results = &examples["results"];
    round_trip::<bool>(&results["select_vault"]);
    round_trip::<Vec<NotePath>>(&results["list_notes"]);
    round_trip::<Note>(&results["read_note"]);
    round_trip::<Revision>(&results["create_note"]);
    round_trip::<Revision>(&results["save_note"]);
    round_trip::<LinkGraph>(&results["link_graph"]);
}

#[test]
fn rejects_invalid_note_paths_at_deserialization() {
    for path in [
        "",
        ".md",
        "a/.md",
        "a.txt",
        "/a.md",
        "C:/a.md",
        "a\\b.md",
        "a//b.md",
        "./a.md",
        "a/../b.md",
        ".secondbrain/a.md",
        "a\0.md",
    ] {
        assert!(
            from_value::<NotePath>(Value::from(path)).is_err(),
            "{path:?}"
        );
    }
}

#[test]
fn save_requires_a_revision_and_rejects_unknown_fields() {
    for args in [
        serde_json::json!({"path":"a.md","markdown":""}),
        serde_json::json!({"path":"a.md","markdown":"","expectedRevision":"v1","root":"/"}),
    ] {
        assert!(
            from_value::<VaultCommand>(serde_json::json!({"command":"save_note","args":args}))
                .is_err()
        );
    }
}
