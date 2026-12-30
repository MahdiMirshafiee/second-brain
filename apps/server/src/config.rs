// SPDX-License-Identifier: GPL-3.0-or-later
use std::net::SocketAddr;

use anyhow::Context;

pub struct Config {
    pub bind: SocketAddr,
}

impl Config {
    /// Reads and validates the environment. Fails fast on bad values.
    pub fn from_env() -> anyhow::Result<Self> {
        let raw = std::env::var("SB_BIND").unwrap_or_else(|_| "127.0.0.1:8787".into());
        let bind = raw
            .parse()
            .with_context(|| format!("SB_BIND is not a socket address: {raw}"))?;
        Ok(Self { bind })
    }
}
