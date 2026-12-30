// SPDX-License-Identifier: GPL-3.0-or-later
use serde::{Deserialize, Serialize};

/// The kind of machine the code runs on; drives adaptive defaults.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeviceProfile {
    Desktop,
    Mobile,
    Server,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_as_lowercase() {
        let json = serde_json::to_string(&DeviceProfile::Desktop).unwrap();
        assert_eq!(json, "\"desktop\"");
    }
}
