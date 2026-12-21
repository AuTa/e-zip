/**
 * 解压工作流的状态层：压缩包列表、展开状态、解压事件处理。
 * 从 ArchiveContents 抽出，供中栏（控制/概览/详情）和右栏（文件树）共享同一份状态。
 * 独立于视图组件，历史 page 替换整个主区时状态不中断。
 */
import { signal } from "nsh";
import {
    EZip,
    type ArchiveContentsDto,
    type HistoryEntryDto,
    type UnzipEventDto,
} from "e-zip-native";

import { type FileStore } from "./model";
import {
    countTree,
    createFileCount,
    fileTreeFromDto,
    fileUrlToPath,
    firstVolumePath,
    isUnzipCompleted,
    markUnzipped,
    mergeMultiVolume,
    toArchiveDto,
} from "./utils";
import { passwordInput } from "./components/Password";

export const files = signal<FileStore[]>([]);
export const expanded = signal<string[]>([]);
export const unzipedPaths = signal<(string | string[])[]>([]);
export const recentlyUnzipedPath = signal<string | string[]>("");
/** 最近解压历史，最新在前；来源是 Rust 侧 data_dir()/history.json。 */
export const unzipHistory = signal<HistoryEntryDto[]>([]);
export const dropActive = signal(false);
/** 主区当前视图：解压工作流或最近解压历史。 */
export type MainView = "unzip" | "history";
export const currentView = signal<MainView>("unzip");
export const MAX_HISTORY = 100;

/** 启动时拉取历史；读不到数据时保留内存里已有的历史，不把列表清空。 */
export async function loadUnzipHistory() {
    try {
        const loaded = await EZip.loadHistory();
        if (loaded.length > 0) {
            unzipHistory.set(loaded);
        }
    } catch {
        // 读取失败时保留内存历史，避免把运行时已追加的条目清掉。
    }
}

/**
 * 运行时解压完成后即时追加历史，避免重启才反映。去重/上限与 Rust history::append 一致：
 * 同一 destination 只留最新一条并插到头部，最多 MAX_HISTORY 条。
 */
export function appendUnzipHistory(destination: string, sourceArchive: string, sourceExists: boolean) {
    const atMs = Date.now();
    const next = unzipHistory().filter((entry) => entry.destination !== destination);
    next.unshift({ destination, sourceArchive, sourceExists, atMs });
    unzipHistory.set(next.slice(0, MAX_HISTORY));
}

/** 每秒 tick 的时钟：状态旁的计时读取它，数字持续跳动即可证明界面未冻结。 */
export const clock = signal(Date.now());
setInterval(() => clock.set(Date.now()), 1000);

export function elapsedSeconds(file: FileStore): number {
    if (file.unzipStartedAt === 0) return 0;
    const end = file.unzipFinishedAt || clock();
    return Math.max(0, Math.floor((end - file.unzipStartedAt) / 1000));
}

let nextId = 0;

// 原 produce(setFiles, ...) 就地更新；这里替换数组元素，让读取 item() 的视图重绘。
export function patchFile(id: number, patch: (file: FileStore) => FileStore) {
    files.set(files().map((file) => (file.id === id ? patch(file) : file)));
}

export function newFileStore(path: string): FileStore {
    return {
        id: nextId++,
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

export function fileName(file: FileStore): string {
    return file.path.split(/[\\/]/).pop() ?? file.path;
}

export function fileRunning(file: FileStore): boolean {
    return file.unzipStatus === "Running" || file.unzipStatus === "Testing";
}

/** 状态文字：进行中的三档按阶段切换，终态直接给结果。 */
export function runningLabel(file: FileStore): string {
    if (file.unzipStatus === "Testing") return "校验中";
    if (file.unzipStatus === "Failed") return "解压失败";
    if (file.unzipStatus === "Cancelled") return "已取消";
    if (file.unzipStatus === "Completed") return "已完成";
    if (file.unzippingFile) return "解压中";
    return "展开中";
}

export function fileComplete(file: FileStore): boolean {
    return isUnzipCompleted(file);
}

function applyContents(id: number, data: ArchiveContentsDto) {
    const path = data.multiVolume?.volumes[0] ?? data.path;
    patchFile(id, (file) => {
        const next: FileStore = {
            ...file,
            path,
            password: data.password,
            codepage: data.codepage,
            multiVolume: data.multiVolume,
            hasRootDir: data.hasRootDir,
            contents: fileTreeFromDto(data.contents),
        };
        next.count = countTree(next);
        return next;
    });
    expanded.set([...new Set([...expanded(), `item-${id}`])]);
}

/**
 * 原 Tauri 的分卷合并：Rust 对每个拖入的卷各回传一份结果，path 都是第 1 卷，
 * actualPath 是当前卷。若第 1 卷条目已存在（说明同组另一卷先到），删掉当前卷的独立条目，
 * 只保留第 1 卷这一个条目；否则把当前卷作为第 1 卷条目的载体（applyContents 会改 path）。
 */
export function applyListResult(data: ArchiveContentsDto) {
    const merged = mergeMultiVolume(files(), data);
    if (merged !== files()) files.set(merged);

    const match = files().find(
        (file) =>
            file.path === data.path ||
            file.path === data.multiVolume?.actualPath ||
            data.multiVolume?.volumes.includes(file.path),
    );
    if (match) {
        applyContents(match.id, data);
        return;
    }
    if (files().length === 1) applyContents(files()[0].id, data);
}

/** 供测试/外部数据直接写入压缩包内容，不依赖原生回调。 */
export function applyArchiveContents(path: string, data: ArchiveContentsDto) {
    let file = files().find((item) => item.path === path);
    if (!file) {
        file = newFileStore(path);
        files.set([...files(), file]);
    }
    applyContents(file.id, data);
}

async function listArchives(stores: FileStore[]) {
    if (stores.length === 0) return;
    await EZip.showArchivesContents(
        stores.map((file) => file.path),
        passwordInput(),
        (event) => {
            const result = event.result;
            if (result.status !== "ok") return;
            applyListResult(result.data);
        },
    );
}

export function addPaths(paths: string[]) {
    // 按第 1 卷去重：同组分卷已存在于列表时，不再创建独立条目（否则会先闪一下再被合并删掉），
    // 只把当前卷交给列目录去更新已有条目。
    const existing = new Set(files().map((file) => file.path));
    const fresh: FileStore[] = [];
    const relist: FileStore[] = [];
    for (const path of paths) {
        if (!path) continue;
        const key = firstVolumePath(path) ?? path;
        if (existing.has(key)) {
            const group = files().find((file) => file.path === key);
            if (group) relist.push(group);
            continue;
        }
        existing.add(key);
        const file = newFileStore(path);
        fresh.push(file);
    }
    if (fresh.length > 0) files.set([...files(), ...fresh]);
    void listArchives([...fresh, ...relist]);
}

export function removeArchive(path: string) {
    const removed = files().find(
        (file) => file.path === path || file.multiVolume?.volumes.includes(path),
    );
    files.set(
        files().filter(
            (file) => file.path !== path && !file.multiVolume?.volumes.includes(path),
        ),
    );
    if (removed) {
        expanded.set(expanded().filter((item) => item !== `item-${removed.id}`));
        const paths = removed.multiVolume?.volumes ?? removed.path;
        unzipedPaths.set(unzipedPaths().filter((item) => item !== paths));
        if (recentlyUnzipedPath() === paths) recentlyUnzipedPath.set("");
    }
}

export async function refreshArchive(file: FileStore) {
    patchFile(file.id, (current) => {
        const next: FileStore = {
            ...current,
            contents: fileTreeFromDto([]),
            count: createFileCount(),
            unzippingFile: "",
            unzipStatus: null,
            unzipError: "",
            unzipStartedAt: 0,
            unzipFinishedAt: 0,
        };
        return next;
    });
    await EZip.refreshArchiveContents(
        toArchiveDto(file),
        passwordInput(),
        (event) => {
            if (event.result.status !== "ok") return;
            applyContents(file.id, event.result.data);
        },
    );
}

// 原 unzip event 监听：Running 更新状态，Ok(path) 标记文件树节点，Completed 检查是否全解压完成。
export function handleUnzipedFile(event: UnzipEventDto) {
    const status = event.status;
    const match = files().find(
        (file) =>
            file.path === event.archivePath ||
            file.multiVolume?.volumes.includes(event.archivePath),
    );
    if (!match) return;

    if (status.type === "running") {
        patchFile(match.id, (file) => ({
            ...file,
            unzipStatus: "Running",
            unzipError: "",
            unzipStartedAt: file.unzipStartedAt || Date.now(),
            unzipFinishedAt: 0,
        }));
        return;
    }

    if (status.type === "testing") {
        patchFile(match.id, (file) => ({ ...file, unzipStatus: "Testing", unzipError: "" }));
        return;
    }

    if (status.type === "failed") {
        patchFile(match.id, (file) => ({
            ...file,
            unzipStatus: "Failed",
            unzipError: status.message,
            unzipFinishedAt: Date.now(),
        }));
        return;
    }

    if (status.type === "cancelled") {
        patchFile(match.id, (file) => ({ ...file, unzipStatus: "Cancelled", unzipFinishedAt: Date.now() }));
        return;
    }

    if (status.type === "ok") {
        patchFile(match.id, (file) => {
            const marked = markUnzipped(file.contents, status.path.split(/[\\/]/).filter(Boolean));
            const next: FileStore = {
                ...file,
                contents: marked.tree,
                unzippingFile: marked.name ?? file.unzippingFile,
                // 第一个文件落盘即离开校验阶段，标题行不再显示"校验中"。
                unzipStatus: "Running",
            };
            next.count = countTree(next);
            return next;
        });
        return;
    }

    if (status.type === "completed") {
        // Rust 侧已把落地路径写进 history.json；这里同步内存 signal，让历史视图即时可见。
        for (const destination of status.destinations) {
            appendUnzipHistory(destination, event.archivePath, status.sourceExists);
        }
    }
    patchFile(match.id, (file) => ({ ...file, unzipStatus: "Completed", unzipFinishedAt: Date.now() }));
    const completed = files().find((file) => file.id === match.id);
    if (completed && isUnzipCompleted(completed)) {
        const paths = completed.multiVolume?.volumes ?? completed.path;
        unzipedPaths.set([...unzipedPaths(), paths]);
        recentlyUnzipedPath.set(paths);
    }
}
