// SPDX-License-Identifier: GPL-3.0-or-later
use std::{
    collections::{BTreeMap, BTreeSet},
    io::{self, Read},
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    thread,
    time::Duration,
};

use cap_fs_ext::MetadataExt;
use cap_std::fs::File;
use notify::{Config, RecommendedWatcher, RecursiveMode, Watcher};
use sha2::{Digest, Sha256};

use super::{NotePath, StagedFile, Vault, VaultError};
use crate::VaultChange;

const CAPACITY: usize = 128;

type Index = BTreeMap<String, Stamp>;

#[derive(Clone)]
struct Stamp {
    id: (u64, u64),
    digest: [u8; 32],
}

impl Stamp {
    fn read(mut file: File) -> io::Result<Self> {
        let metadata = file.metadata()?;
        let mut hash = Sha256::new();
        let mut buffer = [0; 16384];
        loop {
            let count = file.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            hash.update(&buffer[..count]);
        }
        Ok(Self {
            id: (metadata.dev(), metadata.ino()),
            digest: hash.finalize().into(),
        })
    }
}

pub(super) struct Watch {
    index: Arc<Mutex<Index>>,
    _backend: RecommendedWatcher,
}

impl Vault {
    /// Start a fresh event stream. Dropping or replacing the vault stops its watcher.
    pub fn watch(&mut self) -> Result<mpsc::Receiver<Result<VaultChange, VaultError>>, VaultError> {
        let (events, receiver) = mpsc::channel();
        let errors = events.clone();
        // Native events are hints. A full queue triggers complete reconciliation.
        let (wake, pending) = mpsc::sync_channel(CAPACITY);
        let mut backend = RecommendedWatcher::new(
            move |event: notify::Result<notify::Event>| {
                let hint = match event {
                    Ok(event) if event.kind.is_access() => return,
                    Err(error) => {
                        tracing::warn!(?error, "vault watcher failed");
                        let _ = errors.send(Err(VaultError::Io));
                        None
                    }
                    Ok(event) if event.need_rescan() || event.paths.is_empty() => None,
                    Ok(event) => Some(event.paths),
                };
                let _ = wake.try_send(hint);
            },
            Config::default().with_follow_symlinks(false),
        )
        .map_err(watch_error)?;
        backend
            .watch(&self.location, RecursiveMode::Recursive)
            .map_err(watch_error)?;

        let index = Arc::new(Mutex::new(self.scan(&Index::new(), None)?));
        let state = Arc::downgrade(&index);
        let vault = Self {
            root: self.root.try_clone()?,
            location: self.location.clone(),
            watcher: None,
        };
        thread::Builder::new()
            .name("vault-watch".into())
            .spawn(move || {
                while let Ok(first) = pending.recv() {
                    thread::sleep(Duration::from_millis(100));
                    let Some(state) = state.upgrade() else {
                        break;
                    };
                    let mut batch = vec![first];
                    batch.extend(pending.try_iter().take(CAPACITY));
                    let dirty = vault.dirty_paths(batch);
                    match vault.refresh(&state, dirty.as_ref()) {
                        Ok(changes) => {
                            for change in changes {
                                if events.send(Ok(change)).is_err() {
                                    return;
                                }
                            }
                        }
                        Err(error) => {
                            tracing::warn!(?error, "vault scan failed");
                            if events.send(Err(error)).is_err() {
                                return;
                            }
                        }
                    }
                }
            })?;
        self.watcher = Some(Watch {
            index,
            _backend: backend,
        });
        Ok(receiver)
    }

    // Publish and advance the baseline under the same lock as reconciliation.
    pub(super) fn publish(
        &self,
        path: &NotePath,
        staged: &StagedFile<'_>,
        commit: impl FnOnce() -> io::Result<()>,
    ) -> Result<(), VaultError> {
        if let Some(watch) = &self.watcher {
            let stamp = Stamp::read(staged.dir.open(&staged.name)?)?;
            let mut index = watch.index.lock().map_err(|_| VaultError::Io)?;
            commit()?;
            index.insert(path.as_str().to_owned(), stamp);
        } else {
            commit()?;
        }
        Ok(())
    }

    fn dirty_paths(&self, batch: Vec<Option<Vec<PathBuf>>>) -> Option<BTreeSet<PathBuf>> {
        if batch.len() >= CAPACITY {
            return None;
        }
        let mut dirty = BTreeSet::new();
        for paths in batch {
            for path in paths? {
                let relative = path.strip_prefix(&self.location).ok()?;
                if relative.extension()? != "md" {
                    return None;
                }
                dirty.insert(relative.to_owned());
            }
        }
        Some(dirty)
    }

    fn scan(
        &self,
        previous: &Index,
        dirty: Option<&BTreeSet<PathBuf>>,
    ) -> Result<Index, VaultError> {
        let mut index = Index::new();
        for path in self.list_notes()? {
            if let Some(old) = previous.get(path.as_str()) {
                if dirty.is_some_and(|paths| !paths.contains(std::path::Path::new(path.as_str()))) {
                    index.insert(path.0, old.clone());
                    continue;
                }
            }
            let (dir, name) = self.note_parent(&path)?;
            if !dir.symlink_metadata(name)?.is_file() {
                return Err(VaultError::InvalidPath);
            }
            let stamp = Stamp::read(dir.open(name)?)?;
            index.insert(path.0, stamp);
        }
        Ok(index)
    }

    fn refresh(
        &self,
        state: &Mutex<Index>,
        dirty: Option<&BTreeSet<PathBuf>>,
    ) -> Result<Vec<VaultChange>, VaultError> {
        let mut previous = state.lock().map_err(|_| VaultError::Io)?;
        let current = self.scan(&previous, dirty)?;
        let mut changes = Vec::new();
        let mut removed = BTreeMap::new();
        for (name, old) in previous.iter() {
            if !current.contains_key(name) {
                removed.entry(old.id).or_insert_with(Vec::new).push(name);
            }
        }
        for (name, stamp) in &current {
            let path = NotePath(name.clone());
            let old = if let Some(old) = previous.get(name) {
                old
            } else if let Some(from) = removed.get_mut(&stamp.id).and_then(Vec::pop) {
                changes.push(VaultChange::Renamed {
                    from: NotePath(from.clone()),
                    to: path.clone(),
                });
                &previous[from]
            } else {
                changes.push(VaultChange::Created { path });
                continue;
            };
            if old.digest != stamp.digest {
                changes.push(VaultChange::Modified { path });
            }
        }
        for name in removed.into_values().flatten() {
            changes.push(VaultChange::Deleted {
                path: NotePath(name.clone()),
            });
        }
        *previous = current;
        Ok(changes)
    }
}

fn watch_error(error: notify::Error) -> VaultError {
    tracing::warn!(?error, "could not start vault watcher");
    VaultError::Io
}
