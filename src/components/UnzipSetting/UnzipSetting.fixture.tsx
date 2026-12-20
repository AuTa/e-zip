/**
 * 回归测试夹具：按 App 中的固定宽度容器挂载 UnzipSetting，预置路径、密码和一个带文件的压缩包。
 * 提供按钮触发解压事件，验证概览/当前解压跟着状态实时变化。
 * 不进入完整 App，避免依赖真实 config.toml、7-Zip 和原生解压命令。
 */
import { mount, View } from "nsh";
import { Button } from "shadcn-nsh/button";

import { config } from "../Config";
import { applyArchiveContents, clock, handleUnzipedFile } from "../../store";
import { UnzipSetting } from "./index";

config.set({
    target: { dir: "/tmp/unzip-setting", canInput: false },
    autoDelete: false,
    passwords: ["历史密码"],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});

const ARCHIVE = "/tmp/unzip-setting/sample.7z";

applyArchiveContents(ARCHIVE, {
    path: ARCHIVE,
    contents: [
        {
            value: { type: "dir", name: "folder" },
            children: [
                { value: { type: "file", name: "a.txt" }, children: [] },
                { value: { type: "file", name: "b.txt" }, children: [] },
            ],
        },
    ],
    password: null,
    codepage: null,
    multiVolume: null,
    hasRootDir: true,
});

mount(() => (
    <View style={{ width: 360, height: 500, padding: 8, gap: 8 }}>
        <Button size="sm" onPress={() => handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "running" } })}>
            {"触发运行中"}
        </Button>
        <Button size="sm" onPress={() => clock.set(clock() + 5000)}>
            {"推进计时5秒"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "ok", path: "folder/a.txt" } })}
        >
            {"触发文件落盘"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "ok", path: "folder/a.txt" } });
                handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "ok", path: "folder/b.txt" } });
                handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "completed" } });
            }}
        >
            {"触发解压完成"}
        </Button>
        <Button
            size="sm"
            onPress={() =>
                handleUnzipedFile({
                    archivePath: ARCHIVE,
                    status: { type: "failed", message: "Wrong password?" },
                })
            }
        >
            {"触发失败"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "cancelled" } })}
        >
            {"触发取消"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "running" } });
                handleUnzipedFile({ archivePath: ARCHIVE, status: { type: "ok", path: "folder/a.txt" } });
                handleUnzipedFile({
                    archivePath: ARCHIVE,
                    status: { type: "failed", message: "Wrong password?" },
                });
            }}
        >
            {"触发满内容"}
        </Button>
        <UnzipSetting />
    </View>
));
