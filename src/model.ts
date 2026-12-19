/**
 * 原：FileTree / FileStore / FileCounter 来自 Solid store 和 bindings.ts。
 * 现：ArchiveContentsDto 等由 EZip nshm 生成；FileStore 是 UI 包装，version 用于强制 Each 行重建。
 */
import type {
    ArchiveContentsDto,
    FileTreeNodeDto,
    FsNodeDto,
    MultiVolumeDto,
} from "e-zip-native";

export type FileTree = {
    value: FsNodeDto;
    children: FileTree[];
    unziped: boolean;
};

export type FileCounter = {
    dir: [number, number];
    file: [number, number];
};

export type FileStore = Omit<ArchiveContentsDto, "contents"> & {
    id: number;
    version: number;
    contents: FileTree;
    count: FileCounter;
    unzippingFile: string;
    unzipStatus: null | "Running" | "Completed";
};

export type ArchiveNodeDto = FileTreeNodeDto;

export type { FsNodeDto, MultiVolumeDto };

export const CODEPAGE_ITEMS = [
    { value: "", title: "自动检测" },
    { value: "932", title: "Shift-JIS" },
    { value: "936", title: "GB2312" },
    { value: "950", title: "Big5" },
    { value: "65001", title: "UTF-8" },
];

export const colors = {
    bg: "#f5f6f8",
    panel: "#ffffff",
    ink: "#1f2430",
    muted: "#6b7280",
    line: "#e5e7eb",
    accent: "#2563eb",
    accentSoft: "#dbeafe",
    ok: "#15803d",
    danger: "#b91c1c",
    violet: "#7c3aed",
};
