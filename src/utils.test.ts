import { expect, test } from "nsh/test";
import type { ArchiveContentsDto } from "e-zip-native";

import type { ArchiveStore, ArchiveTree } from "./model";
import {
    countDoneTicks,
    doneTickPaths,
    archiveTreeFromDto,
    firstVolumePath,
    formatHistoryTime,
    isNodeUnzipping,
    mergeMultiVolume,
    nodeTickPath,
} from "./utils";

function fileNode(name: string): ArchiveTree {
    return {
        value: { type: "file", name },
        children: [],
    };
}

test("正在解压的文件节点（Running 且名字匹配）标记为解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt"), "a.txt", true, true)).toBe(true);
});

test("非 Running 时即使名字匹配也不是解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt"), "a.txt", false, true)).toBe(false);
});

test("名字不匹配或节点尚未落盘时不是解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt"), "b.txt", true, true)).toBe(false);
    expect(isNodeUnzipping(fileNode("a.txt"), "a.txt", true, false)).toBe(false);
});

test("名字按 NFC 归一化比较", () => {
    expect(isNodeUnzipping(fileNode("é.txt"), "e\u0301.txt", true, true)).toBe(true);
});

function tick(archive: ArchiveStore, path: string, isDir = false) {
    return { archivePath: archive.path, path, isDir };
}

test("doneTickPaths 按路径去重并归一化分隔符", () => {
    const archive = store("/tmp/a.7z");
    const set = doneTickPaths(
        [tick(archive, "folder\\inner.txt"), tick(archive, "folder/inner.txt"), tick(archive, "folder")],
        archive,
    );
    expect(set.size).toBe(2);
    expect(set.has("folder/inner.txt")).toBe(true);
    expect(set.has("folder")).toBe(true);
});

test("doneTickPaths 只认本包事件，兼容分卷路径", () => {
    const archive: ArchiveStore = {
        ...store("/tmp/a.7z.001"),
        multiVolume: { volumes: ["/tmp/a.7z.001", "/tmp/a.7z.002"], actualPath: "/tmp/a.7z.002" },
    };
    const set = doneTickPaths(
        [tick(archive, "a.txt"), { archivePath: "/tmp/a.7z.002", path: "b.txt", isDir: false },
         { archivePath: "/tmp/other.7z", path: "c.txt", isDir: false }],
        archive,
    );
    expect(set.has("a.txt")).toBe(true);
    expect(set.has("b.txt")).toBe(true);
    expect(set.has("c.txt")).toBe(false);
});

test("countDoneTicks 按 isDir 分列计数且去重，文件夹不计入文件", () => {
    const archive = store("/tmp/a.7z");
    const done = countDoneTicks(
        [tick(archive, "folder", true), tick(archive, "folder/a.txt"), tick(archive, "folder/a.txt"),
         tick(archive, "folder/b.txt")],
        archive,
    );
    expect(done.dir).toBe(1);
    expect(done.file).toBe(2);
});

test("nodeTickPath 跳过 none 根并按 NFC 归一化", () => {
    const root = archiveTreeFromDto([]);
    expect(nodeTickPath(root, "")).toBe("");
    const file: ArchiveTree = { value: { type: "file", name: "e\u0301.txt" }, children: [] };
    expect(nodeTickPath(file, "")).toBe("é.txt");
    expect(nodeTickPath(file, "folder")).toBe("folder/é.txt");
});

test("节点路径能命中落盘集合，文件树能高亮（反斜杠 tick 也能匹配）", () => {
    const archive = store("/tmp/a.7z");
    const folder = archiveTreeFromDto([
        {
            value: { type: "dir", name: "folder" },
            children: [{ value: { type: "file", name: "inner.txt" }, children: [] }],
        },
    ]);
    const done = doneTickPaths([tick(archive, "folder\\inner.txt")], archive);
    const folderPath = nodeTickPath(folder.children[0]!, "");
    const innerPath = nodeTickPath(folder.children[0]!.children[0]!, folderPath);
    expect(done.has(folderPath)).toBe(false);
    expect(done.has(innerPath)).toBe(true);
});

function store(path: string): ArchiveStore {
    return {
        id: 0,
        path,
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
        contents: archiveTreeFromDto([]),
    };
}

function volumeResult(actualPath: string): ArchiveContentsDto {
    return {
        path: "/tmp/arc.7z.001",
        contents: [],
        password: null,
        codepage: null,
        hasRootDir: false,
        multiVolume: {
            volumes: ["/tmp/arc.7z.001", "/tmp/arc.7z.002", "/tmp/arc.7z.003"],
            actualPath,
        },
    };
}

test("拖入多卷时第 1 卷已存在则删掉当前卷条目，只留一个", () => {
    const stores = [store("/tmp/arc.7z.001"), store("/tmp/arc.7z.002")];
    const merged = mergeMultiVolume(stores, volumeResult("/tmp/arc.7z.002"));
    expect(merged.length).toBe(1);
    expect(merged[0]?.path).toBe("/tmp/arc.7z.001");
    expect(stores.length).toBe(2);
});

test("只拖入第 2 卷时第 1 卷不存在，不删除任何条目", () => {
    const stores = [store("/tmp/arc.7z.002")];
    const merged = mergeMultiVolume(stores, volumeResult("/tmp/arc.7z.002"));
    expect(merged.length).toBe(1);
    expect(merged[0]?.path).toBe("/tmp/arc.7z.002");
});

test("拖入第 1 卷本身不触发合并", () => {
    const stores = [store("/tmp/arc.7z.001"), store("/tmp/arc.7z.002")];
    const merged = mergeMultiVolume(stores, volumeResult("/tmp/arc.7z.001"));
    expect(merged.length).toBe(2);
});

test("firstVolumePath 解析三种分卷后缀并保留前导零宽度", () => {
    expect(firstVolumePath("/tmp/arc.part4.rar")).toBe("/tmp/arc.part1.rar");
    expect(firstVolumePath("/tmp/arc.part04.rar")).toBe("/tmp/arc.part01.rar");
    expect(firstVolumePath("/tmp/arc.r04")).toBe("/tmp/arc.r01");
    expect(firstVolumePath("/tmp/arc.7z.004")).toBe("/tmp/arc.7z.001");
    expect(firstVolumePath("/tmp/arc.zip.004")).toBe("/tmp/arc.zip.001");
    expect(firstVolumePath("/tmp/arc.7z.001")).toBe("/tmp/arc.7z.001");
});

test("firstVolumePath 对非分卷返回 null", () => {
    expect(firstVolumePath("/tmp/plain.7z")).toBe(null);
    expect(firstVolumePath("/tmp/arc.part1.rar.bak")).toBe(null);
});

test("非分卷结果不改动列表", () => {
    const stores = [store("/tmp/plain.7z")];
    const result: ArchiveContentsDto = {
        path: "/tmp/plain.7z",
        contents: [],
        password: null,
        codepage: null,
        hasRootDir: false,
        multiVolume: null,
    };
    expect(mergeMultiVolume(stores, result)).toBe(stores);
});

test("formatHistoryTime 输出固定宽度的本地时间", () => {
    const atMs = new Date(2026, 0, 2, 3, 4).getTime();
    expect(formatHistoryTime(atMs)).toBe("2026-01-02 03:04");
});
