// SPDX-License-Identifier: GPL-3.0-or-later
mod commands;

use tracing_subscriber::EnvFilter;

pub fn run() {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let result = tauri::Builder::default()
        // One command per line, sorted.
        .invoke_handler(tauri::generate_handler![commands::app::app_info,])
        .run(tauri::generate_context!());

    if let Err(error) = result {
        tracing::error!(%error, "application failed");
        std::process::exit(1);
    }
}
