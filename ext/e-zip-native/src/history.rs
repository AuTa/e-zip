//! 最近解压历史的持久化。历史是运行数据，不进 config.toml；单独存 data_dir()/history.json。
//! 一条记录对应一次解压落地的一个顶层条目，不是包内每个文件。

use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};

/// 历史里保留的最大条数，避免长期运行无限增长。
const MAX_ENTRIES: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HistoryEntry {
    /// 最终落地路径（顶层目录或文件），点击直达和显示名都从这里推导。
    pub destination: PathBuf,
    /// 源压缩包路径，作为次要信息；源文件可能已被 AutoDelete 删除。
    pub source_archive: PathBuf,
    /// 解压完成的 Unix 毫秒时间戳，用于排序与显示。
    pub at_ms: u128,
}

/// 读取历史。文件不存在或解析失败都返回空列表，不向 UI 报错。
pub fn load(data_dir: &Path) -> Vec<HistoryEntry> {
    let path = data_dir.join("history.json");
    let text = match fs::read_to_string(&path) {
        Ok(text) => text,
        Err(_) => return Vec::new(),
    };
    serde_json::from_str(&text).unwrap_or_default()
}

/// 追加一批落地结果，最新在前。去重按 destination：同一个目的地只保留最新一条。
/// 写入失败只忽略，不影响解压主流程。
pub fn append(data_dir: &Path, source_archive: &Path, destinations: Vec<PathBuf>) {
    if destinations.is_empty() {
        return;
    }
    let at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let mut entries = load(data_dir);
    let mut added = 0;
    for destination in destinations {
        // 同一目的地只留最新一条：先移除旧记录，再插到头部。
        entries.retain(|entry| entry.destination != destination);
        entries.insert(
            added,
            HistoryEntry {
                destination,
                source_archive: source_archive.to_path_buf(),
                at_ms,
            },
        );
        added += 1;
    }
    entries.truncate(MAX_ENTRIES);
    save(data_dir, &entries);
}

fn save(data_dir: &Path, entries: &[HistoryEntry]) {
    let _ = fs::create_dir_all(data_dir);
    let path = data_dir.join("history.json");
    if let Ok(text) = serde_json::to_string_pretty(entries) {
        let _ = fs::write(path, text);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("ezip-history-{name}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn load_missing_file_is_empty() {
        let dir = temp_dir("missing");
        assert!(load(&dir).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn append_puts_newest_first_and_dedupes_by_destination() {
        let dir = temp_dir("append");
        let dest_a = PathBuf::from("/out/a");
        let dest_b = PathBuf::from("/out/b");

        append(&dir, Path::new("/src/one.7z"), vec![dest_a.clone(), dest_b.clone()]);
        append(&dir, Path::new("/src/two.7z"), vec![dest_a.clone()]);

        let entries = load(&dir);
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].destination, dest_a);
        assert_eq!(entries[0].source_archive, PathBuf::from("/src/two.7z"));
        assert_eq!(entries[1].destination, dest_b);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn append_caps_at_max_entries() {
        let dir = temp_dir("cap");
        let destinations: Vec<PathBuf> = (0..MAX_ENTRIES + 5)
            .map(|i| PathBuf::from(format!("/out/{i}")))
            .collect();
        append(&dir, Path::new("/src/many.7z"), destinations);
        assert_eq!(load(&dir).len(), MAX_ENTRIES);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn broken_file_falls_back_to_empty() {
        let dir = temp_dir("broken");
        fs::write(dir.join("history.json"), "not json").unwrap();
        assert!(load(&dir).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }
}
