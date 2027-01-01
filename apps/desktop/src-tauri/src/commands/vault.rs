// SPDX-License-Identifier: GPL-3.0-or-later
use std::{
    path::Path,
    sync::{Arc, Mutex},
};

use sb_vault::{LinkGraph, Note, NotePath, Revision, Vault, VaultChange, VaultCommand, VaultError};
use serde_json::json;
use tauri::{
    ipc::{CommandArg, CommandItem, InvokeBody, InvokeError},
    AppHandle, Emitter, EventTarget, Runtime, State,
};

#[derive(Default)]
pub struct ActiveVault(Mutex<Option<(Vault, Arc<()>)>>);

impl ActiveVault {
    fn select(
        &self,
        directory: Option<&Path>,
        notify: impl Fn(Option<VaultChange>) + Send + 'static,
    ) -> Result<bool, VaultError> {
        let Some(directory) = directory else {
            return Ok(false);
        };
        let mut vault = Vault::open(directory)?;
        let changes = vault.watch()?;
        let token = Arc::new(());
        let current = Arc::downgrade(&token);
        let mut active = self.0.lock().map_err(|_| VaultError::Io)?;
        std::thread::Builder::new()
            .name("vault-events".into())
            .spawn(move || {
                for change in changes {
                    if current.upgrade().is_none() {
                        break;
                    }
                    notify(change.ok());
                }
            })?;
        *active = Some((vault, token));
        Ok(true)
    }

    fn with<T>(
        &self,
        operation: impl FnOnce(&Vault) -> Result<T, VaultError>,
    ) -> Result<T, VaultError> {
        let active = self.0.lock().map_err(|_| VaultError::Io)?;
        active
            .as_ref()
            .ok_or(VaultError::NoVault)
            .and_then(|(vault, _)| operation(vault))
            .inspect_err(|error| tracing::warn!(?error, "vault operation failed"))
    }
}

// Decode the entire payload with the shared contract. Never echo deserializer input.
pub struct Payload(VaultCommand);

impl<'a, R: Runtime> CommandArg<'a, R> for Payload {
    fn from_command(item: CommandItem<'a, R>) -> Result<Self, InvokeError> {
        let InvokeBody::Json(args) = item.message.payload() else {
            return Err(VaultError::InvalidNote.into());
        };
        let mut command = json!({"command": item.name});
        let object = args.as_object().ok_or(VaultError::InvalidNote)?;
        if !object.is_empty() {
            command["args"] = args.clone();
        }
        serde_json::from_value(command).map(Self).map_err(|_| {
            tracing::warn!(command = item.name, "invalid vault request");
            if args
                .get("path")
                .and_then(|value| value.as_str())
                .is_none_or(|path| NotePath::try_from(path.to_owned()).is_err())
            {
                VaultError::InvalidPath.into()
            } else {
                VaultError::InvalidNote.into()
            }
        })
    }
}

#[tauri::command]
pub async fn select_vault<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, ActiveVault>,
    _payload: Payload,
) -> Result<bool, VaultError> {
    tracing::debug!("opening vault directory picker");
    let folder = rfd::AsyncFileDialog::new().pick_folder().await;
    state
        .select(folder.as_ref().map(|file| file.path()), move |change| {
            if let Err(error) = app.emit_to(
                EventTarget::webview_window("main"),
                "vault-change",
                json!(change),
            ) {
                tracing::warn!(?error, "vault event delivery failed");
            }
        })
        .inspect_err(|error| tracing::warn!(?error, "vault selection failed"))
}

#[tauri::command(async)]
pub fn link_graph(
    state: State<'_, ActiveVault>,
    _payload: Payload,
) -> Result<LinkGraph, VaultError> {
    state.with(Vault::link_graph)
}

#[tauri::command(async)]
pub fn list_notes(
    state: State<'_, ActiveVault>,
    _payload: Payload,
) -> Result<Vec<NotePath>, VaultError> {
    state.with(Vault::list_notes)
}

#[tauri::command(async)]
pub fn read_note(state: State<'_, ActiveVault>, payload: Payload) -> Result<Note, VaultError> {
    let VaultCommand::ReadNote { path } = payload.0 else {
        return Err(VaultError::InvalidNote);
    };
    state.with(|vault| vault.read_note(&path))
}

#[tauri::command(async)]
pub fn create_note(
    state: State<'_, ActiveVault>,
    payload: Payload,
) -> Result<Revision, VaultError> {
    let VaultCommand::CreateNote { path, markdown } = payload.0 else {
        return Err(VaultError::InvalidNote);
    };
    state.with(|vault| vault.create_note(&path, &markdown))
}

#[tauri::command(async)]
pub fn save_note(state: State<'_, ActiveVault>, payload: Payload) -> Result<Revision, VaultError> {
    let VaultCommand::SaveNote {
        path,
        markdown,
        expected_revision,
    } = payload.0
    else {
        return Err(VaultError::InvalidNote);
    };
    state.with(|vault| vault.save_note(&path, &markdown, &expected_revision))
}

#[cfg(test)]
mod tests;
