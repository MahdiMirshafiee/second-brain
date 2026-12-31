// SPDX-License-Identifier: GPL-3.0-or-later
use std::collections::BTreeMap;

use serde::de::IgnoredAny;
use sha2::{Digest, Sha256};

use crate::{Note, Revision, VaultError};

impl Revision {
    pub(crate) fn from_markdown(source: &str) -> Self {
        Self(
            Sha256::digest(source)
                .iter()
                .map(|byte| format!("{byte:02x}"))
                .collect(),
        )
    }
}

/// Borrow the original text so comments, quoting and line endings survive edits.
#[derive(Debug)]
pub struct MarkdownParts<'a> {
    /// Exact prefix including the optional BOM, fences and their line endings.
    pub prefix: &'a str,
    /// Raw YAML between the fences, if present.
    pub yaml: Option<&'a str>,
    pub body: &'a str,
}

impl Note {
    /// Invalid or unterminated frontmatter leaves the entire source in `markdown`.
    pub fn parts(&self) -> Result<MarkdownParts<'_>, VaultError> {
        let source = self.markdown.as_str();
        let text = source.strip_prefix('\u{feff}').unwrap_or(source);
        let mut lines = text.split_inclusive('\n');
        let opening = lines.next().unwrap_or_default();
        if opening.trim_end() != "---" {
            return Ok(MarkdownParts {
                prefix: &source[..source.len() - text.len()],
                yaml: None,
                body: text,
            });
        }

        let mut offset = opening.len();
        for line in lines {
            if matches!(line.trim_end(), "---" | "...") {
                let yaml = &text[opening.len()..offset];
                // Validate the mapping without normalizing or migrating its fields.
                if !yaml
                    .lines()
                    .all(|l| l.trim().is_empty() || l.trim_start().starts_with('#'))
                {
                    serde_saphyr::from_str::<BTreeMap<String, IgnoredAny>>(yaml)
                        .map_err(|_| VaultError::InvalidNote)?;
                }
                let body = &text[offset + line.len()..];
                return Ok(MarkdownParts {
                    prefix: &source[..source.len() - body.len()],
                    yaml: Some(yaml),
                    body,
                });
            }
            offset += line.len();
        }
        Err(VaultError::InvalidNote)
    }
}
