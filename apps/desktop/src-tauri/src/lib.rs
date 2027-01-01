// SPDX-License-Identifier: GPL-3.0-or-later
mod commands;

use tracing_subscriber::EnvFilter;

fn configure<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    builder
        .manage(commands::vault::ActiveVault::default())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::vault::create_note,
            commands::vault::link_graph,
            commands::vault::list_notes,
            commands::vault::read_note,
            commands::vault::save_note,
            commands::vault::select_vault,
        ])
}

fn context<R: tauri::Runtime>() -> tauri::Context<R> {
    tauri::generate_context!()
}

pub fn run() {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let result = configure(tauri::Builder::default()).run(context());

    if let Err(error) = result {
        tracing::error!(%error, "application failed");
        std::process::exit(1);
    }
}
