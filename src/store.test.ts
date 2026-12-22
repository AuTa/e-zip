import { expect, test } from "nsh/test";

import type { ArchiveContentsDto } from "e-zip-native";

import {
    appendUnzipHistory,
    applyArchiveContents,
    archiveStates,
    archives,
    handleUnzipedFile,
    MAX_HISTORY,
    removeArchive,
    runningLabel,
    stateOf,
    unzipHistory,
    unzipTicks,
} from "./store";

function contentsDto(path: string): ArchiveContentsDto {
    return {
        path,
        contents: [],
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
    };
}

test("追加历史时最新在前，同一目的地只留一条", () => {
    unzipHistory.set([]);
    appendUnzipHistory("/out/a", "/src/one.7z", true);
    appendUnzipHistory("/out/b", "/src/two.7z", false);
    appendUnzipHistory("/out/a", "/src/three.7z", true);

    const entries = unzipHistory();
    expect(entries.length).toBe(2);
    expect(entries[0]?.destination).toBe("/out/a");
    expect(entries[0]?.sourceArchive).toBe("/src/three.7z");
    expect(entries[0]?.sourceExists).toBe(true);
    expect(entries[1]?.destination).toBe("/out/b");
    expect(entries[1]?.sourceExists).toBe(false);
});

test("历史最多保留 MAX_HISTORY 条", () => {
    unzipHistory.set([]);
    for (let i = 0; i < MAX_HISTORY + 5; i += 1) {
        appendUnzipHistory(`/out/${i}`, "/src/many.7z", true);
    }
    expect(unzipHistory().length).toBe(MAX_HISTORY);
    expect(unzipHistory()[0]?.destination).toBe(`/out/${MAX_HISTORY + 4}`);
});

test("移除压缩包时清掉该包的落盘 tick，不影响其他包", () => {
    archives.set([]);
    archiveStates.set({});
    unzipTicks.set([]);
    applyArchiveContents("/tmp/old.7z", contentsDto("/tmp/old.7z"));
    applyArchiveContents("/tmp/keep.7z", contentsDto("/tmp/keep.7z"));
    handleUnzipedFile({ type: "file", archivePath: "/tmp/old.7z", path: "a.txt", isDir: false });
    handleUnzipedFile({ type: "file", archivePath: "/tmp/keep.7z", path: "b.txt", isDir: false });
    expect(unzipTicks().length).toBe(2);

    removeArchive("/tmp/old.7z");
    expect(unzipTicks().map((tick) => tick.archivePath)).toEqual(["/tmp/keep.7z"]);
});

test("文件落盘只写 tick，不改写压缩包状态，校验中由 tick 派生为解压中", () => {
    archives.set([]);
    archiveStates.set({});
    unzipTicks.set([]);
    applyArchiveContents("/tmp/state.7z", contentsDto("/tmp/state.7z"));
    handleUnzipedFile({ type: "archive", archivePath: "/tmp/state.7z", status: { type: "testing" } });
    handleUnzipedFile({ type: "file", archivePath: "/tmp/state.7z", path: "a.txt", isDir: false });

    const state = stateOf(archives()[0]!.id);
    expect(state.unzipStatus).toBe("Testing");
    expect(unzipTicks().length).toBe(1);
    expect(runningLabel(state, "a.txt")).toBe("解压中");
});
