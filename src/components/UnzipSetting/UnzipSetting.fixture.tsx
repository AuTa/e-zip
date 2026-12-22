/**
 * 回归测试夹具：按 App 中的固定宽度容器挂载 UnzipSetting，预置路径、密码和一个带文件的压缩包。
 * 提供按钮触发解压事件，验证概览/当前解压跟着状态实时变化。
 * 不进入完整 App，避免依赖真实 config.toml、7-Zip 和原生解压命令。
 */
import { mount, View } from "nsh";
import { Button } from "shadcn-nsh/button";

import { config } from "../Config";
import { applyArchiveContents, clock, handleUnzipedFile, removeArchive } from "../../store";
import { UnzipSetting } from "./index";

config.set({
    target: { dir: "/tmp/unzip-setting", canInput: false },
    passwords: ["历史密码"],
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
        <Button size="sm" onPress={() => handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "running" } })}>
            {"触发运行中"}
        </Button>
        <Button size="sm" onPress={() => clock.set(clock() + 5000)}>
            {"推进计时5秒"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/a.txt", isDir: false })}
        >
            {"触发文件落盘"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder", isDir: true })}
        >
            {"触发文件夹落盘"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/b.txt", isDir: false })}
        >
            {"触发第二个文件落盘"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/a.txt", isDir: false });
                handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/b.txt", isDir: false });
                handleUnzipedFile({
                    type: "archive",
                    archivePath: ARCHIVE,
                    status: { type: "completed", destinations: [], sourceExists: true },
                });
            }}
        >
            {"触发解压完成"}
        </Button>
        <Button
            size="sm"
            onPress={() =>
                handleUnzipedFile({
                    type: "archive",
                    archivePath: ARCHIVE,
                    status: { type: "failed", message: "Wrong password?" },
                })
            }
        >
            {"触发失败"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "cancelled" } })}
        >
            {"触发取消"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "running" } });
                handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/a.txt", isDir: false });
                handleUnzipedFile({
                    type: "archive",
                    archivePath: ARCHIVE,
                    status: { type: "failed", message: "Wrong password?" },
                });
            }}
        >
            {"触发满内容"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                removeArchive(ARCHIVE);
                applyArchiveContents("/tmp/unzip-setting/next.7z", {
                    path: "/tmp/unzip-setting/next.7z",
                    contents: [{ value: { type: "file", name: "only.txt" }, children: [] }],
                    password: null,
                    codepage: null,
                    multiVolume: null,
                    hasRootDir: false,
                });
            }}
        >
            {"移除并换包"}
        </Button>
        <UnzipSetting />
    </View>
));
