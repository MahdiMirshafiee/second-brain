// SPDX-License-Identifier: GPL-3.0-or-later
use std::fs;

use sb_vault::{NotePath, Vault, VaultError};
use tempfile::tempdir;

fn path(name: &str) -> NotePath {
    NotePath::try_from(name.to_owned()).unwrap()
}

#[test]
fn create_preserves_bytes_and_never_overwrites_an_existing_note() {
    let dir = tempdir().unwrap();
    let folder = dir.path().join("کار");
    fs::create_dir(&folder).unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = path("کار/طرح.md");
    let source = "---\r\nid: 7\r\n---\r\nسلام";
    let revision = vault.create_note(&note, source).unwrap();
    assert_eq!(vault.read_note(&note).unwrap().revision, revision);
    assert!(matches!(
        vault.create_note(&note, "other"),
        Err(VaultError::AlreadyExists)
    ));
    assert_eq!(fs::read(folder.join("طرح.md")).unwrap(), source.as_bytes());
    assert_eq!(fs::read_dir(folder).unwrap().count(), 1);
}

#[test]
fn create_rejects_missing_parents_and_temporary_names() {
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    assert!(matches!(
        vault.create_note(&path("missing/a.md"), ""),
        Err(VaultError::NotFound)
    ));
    assert!(matches!(
        vault.create_note(&path(".tmp-a.md"), ""),
        Err(VaultError::InvalidPath)
    ));
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
}
