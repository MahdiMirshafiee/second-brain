// SPDX-License-Identifier: GPL-3.0-or-later
use std::{io, path::Path};

use cap_std::{ambient_authority, fs::Dir};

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

    /// Read the exact UTF-8 source, even if its YAML needs repair.
    pub fn read_note(&self, path: &NotePath) -> Result<Note, VaultError> {
        let relative = path.as_str();
        // Keep reads consistent with listing, including aliases into reserved folders.
        for (end, _) in relative.match_indices('/') {
            if !self.root.symlink_metadata(&relative[..end])?.is_dir() {
                return Err(VaultError::InvalidPath);
            }
        }
        if !self.root.symlink_metadata(relative)?.is_file() {
            return Err(VaultError::InvalidPath);
        }
        let markdown = self.root.read_to_string(relative)?;
        Ok(Note {
            path: path.clone(),
            revision: Revision::from_markdown(&markdown),
            markdown,
        })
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
            io::ErrorKind::InvalidData => Self::InvalidNote,
            io::ErrorKind::NotFound => Self::NotFound,
            io::ErrorKind::NotADirectory | io::ErrorKind::InvalidInput => Self::InvalidPath,
            io::ErrorKind::PermissionDenied => Self::PermissionDenied,
            _ => Self::Io,
        }
    }
}
