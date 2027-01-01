// SPDX-License-Identifier: GPL-3.0-or-later
//! Markdown vault: frontmatter, atomic writes, watcher, backups

mod links;
mod markdown;
mod vault;

pub use markdown::MarkdownParts;

use serde::{Deserialize, Serialize};
use thiserror::Error;
pub use vault::Vault;

#[derive(Debug, Error, Serialize, Deserialize)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum VaultError {
    #[error("no vault selected")]
    NoVault,
    #[error("invalid note path")]
    InvalidPath,
    #[error("note not found")]
    NotFound,
    #[error("note already exists")]
    AlreadyExists,
    #[error("note changed since it was read")]
    RevisionConflict,
    #[error("invalid note data")]
    InvalidNote,
    #[error("permission denied")]
    PermissionDenied,
    #[error("vault I/O failed")]
    Io,
}

/// Lexical validation only. The filesystem layer must also enforce root containment.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct NotePath(String);

fn valid_component(name: &str) -> bool {
    !matches!(name, "" | "." | "..")
        && !name.eq_ignore_ascii_case(".secondbrain")
        && !name.contains(['\\', ':', '\0'])
}

impl TryFrom<String> for NotePath {
    type Error = VaultError;

    fn try_from(path: String) -> Result<Self, Self::Error> {
        if !path.split('/').all(valid_component)
            || !path.ends_with(".md")
            || path.rsplit('/').next() == Some(".md")
        {
            return Err(VaultError::InvalidPath);
        }
        Ok(Self(path))
    }
}

impl NotePath {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Revision(pub String);

#[derive(Debug, Serialize, Deserialize)]
pub struct Note {
    pub path: NotePath,
    pub markdown: String,
    pub revision: Revision,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(
    tag = "command",
    content = "args",
    rename_all = "snake_case",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum VaultCommand {
    SelectVault,
    ListNotes,
    ReadNote {
        path: NotePath,
    },
    CreateNote {
        path: NotePath,
        markdown: String,
    },
    SaveNote {
        path: NotePath,
        markdown: String,
        expected_revision: Revision,
    },
    LinkGraph,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum VaultChange {
    Created { path: NotePath },
    Modified { path: NotePath },
    Deleted { path: NotePath },
    Renamed { from: NotePath, to: NotePath },
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LinkGraph {
    pub nodes: Vec<NotePath>,
    pub links: Vec<WikiLink>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum WikiLink {
    Resolved {
        source: NotePath,
        target: NotePath,
    },
    Missing {
        source: NotePath,
        title: String,
    },
    Ambiguous {
        source: NotePath,
        title: String,
        candidates: Vec<NotePath>,
    },
}
