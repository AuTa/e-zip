/**
 * 回归测试夹具：预置一个压缩包，按 App 顶部控制栏挂载 UnzipControl。
 * 不进入完整 App，避免依赖真实 config.toml、7-Zip 和原生解压命令。
 */
import { mount, signal, Text, View } from "nsh";

import { config } from "../Config";
import type { ArchiveStore } from "../../model";
import { archiveTreeFromDto } from "../../utils";
import { UnzipControl } from "./index";

config.set({
    target: { dir: "/tmp/output", canInput: false },
    passwords: [],
});

const archives = signal<ArchiveStore[]>([
    {
        id: 0,
        path: "/tmp/sample.7z",
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
        contents: archiveTreeFromDto([]),
    },
]);
const removedPaths = signal<string[]>([]);

mount(() => (
    <View style={{ width: 700, height: 200, gap: 8, padding: 8 }}>
        <Text testID="removed-paths">{removedPaths().join(",")}</Text>
        <UnzipControl
            archives={archives}
            running={false}
            unzipedPaths={[]}
            recentlyUnzipedPath=""
            onUnzipedArchive={() => undefined}
            onRemove={(path) => removedPaths.set([...removedPaths(), path])}
        />
    </View>
));
