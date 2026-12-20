/**
 * 回归测试夹具：集中挂载五个 Archive Button，暴露回调次数与删除路径文本。
 * 不进入完整 App，避免依赖真实压缩包、config.toml 与原生删除命令。
 */
import { mount, signal, Text, View } from "nsh";

import { config } from "../Config";
import {
    DeleteUnzipedArchiveButton,
    LoadingArchiveButton,
    RefreshArchiveButton,
    RemoveAllArchiveButton,
    RemoveArchiveButton,
} from "./index";

config.set({
    target: { dir: "", canInput: false },
    autoDelete: false,
    passwords: [],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});

const refreshCount = signal(0);
const removeCount = signal(0);
const removedPaths = signal<string[]>([]);
const appendRemoved = (path: string) => removedPaths.set([...removedPaths(), path]);

mount(() => (
    <View style={{ width: 600, height: 500, gap: 8, padding: 12 }}>
        <Text testID="refresh-count">{String(refreshCount())}</Text>
        <Text testID="remove-count">{String(removeCount())}</Text>
        <Text testID="removed-paths">{removedPaths().join(",")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <RefreshArchiveButton onRefresh={() => refreshCount.set(refreshCount() + 1)} />
            <RemoveArchiveButton onRemove={() => removeCount.set(removeCount() + 1)} />
            <LoadingArchiveButton />
            <RemoveAllArchiveButton paths={["/a", "/b"]} onRemove={appendRemoved} />
            <DeleteUnzipedArchiveButton
                paths={["/c"]}
                recentlyUnzipedPath=""
                onRemove={appendRemoved}
            />
        </View>
    </View>
));
