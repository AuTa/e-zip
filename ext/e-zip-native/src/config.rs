use std::{
    fs, io,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{AppConfigDto, TargetDto};

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    target: Target,
    auto_delete: bool,
    passwords: Vec<String>,
}

impl AppConfig {
    pub fn load_from_file<P>(filename: P) -> Self
    where
        P: AsRef<Path>,
    {
        let toml_string = fs::read_to_string(filename).unwrap_or_default();
        toml::from_str(&toml_string).unwrap_or_default()
    }

    pub fn save_to_file<P>(&self, filename: P) -> io::Result<()>
    where
        P: AsRef<Path>,
    {
        let toml_string = toml::to_string(self).unwrap_or_default();
        fs::write(filename, toml_string)
    }

    pub fn passwords(&self) -> Vec<String> {
        self.passwords.clone()
    }

    pub fn target(&self) -> Target {
        self.target.clone()
    }

    pub fn auto_delete(&self) -> bool {
        self.auto_delete
    }
}

impl From<AppConfig> for AppConfigDto {
    fn from(value: AppConfig) -> Self {
        AppConfigDto {
            target: value.target.into(),
            auto_delete: value.auto_delete,
            passwords: value.passwords,
        }
    }
}

impl From<AppConfigDto> for AppConfig {
    fn from(value: AppConfigDto) -> Self {
        AppConfig {
            target: value.target.into(),
            auto_delete: value.auto_delete,
            passwords: value.passwords,
        }
    }
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    dir: PathBuf,
    can_input: bool,
}

impl From<Target> for TargetDto {
    fn from(value: Target) -> Self {
        TargetDto {
            dir: value.dir.to_string_lossy().into_owned(),
            can_input: value.can_input,
        }
    }
}

impl From<TargetDto> for Target {
    fn from(value: TargetDto) -> Self {
        Target {
            dir: PathBuf::from(value.dir),
            can_input: value.can_input,
        }
    }
}
