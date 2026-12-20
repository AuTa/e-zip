/**
 * 原：FileTree / FileStore / FileCounter 来自 Solid store 和 bindings.ts。
 * 现：ArchiveContentsDto 等由 EZip nshm 生成；FileStore 是 UI 包装。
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
    contents: FileTree;
    count: FileCounter;
    unzippingFile: string;
    unzipStatus: null | "Running" | "Testing" | "Failed" | "Cancelled" | "Completed";
    unzipError: string;
    /** 解压开始/结束时间（毫秒），用于在状态旁显示持续跳动的计时，证明界面未冻结。 */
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
