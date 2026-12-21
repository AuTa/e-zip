/**
 * 历史视图回归夹具：直接注入历史数据并挂载 HistoryView，绕开入口的 loadHistory 与真实文件。
 * 用同目录的 HistoryView.test.tsx 验证显示名、点击直达与路径不存在时的错误提示。
 */
import { mount, View } from "nsh";
import type { HistoryEntryDto } from "e-zip-native";

import { unzipHistory } from "../../store";
import { HistoryView } from "./index";

const ENTRIES: HistoryEntryDto[] = [
    {
        destination: "/out/folder-a",
        sourceArchive: "/src/sample.7z",
        sourceExists: true,
        atMs: new Date(2026, 0, 2, 3, 4).getTime(),
    },
    {
        destination: "/out/loose.txt",
        sourceArchive: "/src/other.zip",
        sourceExists: false,
        atMs: new Date(2026, 0, 1, 9, 30).getTime(),
    },
];

mount(() => (
    <View style={{ width: 700, height: 500 }}>
        <HistoryView />
    </View>
));

unzipHistory.set(ENTRIES);
