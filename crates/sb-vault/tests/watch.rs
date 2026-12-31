// SPDX-License-Identifier: GPL-3.0-or-later
use std::{
    fs,
    sync::mpsc::{Receiver, RecvTimeoutError},
    time::Duration,
};

use sb_vault::{NotePath, Vault, VaultChange, VaultError};
use tempfile::tempdir;

type Events = Receiver<Result<VaultChange, VaultError>>;
const TIMEOUT: Duration = Duration::from_secs(8);

fn next(events: &Events) -> VaultChange {
    events.recv_timeout(TIMEOUT).unwrap().unwrap()
}

fn quiet(events: &Events) {
    assert!(matches!(
        events.recv_timeout(Duration::from_millis(650)),
        Err(RecvTimeoutError::Timeout)
    ));
}

#[test]
fn reports_nested_external_changes_and_coalesces_replacement_saves() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    let mut vault = Vault::open(root).unwrap();
    let events = vault.watch().unwrap();
    fs::create_dir(root.join("notes")).unwrap();
    let note = root.join("notes/طرح.md");
    fs::write(&note, "first").unwrap();
    assert!(matches!(next(&events), VaultChange::Created {path} if path.as_str()=="notes/طرح.md"));
    fs::write(&note, "other").unwrap();
    assert!(matches!(next(&events), VaultChange::Modified {path} if path.as_str()=="notes/طرح.md"));
    let temp = root.join("notes/.tmp-editor");
    fs::write(&temp, "replacement").unwrap();
    fs::rename(temp, &note).unwrap();
    assert!(matches!(next(&events), VaultChange::Modified {path} if path.as_str()=="notes/طرح.md"));
    quiet(&events);
    let renamed = root.join("new.md");
    fs::rename(note, &renamed).unwrap();
    assert!(
        matches!(next(&events), VaultChange::Renamed {from,to} if from.as_str()=="notes/طرح.md" && to.as_str()=="new.md")
    );
    fs::remove_file(renamed).unwrap();
    assert!(matches!(next(&events), VaultChange::Deleted {path} if path.as_str()=="new.md"));
}

#[test]
fn ignores_internal_files_and_own_writes_but_reports_immediate_external_edit() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    let mut vault = Vault::open(root).unwrap();
    let events = vault.watch().unwrap();
    fs::create_dir(root.join(".secondbrain")).unwrap();
    fs::write(root.join(".secondbrain/state.md"), "internal").unwrap();
    fs::write(root.join("draft.tmp.md"), "temp").unwrap();
    let path = NotePath::try_from("note.md".to_owned()).unwrap();
    let revision = vault.create_note(&path, "created").unwrap();
    let revision = vault.save_note(&path, "saved", &revision).unwrap();
    quiet(&events);
    vault.save_note(&path, "again", &revision).unwrap();
    fs::write(root.join("note.md"), "external").unwrap();
    assert!(matches!(next(&events), VaultChange::Modified {path} if path.as_str()=="note.md"));
    quiet(&events);
}

#[test]
fn switching_vaults_disconnects_the_previous_stream() {
    let first = tempdir().unwrap();
    let second = tempdir().unwrap();
    let mut vault = Vault::open(first.path()).unwrap();
    let old = vault.watch().unwrap();
    fs::write(first.path().join("pending.md"), "pending").unwrap();
    drop(vault);
    vault = Vault::open(second.path()).unwrap();
    let current = vault.watch().unwrap();
    assert!(matches!(
        old.recv_timeout(TIMEOUT),
        Err(RecvTimeoutError::Disconnected)
    ));
    fs::write(first.path().join("old.md"), "old").unwrap();
    fs::write(second.path().join("current.md"), "new").unwrap();
    assert!(matches!(next(&current), VaultChange::Created {path} if path.as_str()=="current.md"));
    quiet(&current);
}

#[test]
fn distinguishes_renames_of_identical_notes_and_ignores_unchanged_bytes() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    for name in ["a.md", "b.md"] {
        fs::write(root.join(name), "same").unwrap();
    }
    let mut vault = Vault::open(root).unwrap();
    let events = vault.watch().unwrap();
    fs::write(root.join("a.md"), "same").unwrap();
    quiet(&events);
    fs::rename(root.join("a.md"), root.join("z.md")).unwrap();
    fs::rename(root.join("b.md"), root.join("y.md")).unwrap();
    let mut moves = Vec::new();
    for _ in 0..2 {
        let VaultChange::Renamed { from, to } = next(&events) else {
            panic!("expected rename");
        };
        moves.push((from.as_str().to_owned(), to.as_str().to_owned()));
    }
    moves.sort();
    assert_eq!(
        moves,
        [
            ("a.md".into(), "z.md".into()),
            ("b.md".into(), "y.md".into())
        ]
    );
}
