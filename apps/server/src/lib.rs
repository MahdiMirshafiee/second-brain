// SPDX-License-Identifier: GPL-3.0-or-later
pub mod config;
mod repositories;
mod routes;
mod services;

use axum::Router;

/// Builds the application. One `merge` line per feature module.
pub fn app() -> Router {
    Router::new().merge(routes::health::router())
}
