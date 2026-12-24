/**
 * 原：路径统计/解压标记在 Rust fs_tree.rs 与 Solid 组件内完成。
 * 现：这里只做 TS 侧纯函数：file: URL 转路径、文件树包装、计数、解压标记与 DTO 转换。
 */
import type { ArchiveContentsDto, ArchiveDto, FileTreeNodeDto, FsNodeDto } from "e-zip-native";

import type { ArchiveStore, ArchiveTree, UnzipTick } from "./model";

/** 一类计数（目录或文件）：dir/file 各自的数值。 */
export type CountPair = { dir: number; file: number; };

export function norm(value: string): string {
    return value.normalize("NFC");
}

/** 历史时间的本地显示格式，固定宽度便于对齐，也便于按同一构造断言。 */
export function formatHistoryTime(atMs: number): string {
    const date = new Date(atMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fileUrlToPath(uri: string): string {
    if (!uri.startsWith("file:")) return uri;
    let rest = uri.slice("file:".length);
    if (rest.startsWith("//")) rest = rest.slice(2);
    const hash = rest.indexOf("#");
    if (hash >= 0) rest = rest.slice(0, hash);
    const query = rest.indexOf("?");
    if (query >= 0) rest = rest.slice(0, query);
    let path: string;
    try {
        path = decodeURIComponent(rest);
    } catch {
        path = rest;
    }
    if (/^\/[A-Za-z]:\//.test(path)) path = path.slice(1);
    return path;
}

export function nodeName(node: FsNodeDto): string {
    return node.type === "none" ? "*" : node.name;
}

export function nodeIsDir(node: FsNodeDto): boolean {
    return node.type === "none" || node.type === "dir";
}

export function nodePath(contents: ArchiveTree, prefix?: string): string {
    const name = nodeName(contents.value);
    return prefix ? `${prefix}/${name}` : name;
}

/**
 * 文件树节点是否正处于解压中：解压进行中（Running）、该节点已落盘（done）、
 * 且节点名与当前 unzippingFile 匹配。用于给「正在解压的文件」显示进行中颜色，与已解压完成
 * （violet）区分。名字按 NFC 归一化比较。
 */
export function isNodeUnzipping(
    node: ArchiveTree,
    unzippingFile: string,
    running: boolean,
    done: boolean,
): boolean {
    if (!running || !unzippingFile || !done) return false;
    if (node.value.type === "none") return false;
    return norm(node.value.name) === norm(unzippingFile);
}

/** 把落盘路径归一化成以 / 分隔、NFC 的相对路径，便于和节点路径比较。 */
export function normalizeTickPath(path: string): string {
    return norm(path.split(/[\\/]/).filter(Boolean).join("/"));
}

/** 节点在压缩包内的相对路径（none 哨兵根不贡献路径段），用 / 分隔、NFC 归一化。 */
export function nodeTickPath(node: ArchiveTree, parent: string): string {
    if (node.value.type === "none") return parent;
    const name = norm(nodeName(node.value));
    return parent ? `${parent}/${name}` : name;
}

/** tick 是否属于该压缩包（兼容分卷路径）。 */
export function tickBelongsTo(tick: UnzipTick, archive: ArchiveStore): boolean {
    return tick.archivePath === archive.path || (archive.multiVolume?.volumes.includes(tick.archivePath) ?? false);
}

/** 某压缩包已落盘的路径集合，按路径去重。 */
export function doneTickPaths(ticks: readonly UnzipTick[], archive: ArchiveStore): Set<string> {
    const set = new Set<string>();
    for (const tick of ticks) {
        if (tickBelongsTo(tick, archive)) set.add(normalizeTickPath(tick.path));
    }
    return set;
}

/** 当前文件：该包最后一条落盘事件路径的末段，从 tick 派生，不另存副本。 */
export function currentUnzipFile(ticks: readonly UnzipTick[], archive: ArchiveStore): string {
    for (let i = ticks.length - 1; i >= 0; i--) {
        const tick = ticks[i]!;
        if (tickBelongsTo(tick, archive)) return normalizeTickPath(tick.path).split("/").pop() ?? "";
    }
    return '';
}

function dtoToArchiveTree(node: FileTreeNodeDto): ArchiveTree {
    return {
        value: node.value,
        children: node.children.map(dtoToArchiveTree),
    };
}

export function archiveTreeFromDto(nodes: FileTreeNodeDto[]): ArchiveTree {
    return {
        value: { type: "none" },
        children: nodes.map(dtoToArchiveTree),
    };
}

export function emptyCount(): CountPair {
    return { dir: 0, file: 0 };
}

/** 列目录时确定的总数，解压过程中不变。 */
export function countTotal(contents: ArchiveTree, hasRootDir: boolean): CountPair {
    const total = emptyCount();
    if (!hasRootDir) total.dir += 1;
    const walk = (node: ArchiveTree) => {
        if (node.value.type === "dir") total.dir += 1;
        if (node.value.type === "file") total.file += 1;
        node.children.forEach(walk);
    };
    contents.children.forEach(walk);
    return total;
}

/** 某压缩包的已解压数，直接从落盘事件派生：按路径去重，文件夹进 dir、文件进 file。 */
export function countDoneTicks(ticks: readonly UnzipTick[], archive: ArchiveStore): CountPair {
    const done = emptyCount();
    const seen = new Map<string, boolean>();
    for (const tick of ticks) {
        if (!tickBelongsTo(tick, archive)) continue;
        seen.set(normalizeTickPath(tick.path), tick.isDir);
    }
    for (const isDir of seen.values()) {
        if (isDir) done.dir += 1;
        else done.file += 1;
    }
    return done;
}

export function isUnzipCompleted(total: CountPair, done: CountPair): boolean {
    return (done.dir > 0 || done.file > 0) && total.dir === done.dir && total.file === done.file;
}

export function toArchiveDto(archive: ArchiveStore): ArchiveDto {
    return {
        path: archive.path,
        password: archive.password || null,
        codepage: archive.codepage,
    };
}

/**
 * 从分卷路径解析出第 1 卷路径，和 Rust multi_volume.rs 的三种后缀规则一致：
 * .partN.rar（保留前导零宽度）、.rNN（两位）、.7z/.zip.NNN（三位）。非分卷返回 null。
 */
export function firstVolumePath(path: string): string | null {
    const part = path.match(/^(.*)\.part(\d+)\.rar$/i);
    if (part) {
        const width = part[2]!.length;
        return `${part[1]}.part${"1".padStart(width, "0")}.rar`;
    }
    const rnum = path.match(/^(.*)\.r(\d+)$/i);
    if (rnum) return `${rnum[1]}.r01`;
    const extnum = path.match(/^(.*)\.(7z|zip)\.(\d+)$/i);
    if (extnum) return `${extnum[1]}.${extnum[2]}.001`;
    return null;
}

/**
 * 分卷合并不变式：Rust 对每个拖入的卷各回传一份结果，path 都是第 1 卷，
 * actualPath 是当前卷。若第 1 卷条目已存在（同组另一卷先到），删掉当前卷的独立条目，
 * 只保留第 1 卷这一个条目；否则原样返回。返回新数组，不改入参。
 */
export function mergeMultiVolume(
    stores: ArchiveStore[],
    data: ArchiveContentsDto,
): ArchiveStore[] {
    if (!data.multiVolume) return stores;
    const first = data.multiVolume.volumes[0];
    const actual = data.multiVolume.actualPath;
    const firstExists = stores.some((archive) => archive.path === first);
    if (firstExists && actual !== first) {
        return stores.filter((archive) => archive.path !== actual);
    }
    return stores;
}
