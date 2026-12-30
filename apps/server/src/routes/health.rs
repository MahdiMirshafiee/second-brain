// SPDX-License-Identifier: GPL-3.0-or-later
use axum::{routing::get, Json, Router};

use crate::services::health::{status, Health};

pub fn router() -> Router {
    Router::new().route("/health", get(health))
}

async fn health() -> Json<Health> {
    Json(status())
}
