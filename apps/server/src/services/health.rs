// SPDX-License-Identifier: GPL-3.0-or-later
use serde::Serialize;

#[derive(Serialize)]
pub struct Health {
    status: &'static str,
}

pub fn status() -> Health {
    Health { status: "ok" }
}
