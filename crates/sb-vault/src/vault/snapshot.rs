// SPDX-License-Identifier: GPL-3.0-or-later
use std::{
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

use cap_std::fs::Dir;
use flate2::{write::GzEncoder, Compression};
use tar::{Builder, EntryType, Header};
use uuid::Uuid;

use super::{temporary, StagedFile, Vault, VaultError};

impl Vault {
    /// Back up regular files and directories, returning the vault-relative archive path.
    /// Pause edits for a consistent view across files. Symlinks are never archived.
    pub fn create_snapshot(&self) -> Result<PathBuf, VaultError> {
        let metadata = ensure_dir(&self.root, ".secondbrain")?;
        let backups = ensure_dir(&metadata, "backups")?;
        let staged = StagedFile::write(&backups, |file| {
            let mut archive = Builder::new(GzEncoder::new(file, Compression::default()));
            append_tree(&self.root, Path::new(""), &mut archive)?;
            archive.into_inner()?.finish()?;
            Ok(())
        })?;
        let name = format!("{}.tar.gz", Uuid::new_v4());
        backups.hard_link(&staged.name, &backups, &name)?;
        Ok(Path::new(".secondbrain/backups").join(name))
    }
}

fn ensure_dir(parent: &Dir, name: &str) -> Result<Dir, VaultError> {
    if let Err(error) = parent.create_dir(name) {
        if error.kind() != io::ErrorKind::AlreadyExists {
            return Err(error.into());
        }
    }
    if !parent.symlink_metadata(name)?.is_dir() {
        return Err(VaultError::InvalidPath);
    }
    Ok(parent.open_dir(name)?)
}

fn append_tree(dir: &Dir, prefix: &Path, archive: &mut Builder<impl Write>) -> io::Result<()> {
    for entry in dir.entries()? {
        let entry = entry?;
        let name = entry
            .file_name()
            .into_string()
            .map_err(|_| io::ErrorKind::InvalidInput)?;
        if name.contains(['\\', ':']) {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        let is_backup_dir = prefix.as_os_str().eq_ignore_ascii_case(".secondbrain")
            && name.eq_ignore_ascii_case("backups");
        if is_backup_dir
            || temporary(name.strip_suffix(".md").unwrap_or(&name))
            || name.ends_with('~')
            || name.ends_with(".swp")
            || name.ends_with(".swo")
        {
            continue;
        }

        let path = prefix.join(&name);
        let kind = entry.file_type()?;
        let mut header = Header::new_gnu();
        if kind.is_dir() {
            header.set_entry_type(EntryType::Directory);
            header.set_mode(0o700);
            header.set_size(0);
            archive.append_data(&mut header, &path, io::empty())?;
            append_tree(&entry.open_dir()?, &path, archive)?;
        } else if kind.is_file() {
            let file = entry.open()?;
            let size = file.metadata()?.len();
            header.set_mode(0o600);
            header.set_size(size);
            // Never publish a tar entry whose payload differs from its declared size.
            let mut data = file.take(size);
            archive.append_data(&mut header, &path, &mut data)?;
            if data.limit() != 0 || data.into_inner().metadata()?.len() != size {
                return Err(io::Error::other("file size changed during snapshot"));
            }
        }
    }
    Ok(())
}
