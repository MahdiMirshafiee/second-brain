// SPDX-License-Identifier: GPL-3.0-or-later
mod snapshot;
mod watch;

use std::{
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use cap_std::{
    ambient_authority,
    fs::{Dir, File, OpenOptions},
};
use uuid::Uuid;

use crate::{valid_component, Note, NotePath, Revision, VaultError};

/// An open directory handle. Only the user-selected root needs ambient access.
pub struct Vault {
    root: Dir,
    location: PathBuf,
    watcher: Option<watch::Watch>,
}

impl Vault {
    pub fn open(root: impl AsRef<Path>) -> Result<Self, VaultError> {
        let location = std::fs::canonicalize(root)?;
        let root = Dir::open_ambient_dir(&location, ambient_authority())?;
        if !root.dir_metadata()?.is_dir() {
            return Err(VaultError::InvalidPath);
        }
        Ok(Self {
            root,
            location,
            watcher: None,
        })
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
        let staged = StagedFile::write(&dir, |file| file.write_all(markdown.as_bytes()))?;
        // Unlike rename, linking fails atomically if another creator won the race.
        self.publish(path, &staged, || dir.hard_link(&staged.name, &dir, name))?;
        Ok(Revision::from_markdown(markdown))
    }

    /// Replace the note only if the stored bytes still match the editor's revision.
    pub fn save_note(
        &self,
        path: &NotePath,
        markdown: &str,
        expected_revision: &Revision,
    ) -> Result<Revision, VaultError> {
        self.save_from(path, markdown.as_bytes(), expected_revision)?;
        Ok(Revision::from_markdown(markdown))
    }

    fn save_from(
        &self,
        path: &NotePath,
        mut source: impl Read,
        expected_revision: &Revision,
    ) -> Result<(), VaultError> {
        let (dir, name) = self.note_parent(path)?;
        let metadata = dir.symlink_metadata(name)?;
        if !metadata.is_file() || !is_note(name) {
            return Err(VaultError::InvalidPath);
        }
        let permissions = metadata.permissions();
        if permissions.readonly() {
            return Err(VaultError::PermissionDenied);
        }
        let mut staged = StagedFile::write(&dir, |file| {
            io::copy(&mut source, file)?;
            file.set_permissions(permissions)
        })?;

        // Serialize the final check and rename across independently opened vaults
        // in this process. External editors do not participate in this lock.
        static COMMIT: Mutex<()> = Mutex::new(());
        let _guard = COMMIT.lock().map_err(|_| VaultError::Io)?;
        if !dir.symlink_metadata(name)?.is_file() {
            return Err(VaultError::InvalidPath);
        }
        let current = dir.read_to_string(name)?;
        if Revision::from_markdown(&current) != *expected_revision {
            return Err(VaultError::RevisionConflict);
        }
        self.publish(path, &staged, || dir.rename(&staged.name, &dir, name))?;
        staged.published = true;
        Ok(())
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
    !stem.is_empty() && !temporary(stem)
}

fn temporary(name: &str) -> bool {
    name.starts_with("~$")
        || name.starts_with(".#")
        || name.starts_with("._")
        || name.starts_with(".tmp")
        || name.ends_with(".tmp")
        || name.ends_with(".temp")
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

struct StagedFile<'a> {
    dir: &'a Dir,
    name: String,
    published: bool,
}

impl<'a> StagedFile<'a> {
    fn write(dir: &'a Dir, write: impl FnOnce(&mut File) -> io::Result<()>) -> io::Result<Self> {
        let name = format!(".tmp-{}", Uuid::new_v4());
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use cap_std::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = dir.open_with(&name, &options)?;
        let staged = Self {
            dir,
            name,
            published: false,
        };
        write(&mut file)?;
        file.sync_all()?;
        Ok(staged)
    }
}

impl Drop for StagedFile<'_> {
    fn drop(&mut self) {
        if self.published {
            return;
        }
        if let Err(error) = self.dir.remove_file(&self.name) {
            if error.kind() != io::ErrorKind::NotFound {
                tracing::warn!(kind = ?error.kind(), "failed to remove staged file");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn interrupted_write_discards_partial_file_and_keeps_original() {
        let root = tempfile::tempdir().unwrap();
        let vault = Vault::open(root.path()).unwrap();
        let path = NotePath::try_from("note.md".to_owned()).unwrap();
        let revision = vault.create_note(&path, "original").unwrap();
        let file = root.path().join(path.as_str());
        // A real file opened write-only fails to read after the first chunk.
        let unreadable = fs::OpenOptions::new().write(true).open(&file).unwrap();
        let source = "partial".as_bytes().chain(unreadable);
        assert!(vault.save_from(&path, source, &revision).is_err());
        assert_eq!(fs::read_to_string(file).unwrap(), "original");
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
    }
}
