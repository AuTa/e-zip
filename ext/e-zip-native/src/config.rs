use std::{
    fs, io,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{AppConfigDto, TargetDto, WindowDto};

pub const DEFAULT_COLOR_SCHEME: &str = "system";
pub const DEFAULT_THEME: &str = "system";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    target: Target,
    auto_delete: bool,
    passwords: Vec<String>,
    #[serde(default = "default_color_scheme")]
    color_scheme: String,
    #[serde(default = "default_theme")]
    theme: String,
    #[serde(default)]
    window: WindowConfig,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            target: Target::default(),
            auto_delete: false,
            passwords: Vec::new(),
            color_scheme: DEFAULT_COLOR_SCHEME.to_string(),
            theme: DEFAULT_THEME.to_string(),
            window: WindowConfig::default(),
        }
    }
}

fn default_color_scheme() -> String {
    DEFAULT_COLOR_SCHEME.to_string()
}

fn default_theme() -> String {
    DEFAULT_THEME.to_string()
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

    pub fn color_scheme(&self) -> &str {
        &self.color_scheme
    }

    pub fn theme(&self) -> &str {
        &self.theme
    }

    pub fn window(&self) -> WindowConfig {
        self.window.clone()
    }
}

impl From<AppConfig> for AppConfigDto {
    fn from(value: AppConfig) -> Self {
        AppConfigDto {
            target: value.target.into(),
            auto_delete: value.auto_delete,
            passwords: value.passwords,
            color_scheme: value.color_scheme,
            theme: value.theme,
            window: value.window.into(),
        }
    }
}

impl From<AppConfigDto> for AppConfig {
    fn from(value: AppConfigDto) -> Self {
        AppConfig {
            target: value.target.into(),
            auto_delete: value.auto_delete,
            passwords: value.passwords,
            color_scheme: value.color_scheme,
            theme: value.theme,
            window: value.window.into(),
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

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowConfig {
    width: u32,
    height: u32,
}

impl From<WindowConfig> for WindowDto {
    fn from(value: WindowConfig) -> Self {
        WindowDto {
            width: value.width,
            height: value.height,
        }
    }
}

impl From<WindowDto> for WindowConfig {
    fn from(value: WindowDto) -> Self {
        WindowConfig {
            width: value.width,
            height: value.height,
        }
    }
}
