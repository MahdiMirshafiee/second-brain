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

#[test]
fn save_replaces_the_file_and_returns_the_new_revision() {
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = path("طرح.md");
    let old = vault.create_note(&note, "original").unwrap();
    let previous = dir.path().join("previous");
    fs::hard_link(dir.path().join(note.as_str()), &previous).unwrap();
    let source = "---\r\nid: 7\r\n---\r\nجدید";
    let new = vault.save_note(&note, source, &old).unwrap();
    let saved = vault.read_note(&note).unwrap();
    assert_eq!(saved.markdown, source);
    assert_eq!(saved.revision, new);
    assert_ne!(old, new);
    assert_eq!(fs::read_to_string(previous).unwrap(), "original");
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
}

#[test]
fn stale_saves_preserve_external_edits_and_never_resurrect_deleted_notes() {
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = path("test.md");
    let old = vault.create_note(&note, "original").unwrap();
    let file = dir.path().join(note.as_str());
    fs::write(&file, "external").unwrap();
    assert!(matches!(
        vault.save_note(&note, "new", &old),
        Err(VaultError::RevisionConflict)
    ));
    assert_eq!(fs::read_to_string(&file).unwrap(), "external");
    fs::remove_file(file).unwrap();
    assert!(matches!(
        vault.save_note(&note, "new", &old),
        Err(VaultError::NotFound)
    ));
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
}

#[test]
fn concurrent_saves_from_one_revision_have_one_winner() {
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = path("test.md");
    let old = vault.create_note(&note, "original").unwrap();
    let barrier = std::sync::Barrier::new(2);
    let save = |value| {
        let other = Vault::open(dir.path()).unwrap();
        barrier.wait();
        other.save_note(&note, value, &old)
    };
    let results = std::thread::scope(|s| {
        let first = s.spawn(|| save("first"));
        let second = save("second");
        [first.join().unwrap(), second]
    });
    let saved = vault.read_note(&note).unwrap();
    assert_eq!(
        results
            .iter()
            .filter(|r| matches!(r, Err(VaultError::RevisionConflict)))
            .count(),
        1
    );
    assert_eq!(
        results.into_iter().find_map(Result::ok),
        Some(saved.revision)
    );
}

#[cfg(unix)]
#[test]
fn save_preserves_file_mode_and_rejects_read_only_notes() {
    use std::os::unix::fs::PermissionsExt;
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let note = path("private.md");
    let file = dir.path().join(note.as_str());
    let old = vault.create_note(&note, "old").unwrap();
    fs::set_permissions(&file, fs::Permissions::from_mode(0o640)).unwrap();
    let new = vault.save_note(&note, "new", &old).unwrap();
    assert_eq!(
        fs::metadata(&file).unwrap().permissions().mode() & 0o777,
        0o640
    );
    fs::set_permissions(&file, fs::Permissions::from_mode(0o400)).unwrap();
    assert!(matches!(
        vault.save_note(&note, "blocked", &new),
        Err(VaultError::PermissionDenied)
    ));
    assert_eq!(fs::read_to_string(file).unwrap(), "new");
}
