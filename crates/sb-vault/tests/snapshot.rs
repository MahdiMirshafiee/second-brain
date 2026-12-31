// SPDX-License-Identifier: GPL-3.0-or-later
use std::fs;

use flate2::read::GzDecoder;
use sb_vault::Vault;
use tempfile::tempdir;

#[test]
fn restores_nested_files_without_prior_backups_or_temporary_files() {
    let root = tempdir().unwrap();
    let vault = Vault::open(root.path()).unwrap();
    let files: [(&str, &[u8]); 4] = [
        ("note.md", b"root\r\n"),
        ("notes/کار/note.md", "سلام".as_bytes()),
        ("assets/audio.wav", &[0, 255, 4]),
        (".secondbrain/settings.json", b"{}"),
    ];
    for (name, bytes) in files {
        let path = root.path().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }
    fs::create_dir(root.path().join("empty")).unwrap();
    let previous = root.path().join(vault.create_snapshot().unwrap());
    let original = fs::read(&previous).unwrap();
    let excluded = [
        "notes/.tmp-123",
        "draft.tmp.md",
        "draft.temp",
        "note.md~",
        ".note.md.swp",
    ];
    for name in excluded {
        fs::write(root.path().join(name), "partial").unwrap();
    }
    let snapshot = vault.create_snapshot().unwrap();
    assert!(snapshot.starts_with(".secondbrain/backups"));
    assert_ne!(root.path().join(&snapshot), previous);
    assert_eq!(fs::read(previous).unwrap(), original);
    let restored = tempdir().unwrap();
    let gzip = GzDecoder::new(fs::File::open(root.path().join(snapshot)).unwrap());
    tar::Archive::new(gzip).unpack(restored.path()).unwrap();
    for (name, bytes) in files {
        assert_eq!(fs::read(restored.path().join(name)).unwrap(), bytes);
    }
    assert!(restored.path().join("empty").is_dir());
    assert!(!restored.path().join(".secondbrain/backups").exists());
    for name in excluded {
        assert!(!restored.path().join(name).exists());
    }
}

#[test]
fn rejects_blocked_backup_directory_without_overwriting_it() {
    let root = tempdir().unwrap();
    let vault = Vault::open(root.path()).unwrap();
    let backups = root.path().join(".secondbrain/backups");
    fs::create_dir(root.path().join(".secondbrain")).unwrap();
    fs::write(&backups, "existing").unwrap();
    assert!(vault.create_snapshot().is_err());
    assert_eq!(fs::read(backups).unwrap(), b"existing");
}

#[cfg(unix)]
#[test]
fn unportable_path_aborts_staging_without_changing_note_or_backup() {
    let root = tempdir().unwrap();
    let vault = Vault::open(root.path()).unwrap();
    let note = root.path().join("note.md");
    fs::write(&note, "original").unwrap();
    let backup = root.path().join(vault.create_snapshot().unwrap());
    let bytes = fs::read(&backup).unwrap();
    fs::write(root.path().join("bad\\path"), "invalid").unwrap();
    assert!(vault.create_snapshot().is_err());
    assert_eq!(fs::read(note).unwrap(), b"original");
    assert_eq!(fs::read(&backup).unwrap(), bytes);
    assert_eq!(fs::read_dir(backup.parent().unwrap()).unwrap().count(), 1);
}

#[cfg(unix)]
#[test]
fn skips_source_links_and_rejects_redirected_backup_storage() {
    use std::os::unix::fs::symlink;

    let root = tempdir().unwrap();
    let outside = tempdir().unwrap();
    let vault = Vault::open(root.path()).unwrap();
    symlink(outside.path(), root.path().join("alias")).unwrap();
    let backup = root.path().join(vault.create_snapshot().unwrap());
    let gzip = GzDecoder::new(fs::File::open(backup).unwrap());
    let restored = tempdir().unwrap();
    tar::Archive::new(gzip).unpack(restored.path()).unwrap();
    assert!(!restored.path().join("alias").exists());

    let other = tempdir().unwrap();
    symlink(outside.path(), other.path().join(".secondbrain")).unwrap();
    assert!(Vault::open(other.path())
        .unwrap()
        .create_snapshot()
        .is_err());
    assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
}
