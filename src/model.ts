/**
 * 原：ArchiveTree / ArchiveStore 来自 Solid store 和 bindings.ts。
 * 现：ArchiveContentsDto 等由 EZip nshm 生成。
 * ArchiveStore 只放列目录时确定的不变内容；计数与解压状态拆到独立 signal（见 store.ts）。
 */
import type {
    ArchiveContentsDto,
    FileTreeNodeDto,
    FsNodeDto,
    MultiVolumeDto,
} from "e-zip-native";

export type ArchiveTree = {
    value: FsNodeDto;
    children: ArchiveTree[];
};

/** 一次条目落盘的事实：相对压缩包根的路径 + 是否文件夹。解压统计的唯一数据源。 */
export type UnzipTick = { archivePath: string; path: string; isDir: boolean };

/** 不变内容：压缩包元信息与目录树。树按不可变方式整体替换，不原地改节点。 */
export type ArchiveStore = Omit<ArchiveContentsDto, "contents"> & {
    id: number;
    contents: ArchiveTree;
};

/** 变动内容：解压状态，按压缩包 id 存进独立 signal。当前文件从 unzipTicks 派生，不在这里存副本。 */
export type UnzipState = {
    unzipStatus: null | "Running" | "Testing" | "Failed" | "Cancelled" | "Completed";
    unzipError: string;
    unzipStartedAt: number;
    unzipFinishedAt: number;
};

export type ArchiveNodeDto = FileTreeNodeDto;

export type { FsNodeDto, MultiVolumeDto };

export const CODEPAGE_ITEMS = [
    { value: "", title: "自动" },
    { value: "932", title: "Shift-JIS" },
    { value: "936", title: "GB2312" },
    { value: "950", title: "Big5" },
    { value: "65001", title: "UTF-8" },
];
