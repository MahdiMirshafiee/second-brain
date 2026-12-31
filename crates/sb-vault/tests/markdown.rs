// SPDX-License-Identifier: GPL-3.0-or-later
use std::fs;

use sb_vault::{Note, NotePath, Vault, VaultError};
use tempfile::tempdir;

fn read_fixture(source: &str) -> Note {
    let dir = tempdir().unwrap();
    let path = NotePath::try_from("کار/طرح.md".to_owned()).unwrap();
    fs::create_dir(dir.path().join("کار")).unwrap();
    let file = dir.path().join(path.as_str());
    fs::write(&file, source).unwrap();
    let note = Vault::open(dir.path()).unwrap().read_note(&path).unwrap();
    assert_eq!(note.path, path);
    assert_eq!(note.markdown, source);
    assert_eq!(fs::read(file).unwrap(), source.as_bytes());
    note
}

#[test]
fn revision_tracks_exact_bytes_including_line_endings() {
    assert_eq!(
        read_fixture("abc").revision.0,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert_ne!(read_fixture("a\n").revision, read_fixture("a\r\n").revision);
}

#[test]
fn reports_missing_files_directories_and_invalid_utf8() {
    let dir = tempdir().unwrap();
    let vault = Vault::open(dir.path()).unwrap();
    let path = NotePath::try_from("test.md".to_owned()).unwrap();
    assert!(matches!(vault.read_note(&path), Err(VaultError::NotFound)));
    let file = dir.path().join(path.as_str());
    fs::write(&file, [0xff]).unwrap();
    assert!(matches!(
        vault.read_note(&path),
        Err(VaultError::InvalidNote)
    ));
    let folder = NotePath::try_from("folder.md".to_owned()).unwrap();
    fs::create_dir(dir.path().join(folder.as_str())).unwrap();
    assert!(matches!(
        vault.read_note(&folder),
        Err(VaultError::InvalidPath)
    ));
}
