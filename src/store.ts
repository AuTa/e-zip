/**
 * 解压工作流的状态层：压缩包列表、解压事件流、事件处理。
 * 从 ArchiveContents 抽出，供中栏（控制/概览/详情）和右栏（文件树）共享同一份状态。
 * 独立于视图组件，历史 page 替换整个主区时状态不中断。
 *
 * store 只放两类东西：
 * - 必须跨组件共享的数据源：archives（不变内容）、archiveStates（解压状态）、unzipHistory、currentView、clock。
 * - 原生回调的唯一分发点 unzipTicks()：只记录原始事件，不做任何统计。
 * 各组件自己订阅它派生自己需要的统计：概览数文件、Contents 增量派生单包计数与高亮。
 * 这样 store 里没有"派生统计"signal，统计归各组件。
 */
import { signal } from 'nsh';
import { EZip, type ArchiveContentsDto, type HistoryEntryDto, type UnzipEventDto } from 'e-zip-native';

import { type ArchiveStore, type UnzipState, type UnzipTick } from './model';
export type { UnzipTick } from './model';
import {
    countDoneTicks,
    countTotal,
    archiveTreeFromDto,
    fileUrlToPath,
    firstVolumePath,
    isUnzipCompleted,
    mergeMultiVolume,
    toArchiveDto,
} from './utils';
import { passwordInput } from './components/Password';

/** 不变内容：压缩包元信息与目录树。 */
export const archives = signal<ArchiveStore[]>([]);

/** 解压状态，按压缩包 id 索引。 */
export const archiveStates = signal<Record<number, UnzipState>>({});

/** 原生回调的唯一分发点：只记录原始落盘事件，不做统计。各组件订阅它派生自己的计数。 */
export const unzipTicks = signal<UnzipTick[]>([]);
export function pushUnzipTick(tick: UnzipTick): void {
    unzipTicks.update((ticks: UnzipTick[]) => [...ticks, tick]);
}

/** 清掉某个包（含分卷全部路径）的落盘事件，移除或刷新时调用，避免旧 tick 残留到新包。 */
function clearTicksFor(archive: ArchiveStore) {
    const paths = new Set([archive.path, ...(archive.multiVolume?.volumes ?? [])]);
    const current = unzipTicks();
    const next = current.filter((tick) => !paths.has(tick.archivePath));
    if (next.length !== current.length) unzipTicks.set(next);
}

export function createUnzipState(): UnzipState {
    return {
        unzipStatus: null,
        unzipError: '',
        unzipStartedAt: 0,
        unzipFinishedAt: 0,
    };
}

/** 读取单个压缩包的解压状态；缺省时返回新对象，不写回 signal。 */
export const stateOf = (id: number): UnzipState => archiveStates()[id] ?? createUnzipState();

/** 写入单个压缩包的解压状态。 */
function patchState(id: number, patch: (state: UnzipState) => UnzipState) {
    archiveStates.update((current) => ({ ...current, [id]: patch(current[id] ?? createUnzipState()) }));
}

export const unzipedPaths = signal<(string | string[])[]>([]);
export const recentlyUnzipedPath = signal<string | string[]>('');
/** 最近解压历史，最新在前；来源是 Rust 侧 data_dir()/history.json。 */
export const unzipHistory = signal<HistoryEntryDto[]>([]);
/** 主区当前视图：解压工作流或最近解压历史。 */
export type MainView = 'unzip' | 'history';
export const currentView = signal<MainView>('unzip');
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

export function elapsedSeconds(state: UnzipState): number {
    if (state.unzipStartedAt === 0) return 0;
    const end = state.unzipFinishedAt || clock();
    return Math.max(0, Math.floor((end - state.unzipStartedAt) / 1000));
}

let nextId = 0;

/** 列目录时写入不变内容：替换数组元素，让读取 archives() 的视图重绘。 */
export function patchArchive(id: number, patch: (archive: ArchiveStore) => ArchiveStore) {
    archives.update((current) => current.map((archive) => (archive.id === id ? patch(archive) : archive)));
}

export function newArchiveStore(path: string): ArchiveStore {
    return {
        id: nextId++,
        path,
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
        contents: archiveTreeFromDto([]),
    };
}

export function archiveName(archive: ArchiveStore): string {
    return archive.path.split(/[\\/]/).pop() ?? archive.path;
}

export function fileRunning(state: UnzipState): boolean {
    return state.unzipStatus === 'Running' || state.unzipStatus === 'Testing';
}

/** 状态文字：进行中的三档按阶段切换，终态直接给结果。currentFile 从 tick 派生。 */
export function runningLabel(state: UnzipState, currentFile: string): string {
    // Testing 是包状态，首个文件落盘后由 tick 派生出"解压中"，文件事件不回写包状态。
    if (state.unzipStatus === 'Testing') return currentFile ? '解压中' : '校验中';
    if (state.unzipStatus === 'Failed') return '解压失败';
    if (state.unzipStatus === 'Cancelled') return '已取消';
    if (state.unzipStatus === 'Completed') return '已完成';
    if (currentFile) return '解压中';
    return '展开中';
}

export function archiveComplete(archive: ArchiveStore, ticks: readonly UnzipTick[]): boolean {
    return isUnzipCompleted(countTotal(archive.contents, archive.hasRootDir), countDoneTicks(ticks, archive));
}

function applyContents(id: number, data: ArchiveContentsDto) {
    const path = data.multiVolume?.volumes[0] ?? data.path;
    const tree = archiveTreeFromDto(data.contents);
    patchArchive(id, (archive) => ({
        ...archive,
        path,
        password: data.password,
        codepage: data.codepage,
        multiVolume: data.multiVolume,
        hasRootDir: data.hasRootDir,
        contents: tree,
    }));
}

/**
 * 原 Tauri 的分卷合并：Rust 对每个拖入的卷各回传一份结果，path 都是第 1 卷，
 * actualPath 是当前卷。若第 1 卷条目已存在（说明同组另一卷先到），删掉当前卷的独立条目，
 * 只保留第 1 卷这一个条目；否则把当前卷作为第 1 卷条目的载体（applyContents 会改 path）。
 */
export function applyListResult(data: ArchiveContentsDto) {
    const merged = mergeMultiVolume(archives(), data);
    if (merged !== archives()) archives.set(merged);

    const match = archives().find(
        (archive) => archive.path === data.path || archive.path === data.multiVolume?.actualPath || data.multiVolume?.volumes.includes(archive.path),
    );
    if (match) {
        applyContents(match.id, data);
        return;
    }
    if (archives().length === 1) applyContents(archives()[0].id, data);
}

/** 供测试/外部数据直接写入压缩包内容，不依赖原生回调。 */
export function applyArchiveContents(path: string, data: ArchiveContentsDto) {
    const found = archives().find((item) => item.path === path);
    const archive: ArchiveStore = found ?? newArchiveStore(path);
    if (!found) {
        archives.update((current) => [...current, archive]);
        archiveStates.update((current) => ({ ...current, [archive.id]: createUnzipState() }));
    }
    applyContents(archive.id, data);
}

async function listArchives(stores: ArchiveStore[]) {
    if (stores.length === 0) return;
    await EZip.showArchivesContents(
        stores.map((archive) => archive.path),
        passwordInput(),
        (event) => {
            const result = event.result;
            if (result.status !== 'ok') return;
            applyListResult(result.data);
        },
    );
}

export function addPaths(paths: string[]) {
    // 按第 1 卷去重：同组分卷已存在于列表时，不再创建独立条目（否则会先闪一下再被合并删掉），
    // 只把当前卷交给列目录去更新已有条目。
    const existing = new Set(archives().map((archive) => archive.path));
    const fresh: ArchiveStore[] = [];
    const relist: ArchiveStore[] = [];
    for (const path of paths) {
        if (!path) continue;
        const key = firstVolumePath(path) ?? path;
        if (existing.has(key)) {
            const group = archives().find((archive) => archive.path === key);
            if (group) relist.push(group);
            continue;
        }
        existing.add(key);
        fresh.push(newArchiveStore(path));
    }
    if (fresh.length > 0) {
        archives.update((current) => [...current, ...fresh]);
        archiveStates.update((current) => {
            const next = { ...current };
            for (const archive of fresh) next[archive.id] = createUnzipState();
            return next;
        });
    }
    void listArchives([...fresh, ...relist]);
}

export function removeArchive(path: string) {
    const removed = archives().find((archive) => archive.path === path || archive.multiVolume?.volumes.includes(path));
    archives.update((current) => current.filter((archive) => archive.path !== path && !archive.multiVolume?.volumes.includes(path)));
    if (removed) {
        archiveStates.update((current) => {
            const next = { ...current };
            delete next[removed.id];
            return next;
        });
        const paths = removed.multiVolume?.volumes ?? removed.path;
        unzipedPaths.set(unzipedPaths().filter((item) => item !== paths));
        if (recentlyUnzipedPath() === paths) recentlyUnzipedPath.set('');
        clearTicksFor(removed);
    }
}

export async function refreshArchive(archive: ArchiveStore) {
    patchArchive(archive.id, (current) => ({
        ...current,
        contents: archiveTreeFromDto([]),
    }));
    patchState(archive.id, () => createUnzipState());
    clearTicksFor(archive);
    await EZip.refreshArchiveContents(toArchiveDto(archive), passwordInput(), (event) => {
        if (event.result.status !== 'ok') return;
        applyContents(archive.id, event.result.data);
    });
}

type ArchiveEvent = Extract<UnzipEventDto, { type: 'archive' }>;
type FileEvent = Extract<UnzipEventDto, { type: 'file' }>;

function archiveOf(archivePath: string) {
    return archives().find((archive) => archive.path === archivePath || archive.multiVolume?.volumes.includes(archivePath));
}

function handleFileEvent(event: FileEvent) {
    if (!archiveOf(event.archivePath)) return;
    // 落盘事实只写进 unzipTicks 这一条流；当前文件、高亮、计数、概览都由组件从它派生。
    // 文件树保持列目录时的不变内容，既不写回 archives，也不回写 archiveStates。
    pushUnzipTick({ archivePath: event.archivePath, path: event.path, isDir: event.isDir });
}

function handleArchiveStatus(event: ArchiveEvent) {
    const status = event.status;
    const match = archiveOf(event.archivePath);
    if (!match) return;

    if (status.type === 'running') {
        patchState(match.id, (state) => ({
            ...state,
            unzipStatus: 'Running',
            unzipError: '',
            unzipStartedAt: state.unzipStartedAt || Date.now(),
            unzipFinishedAt: 0,
        }));
        return;
    }

    if (status.type === 'testing') {
        patchState(match.id, (state) => ({ ...state, unzipStatus: 'Testing', unzipError: '' }));
        return;
    }

    if (status.type === 'failed') {
        patchState(match.id, (state) => ({
            ...state,
            unzipStatus: 'Failed',
            unzipError: status.message,
            unzipFinishedAt: Date.now(),
        }));
        return;
    }

    if (status.type === 'cancelled') {
        patchState(match.id, (state) => ({
            ...state,
            unzipStatus: 'Cancelled',
            unzipFinishedAt: Date.now(),
        }));
        return;
    }

    if (status.type === 'completed') {
        // Rust 侧已把落地路径写进 history.json；这里同步内存 signal，让历史视图即时可见。
        for (const destination of status.destinations) {
            appendUnzipHistory(destination, event.archivePath, status.sourceExists);
        }
    }
    patchState(match.id, (state) => ({
        ...state,
        unzipStatus: 'Completed',
        unzipFinishedAt: Date.now(),
    }));
    const finished = archives().find((archive) => archive.id === match.id);
    if (finished && archiveComplete(finished, unzipTicks())) {
        const paths = match.multiVolume?.volumes ?? match.path;
        unzipedPaths.set([...unzipedPaths(), paths]);
        recentlyUnzipedPath.set(paths);
    }
}

/** 原生单条事件流按 archive/file 分流，两类状态各自落库，互不回写。 */
export function handleUnzipedFile(event: UnzipEventDto) {
    if (event.type === 'file') {
        handleFileEvent(event);
        return;
    }
    handleArchiveStatus(event);
}
