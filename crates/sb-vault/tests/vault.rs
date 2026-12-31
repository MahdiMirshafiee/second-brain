// SPDX-License-Identifier: GPL-3.0-or-later
use std::fs;

use sb_vault::{NotePath, Vault, VaultError};
use tempfile::tempdir;

#[test]
fn lists_nested_notes_with_duplicate_basenames_in_stable_order() {
    let root = tempdir().unwrap();
    let vault = Vault::open(root.path()).unwrap();
    assert!(vault.list_notes().unwrap().is_empty());

    for path in ["کار/طرح.md", "notes/sub/طرح.md", "notes/طرح.md", "root.md"] {
        let file = root.path().join(path);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, "سلام").unwrap();
    }
    fs::create_dir(root.path().join("empty.md")).unwrap();
    let notes = vault.list_notes().unwrap();
    assert_eq!(
        notes.iter().map(NotePath::as_str).collect::<Vec<_>>(),
        ["notes/sub/طرح.md", "notes/طرح.md", "root.md", "کار/طرح.md"]
    );
    assert_eq!(vault.list_notes().unwrap(), notes);
}

#[test]
fn rejects_missing_and_non_directory_roots() {
    let root = tempdir().unwrap();
    let file = root.path().join("file.md");
    assert!(matches!(Vault::open(&file), Err(VaultError::NotFound)));
    fs::write(&file, "").unwrap();
    assert!(matches!(Vault::open(file), Err(VaultError::InvalidPath)));
}

#[test]
fn ignores_metadata_editor_artifacts_and_unrelated_files() {
    let root = tempdir().unwrap();
    for path in [
        ".secondbrain/backups/hidden.md",
        "notes/.SecondBrain/state.md",
        "draft.tmp.md",
        "draft.temp.md",
        "draft.md~",
        ".#draft.md",
        "._draft.md",
        "~$draft.md",
        ".tmp123.md",
        "plain.txt",
        "draft.md.swp",
        ".md",
        "#ideas.md",
        ".hidden.md",
        "notes/real.md",
    ] {
        let file = root.path().join(path);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, "").unwrap();
    }
    let notes = Vault::open(root.path()).unwrap().list_notes().unwrap();
    assert_eq!(
        notes.iter().map(NotePath::as_str).collect::<Vec<_>>(),
        ["#ideas.md", ".hidden.md", "notes/real.md"]
    );
}

#[test]
fn rejects_absolute_and_escaping_note_paths() {
    let root = tempdir().unwrap();
    let external = root.path().join("outside.md");
    fs::write(&external, "").unwrap();
    for path in [
        external.to_str().unwrap(),
        "../outside.md",
        "nested/../../outside.md",
        "C:/outside.md",
        r"..\outside.md",
        ".SecondBrain/private.md",
    ] {
        assert!(matches!(
            NotePath::try_from(path.to_owned()),
            Err(VaultError::InvalidPath)
        ));
    }
}

#[cfg(any(unix, windows))]
#[test]
fn skips_file_and_directory_links_and_cycles() {
    #[cfg(unix)]
    use std::os::unix::fs::{symlink as symlink_dir, symlink as symlink_file};
    #[cfg(windows)]
    use std::os::windows::fs::{symlink_dir, symlink_file};

    let root = tempdir().unwrap();
    let outside = tempdir().unwrap();
    let secret = outside.path().join("secret.md");
    fs::write(&secret, "").unwrap();
    fs::write(root.path().join("safe.md"), "").unwrap();
    symlink_file(&secret, root.path().join("alias.md")).unwrap();
    symlink_dir(outside.path(), root.path().join("escape")).unwrap();
    symlink_dir(root.path(), root.path().join("loop")).unwrap();

    let vault = Vault::open(root.path()).unwrap();
    let revision = vault
        .read_note(&NotePath::try_from("safe.md".to_owned()).unwrap())
        .unwrap()
        .revision;
    assert!(matches!(
        vault.create_note(
            &NotePath::try_from("escape/new.md".to_owned()).unwrap(),
            "unsafe"
        ),
        Err(VaultError::InvalidPath)
    ));
    assert!(!outside.path().join("new.md").exists());
    for alias in ["alias.md", "escape/secret.md", "loop/safe.md"] {
        let path = NotePath::try_from(alias.to_owned()).unwrap();
        assert!(matches!(
            vault.save_note(&path, "unsafe", &revision),
            Err(VaultError::InvalidPath)
        ));
        assert!(matches!(
            vault.read_note(&path),
            Err(VaultError::InvalidPath)
        ));
    }
    assert_eq!(fs::read_to_string(secret).unwrap(), "");
    let notes = vault.list_notes().unwrap();
    assert_eq!(notes.len(), 1);
    assert_eq!(notes[0].as_str(), "safe.md");
}

#[cfg(unix)]
#[test]
fn replacing_the_root_path_does_not_redirect_an_open_vault() {
    use std::os::unix::fs::symlink;
    let parent = tempdir().unwrap();
    let root = parent.path().join("vault");
    fs::create_dir(&root).unwrap();
    fs::write(root.join("inside.md"), "").unwrap();
    fs::write(parent.path().join("outside.md"), "").unwrap();
    let vault = Vault::open(&root).unwrap();
    fs::rename(&root, parent.path().join("moved")).unwrap();
    symlink(parent.path(), &root).unwrap();
    let notes = vault.list_notes().unwrap();
    assert_eq!(notes.len(), 1);
    assert_eq!(notes[0].as_str(), "inside.md");
}
