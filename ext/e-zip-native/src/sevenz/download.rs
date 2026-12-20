//! 7-Zip 下载：三平台统一从 ip7z 的 GitHub Release 按版本 + 架构选包。
//!
//! 原实现从 7-zip.org 的 download.html 正则取最新的 `extra.7z` / `linux-x64.tar.xz`，
//! macOS 后来改用 ip7z 的发布包。这里把三平台收拢到同一发布源：
//! - 版本从 GitHub API 的 `tag_name` 读取，失败时返回错误、不回退到内置版本；
//! - Windows 下载完整版 `.exe` 安装包，静默装到 `7z-windows/` 得到支持 RAR 的 `7z.exe`；
//! - Linux / macOS 下载 `tar.xz`，用 tar 解到各自固定的目录。

use std::{
    fs, io,
    path::{Path, PathBuf},
    process::Command,
};

use reqwest;

use super::error::SevenzError;

const RELEASES_LATEST: &str = "https://api.github.com/repos/ip7z/7zip/releases/latest";
const RELEASE_DOWNLOAD: &str = "https://github.com/ip7z/7zip/releases/download";

/// 下载物的安装方式。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ArchiveKind {
    /// Linux / macOS 的 `.tar.xz`，用 tar 解到目标目录。
    TarXz,
    /// Windows 的 `.exe` 安装包，静默安装到目标目录。
    Installer,
}

/// 一个平台的下载目标：从哪个 URL 下什么文件，装到哪个目录，按什么方式安装。
#[derive(Debug, Clone, PartialEq, Eq)]
struct DownloadPlan {
    url: String,
    filename: String,
    dir_name: &'static str,
    kind: ArchiveKind,
}

/// 按 OS + 架构拼出发布文件名。纯函数，便于覆盖三平台。
fn plan_for(os: &str, arch: &str, version: &str) -> Result<DownloadPlan, SevenzError> {
    let compact = version.replace('.', "");
    let build = |filename: String, dir_name: &'static str, kind: ArchiveKind| DownloadPlan {
        url: format!("{RELEASE_DOWNLOAD}/{version}/{filename}"),
        filename,
        dir_name,
        kind,
    };

    match os {
        "macos" => {
            let filename = match arch {
                "aarch64" => format!("7z{compact}-mac.tar.xz"),
                "x86_64" => format!("7z{compact}-mac-x64.tar.xz"),
                other => {
                    return Err(SevenzError::CommandError(format!(
                        "不支持的 macOS 架构: {other}"
                    )));
                }
            };
            Ok(build(filename, "7z-macos", ArchiveKind::TarXz))
        }
        "linux" => {
            let suffix = match arch {
                "x86_64" => "x64",
                "aarch64" => "arm64",
                "arm" => "arm",
                "x86" => "x86",
                other => {
                    return Err(SevenzError::CommandError(format!(
                        "不支持的 Linux 架构: {other}"
                    )));
                }
            };
            Ok(build(
                format!("7z{compact}-linux-{suffix}.tar.xz"),
                "7z-linux",
                ArchiveKind::TarXz,
            ))
        }
        "windows" => {
            // 完整版安装包才有 7z.exe（支持 RAR）；extra.7z 里的 7za.exe 不支持，故不用 extra。
            let filename = match arch {
                "x86_64" => format!("7z{compact}-x64.exe"),
                "aarch64" => format!("7z{compact}-arm64.exe"),
                "arm" => format!("7z{compact}-arm.exe"),
                "x86" => format!("7z{compact}.exe"),
                other => {
                    return Err(SevenzError::CommandError(format!(
                        "不支持的 Windows 架构: {other}"
                    )));
                }
            };
            Ok(build(filename, "7z-windows", ArchiveKind::Installer))
        }
        other => Err(SevenzError::CommandError(format!(
            "不支持的操作系统: {other}"
        ))),
    }
}

/// 从 GitHub API 读取最新版本号；网络、状态码或响应异常都作为错误返回，不回退到内置版本。
pub(crate) async fn latest_version() -> Result<String, SevenzError> {
    // GitHub API 要求带 User-Agent，否则返回非 JSON 错误文本；未认证还有限流。
    let text = reqwest::Client::new()
        .get(RELEASES_LATEST)
        .header(reqwest::header::USER_AGENT, "e-zip")
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;
    let body: serde_json::Value = serde_json::from_str(&text)
        .map_err(|e| SevenzError::CommandError(format!("解析 GitHub 响应失败: {e}")))?;
    body.get("tag_name")
        .and_then(|tag| tag.as_str())
        .map(str::to_owned)
        .ok_or_else(|| SevenzError::CommandError("GitHub 未返回版本号".to_owned()))
}

/// 下载单个发布资产到目标路径。
async fn download_to(url: &str, dest: &Path) -> Result<(), SevenzError> {
    let mut res = reqwest::get(url).await?;
    let mut file = fs::File::create(dest)?;
    while let Some(chunk) = res.chunk().await? {
        io::copy(&mut chunk.as_ref(), &mut file)?;
    }
    Ok(())
}

/// 用 tar 解压 tar.xz 到目标目录。
fn extract_tar(archive: &Path, target: &Path) -> Result<(), SevenzError> {
    let output = Command::new("tar")
        .arg("-xvf")
        .arg(archive)
        .arg("-C")
        .arg(target)
        .output()?;
    if output.status.success() {
        Ok(())
    } else {
        Err(SevenzError::CommandError(format!(
            "解压 7-Zip 失败: {}",
            String::from_utf8_lossy(&output.stderr)
        )))
    }
}

/// 静默安装 Windows 安装包到目标目录。
/// NSIS 参数：`/S` 静默，`/D=目录` 指定安装目录且必须是最后一个参数、路径不加引号（可含空格）。
fn install_exe(installer: &Path, target: &Path) -> Result<(), SevenzError> {
    let output = Command::new(installer)
        .arg("/S")
        .arg(format!("/D={}", target.display()))
        .output()?;
    if output.status.success() {
        Ok(())
    } else {
        Err(SevenzError::CommandError(format!(
            "安装 7-Zip 失败: {}",
            String::from_utf8_lossy(&output.stderr)
        )))
    }
}

/// 下载并安装当前平台对应的完整版 7-Zip，然后刷新命令缓存。
pub async fn download_7z(config_dir: &Path) -> Result<(), SevenzError> {
    let version = latest_version().await?;
    let plan = plan_for(std::env::consts::OS, std::env::consts::ARCH, &version)?;
    log::info!("下载 7-Zip: {} -> {}", plan.url, plan.filename);

    fs::create_dir_all(config_dir)?;
    let archive: PathBuf = config_dir.join(&plan.filename);
    download_to(&plan.url, &archive).await?;

    let target = config_dir.join(plan.dir_name);
    fs::create_dir_all(&target)?;
    let installed = match plan.kind {
        ArchiveKind::TarXz => extract_tar(&archive, &target),
        ArchiveKind::Installer => install_exe(&archive, &target),
    };
    let _ = fs::remove_file(&archive);
    installed?;

    // 下载安装完成后重新探测，让 SEVENZ_COMMAND 指向新装的命令。
    super::sevenz_command_local(config_dir);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macos_arm_and_x64_pick_correct_assets() {
        let arm = plan_for("macos", "aarch64", "26.06").unwrap();
        assert_eq!(arm.filename, "7z2606-mac.tar.xz");
        assert_eq!(arm.url, "https://github.com/ip7z/7zip/releases/download/26.06/7z2606-mac.tar.xz");
        assert_eq!(arm.dir_name, "7z-macos");
        assert_eq!(arm.kind, ArchiveKind::TarXz);

        let x64 = plan_for("macos", "x86_64", "26.06").unwrap();
        assert_eq!(x64.filename, "7z2606-mac-x64.tar.xz");
    }

    #[test]
    fn linux_picks_all_supported_architectures() {
        for (arch, suffix) in [
            ("x86_64", "x64"),
            ("aarch64", "arm64"),
            ("arm", "arm"),
            ("x86", "x86"),
        ] {
            let plan = plan_for("linux", arch, "26.06").unwrap();
            assert_eq!(plan.filename, format!("7z2606-linux-{suffix}.tar.xz"));
            assert_eq!(plan.dir_name, "7z-linux");
            assert_eq!(plan.kind, ArchiveKind::TarXz);
        }
    }

    #[test]
    fn windows_picks_full_installer_for_each_arch() {
        for (arch, filename) in [
            ("x86_64", "7z2606-x64.exe"),
            ("aarch64", "7z2606-arm64.exe"),
            ("arm", "7z2606-arm.exe"),
            ("x86", "7z2606.exe"),
        ] {
            let plan = plan_for("windows", arch, "26.06").unwrap();
            assert_eq!(plan.filename, filename);
            assert_eq!(plan.dir_name, "7z-windows");
            assert_eq!(plan.kind, ArchiveKind::Installer);
        }
    }

    #[test]
    fn unsupported_platform_or_arch_is_error() {
        assert!(plan_for("plan9", "x86_64", "26.06").is_err());
        assert!(plan_for("macos", "riscv64", "26.06").is_err());
        assert!(plan_for("linux", "riscv64", "26.06").is_err());
        assert!(plan_for("windows", "riscv64", "26.06").is_err());
    }
}
