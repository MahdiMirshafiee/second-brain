// SPDX-License-Identifier: GPL-3.0-or-later
use sha2::{Digest, Sha256};

use crate::Revision;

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
