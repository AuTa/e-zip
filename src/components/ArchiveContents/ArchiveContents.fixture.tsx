/**
 * 回归测试夹具：预置一个带目录的压缩包，并提供按钮直接触发解压状态事件。
 * 绕过真实 7-Zip / 文件系统和原生回调，让测试只关注展开状态。
 */
import { mount, View } from "nsh";
import { Button } from "shadcn-nsh/button";

import { applyArchiveContents, ArchiveContents, clock, handleUnzipedFile } from "./index";
import { removeArchive } from "../../store";

const TEST_ERROR = "7z t 校验失败：Wrong password?";

const ARCHIVE = "/tmp/sample.7z";

applyArchiveContents(ARCHIVE, {
    path: ARCHIVE,
    contents: [
        {
            value: { type: "dir", name: "folder" },
            children: [
                {
                    value: { type: "file", name: "inner.txt" },
                    children: [],
                },
            ],
        },
    ],
    password: null,
    codepage: null,
    multiVolume: null,
    hasRootDir: true,
});

mount(() => (
    <View style={{ width: 600, height: 500, gap: 8 }}>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "running" } })}
        >
            {"触发运行中"}
        </Button>
        <Button size="sm" onPress={() => clock.set(clock() + 5000)}>
            {"推进计时5秒"}
        </Button>
        <Button
            size="sm"
            onPress={() => {
                handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "running" } });
                handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/inner.txt", isDir: false });
                handleUnzipedFile({
                    type: "archive",
                    archivePath: ARCHIVE,
                    status: { type: "completed", destinations: [], sourceExists: true },
                });
            }}
        >
            {"触发解压状态"}
        </Button>
        <Button
            size="sm"
            onPress={() => handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "testing" } })}
        >
            {"触发校验中"}
        </Button>
        <Button
            size="sm"
            onPress={() =>
                handleUnzipedFile({ type: "file", archivePath: ARCHIVE, path: "folder/inner.txt", isDir: false })
            }
        >
            {"触发首个文件落盘"}
        </Button>
        <Button
            size="sm"
            onPress={() =>
                handleUnzipedFile({
                    type: "archive",
                    archivePath: ARCHIVE,
                    status: { type: "failed", message: TEST_ERROR },
                })
            }
        >
            {"触发校验失败"}
        </Button>
        <Button
            size="sm"
            onPress={() =>
                handleUnzipedFile({ type: "archive", archivePath: ARCHIVE, status: { type: "cancelled" } })
            }
        >
            {"触发取消"}
        </Button>
        <Button size="sm" onPress={() => removeArchive(ARCHIVE)}>
            {"清空列表"}
        </Button>
        <ArchiveContents />
    </View>
));
