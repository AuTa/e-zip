import { expect, test } from "nsh/test";
import type { ArchiveContentsDto } from "e-zip-native";

import type { FileStore, FileTree } from "./model";
import { createFileCount, fileTreeFromDto, firstVolumePath, formatHistoryTime, isNodeUnzipping, markUnzipped, mergeMultiVolume } from "./utils";

function fileNode(name: string, unziped: boolean): FileTree {
    return {
        value: { type: "file", name },
        children: [],
        unziped,
    };
}

test("正在解压的文件节点（Running 且名字匹配）标记为解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt", true), "a.txt", true)).toBe(true);
});

test("非 Running 时即使名字匹配也不是解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt", true), "a.txt", false)).toBe(false);
});

test("名字不匹配或节点尚未解压时不是解压中", () => {
    expect(isNodeUnzipping(fileNode("a.txt", true), "b.txt", true)).toBe(false);
    expect(isNodeUnzipping(fileNode("a.txt", false), "a.txt", true)).toBe(false);
});

test("名字按 NFC 归一化比较", () => {
    expect(isNodeUnzipping(fileNode("é.txt", true), "e\u0301.txt", true)).toBe(true);
});

function folderTree(fileUnziped: boolean): FileTree {
    return {
        value: { type: "none" },
        children: [
            {
                value: { type: "dir", name: "folder" },
                children: [fileNode("inner.txt", fileUnziped)],
                unziped: false,
            },
        ],
        unziped: false,
    };
}

test("markUnzipped 返回新树且不修改原树", () => {
    const original = folderTree(false);
    const marked = markUnzipped(original, ["folder", "inner.txt"]);
    expect(marked.name).toBe("inner.txt");
    expect(original.children[0]?.children[0]?.unziped).toBe(false);
    expect(marked.tree.children[0]?.children[0]?.unziped).toBe(true);
});

test("重复标记同一节点返回空名字", () => {
    expect(markUnzipped(folderTree(true), ["folder", "inner.txt"]).name).toBe(null);
});

function store(path: string): FileStore {
    return {
        id: 0,
        path,
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
        contents: fileTreeFromDto([]),
        count: createFileCount(),
        unzippingFile: "",
        unzipStatus: null,
        unzipError: "",
        unzipStartedAt: 0,
        unzipFinishedAt: 0,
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
