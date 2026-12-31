// SPDX-License-Identifier: GPL-3.0-or-later
use std::{
    io::{self, Write},
    path::Path,
};

use cap_std::{
    ambient_authority,
    fs::{Dir, OpenOptions},
};

use uuid::Uuid;

use crate::{valid_component, Note, NotePath, Revision, VaultError};

/// An open directory handle. Only the user-selected root needs ambient access.
pub struct Vault {
    root: Dir,
}

impl Vault {
    pub fn open(root: impl AsRef<Path>) -> Result<Self, VaultError> {
        let root = Dir::open_ambient_dir(root, ambient_authority())?;
        if !root.dir_metadata()?.is_dir() {
            return Err(VaultError::InvalidPath);
        }
        Ok(Self { root })
    }

    // Resolve each parent relative to its handle, rejecting aliases into reserved folders.
    fn note_parent<'a>(&self, path: &'a NotePath) -> Result<(Dir, &'a str), VaultError> {
        let mut dir = self.root.try_clone()?;
        let mut name = path.as_str();
        while let Some((part, rest)) = name.split_once('/') {
            if !dir.symlink_metadata(part)?.is_dir() {
                return Err(VaultError::InvalidPath);
            }
            dir = dir.open_dir(part)?;
            name = rest;
        }
        Ok((dir, name))
    }

    /// Read the exact UTF-8 source, even if its YAML needs repair.
    pub fn read_note(&self, path: &NotePath) -> Result<Note, VaultError> {
        let (dir, name) = self.note_parent(path)?;
        if !dir.symlink_metadata(name)?.is_file() {
            return Err(VaultError::InvalidPath);
        }
        let markdown = dir.read_to_string(name)?;
        Ok(Note {
            path: path.clone(),
            revision: Revision::from_markdown(&markdown),
            markdown,
        })
    }

    /// Publish complete contents only if the destination is still unoccupied.
    pub fn create_note(&self, path: &NotePath, markdown: &str) -> Result<Revision, VaultError> {
        let (dir, name) = self.note_parent(path)?;
        if !is_note(name) {
            return Err(VaultError::InvalidPath);
        }
        let staged = StagedNote::write(&dir, markdown.as_bytes())?;
        // Unlike rename, linking fails atomically if another creator won the race.
        dir.hard_link(&staged.name, &dir, name)?;
        Ok(Revision::from_markdown(markdown))
    }

    /// Return portable paths in lexical order. Ignore symlinks, including internal
    /// aliases, so a note has one path and cycles cannot recurse indefinitely.
    pub fn list_notes(&self) -> Result<Vec<NotePath>, VaultError> {
        let mut notes = Vec::new();
        let mut pending = vec![String::new()];
        while let Some(prefix) = pending.pop() {
            let directory = if prefix.is_empty() { "." } else { &prefix };
            for entry in self.root.read_dir(directory)? {
                let entry = entry?;
                let Ok(name) = entry.file_name().into_string() else {
                    // The IPC contract requires lossless UTF-8 paths.
                    continue;
                };
                if !valid_component(&name) {
                    continue;
                }
                let kind = entry.file_type()?;
                if kind.is_dir() {
                    pending.push(format!("{prefix}{name}/"));
                } else if kind.is_file() && is_note(&name) {
                    notes.push(NotePath::try_from(format!("{prefix}{name}"))?);
                }
            }
        }
        notes.sort_unstable_by(|a, b| a.as_str().cmp(b.as_str()));
        Ok(notes)
    }
}

fn is_note(name: &str) -> bool {
    let Some(stem) = name.strip_suffix(".md") else {
        return false;
    };
    !stem.is_empty()
        && !stem.starts_with("~$")
        && !stem.starts_with(".#")
        && !stem.starts_with("._")
        && !stem.starts_with(".tmp")
        && !stem.ends_with(".tmp")
        && !stem.ends_with(".temp")
}

impl From<io::Error> for VaultError {
    fn from(error: io::Error) -> Self {
        match error.kind() {
            io::ErrorKind::AlreadyExists => Self::AlreadyExists,
            io::ErrorKind::InvalidData => Self::InvalidNote,
            io::ErrorKind::NotFound => Self::NotFound,
            io::ErrorKind::NotADirectory | io::ErrorKind::InvalidInput => Self::InvalidPath,
            io::ErrorKind::PermissionDenied => Self::PermissionDenied,
            _ => Self::Io,
        }
    }
}

struct StagedNote<'a> {
    dir: &'a Dir,
    name: String,
}

impl<'a> StagedNote<'a> {
    fn write(dir: &'a Dir, bytes: &[u8]) -> io::Result<Self> {
        let name = format!(".tmp-{}", Uuid::new_v4());
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use cap_std::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = dir.open_with(&name, &options)?;
        let staged = Self { dir, name };
        file.write_all(bytes)?;
        file.sync_all()?;
        Ok(staged)
    }
}

impl Drop for StagedNote<'_> {
    fn drop(&mut self) {
        if let Err(error) = self.dir.remove_file(&self.name) {
            if error.kind() != io::ErrorKind::NotFound {
                tracing::warn!(kind = ?error.kind(), "failed to remove staged note");
            }
        }
    }
}
