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
fn preserves_bom_custom_fields_id_comments_and_mixed_line_endings() {
    let yaml = "id: 'legacy-007' # keep\r\ntitle: سلام\r\ncustom:\r\n  tags: [rust, فارسی]\r\n  text: |\r\n    ---\r\n";
    let prefix = format!("\u{feff}---\r\n{yaml}---\r\n");
    let body = "# یادداشت\n```yaml\r\n---\r\nid: example\r\n---\r\n```";
    let note = read_fixture(&format!("{prefix}{body}"));
    let parts = note.parts().unwrap();
    assert_eq!(parts.yaml, Some(yaml));
    assert_eq!(parts.prefix, prefix);
    assert_eq!(parts.body, body);
    assert_eq!(format!("{}{}", parts.prefix, parts.body), note.markdown);
}

#[test]
fn leaves_plain_markdown_and_fenced_yaml_in_the_body() {
    for source in [
        "",
        "سلام\r\n",
        "Title\n---\n",
        "```yaml\n---\nx: 1\n---\n```",
        " ---\n",
    ] {
        let note = read_fixture(source);
        let parts = note.parts().unwrap();
        assert_eq!(parts.yaml, None);
        assert_eq!(parts.prefix, "");
        assert_eq!(parts.body, source);
    }
}

#[test]
fn preserves_empty_and_comment_only_frontmatter_and_closing_fence_at_eof() {
    for yaml in ["", "# comment\n", "key: value\n"] {
        let note = read_fixture(&format!("---\n{yaml}..."));
        let parts = note.parts().unwrap();
        assert_eq!(parts.yaml, Some(yaml));
        assert_eq!(parts.prefix, note.markdown);
        assert!(parts.body.is_empty());
    }
}

#[test]
fn malformed_yaml_is_reported_without_discarding_the_source() {
    for source in [
        "---\nid: 7\n",
        "---\nitems: [x,\n---\nمتن",
        "---\nid: a\nid: b\n---\n",
        "---\n- list\n---\n",
    ] {
        let note = read_fixture(source);
        assert!(
            matches!(note.parts(), Err(VaultError::InvalidNote)),
            "{source:?}"
        );
        assert_eq!(note.markdown, source);
    }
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
