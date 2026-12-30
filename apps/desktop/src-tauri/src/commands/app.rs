// SPDX-License-Identifier: GPL-3.0-or-later
use sb_core::DeviceProfile;
use serde::Serialize;

#[derive(Serialize)]
pub struct AppInfo {
    version: &'static str,
    profile: DeviceProfile,
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        profile: DeviceProfile::Desktop,
    }
}
