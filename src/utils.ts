/**
 * 原：路径统计/解压标记在 Rust fs_tree.rs 与 Solid 组件内完成。
 * 现：这里只做 TS 侧纯函数：file: URL 转路径、文件树包装、计数、解压标记与 DTO 转换。
 */
import type { ArchiveContentsDto, ArchiveDto, FileTreeNodeDto, FsNodeDto } from "e-zip-native";

import type { FileCounter, FileStore, FileTree } from "./model";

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

export function nodePath(contents: FileTree, prefix?: string): string {
    const name = nodeName(contents.value);
    return prefix ? `${prefix}/${name}` : name;
}

/**
 * 文件树节点是否正处于解压中：解压进行中（Running）、该节点已被 watcher 创建（unziped）、
 * 且节点名与当前 unzippingFile 匹配。用于给「正在解压的文件」显示进行中颜色，与已解压完成
 * （violet）区分。名字按 NFC 归一化比较，和 markUnzipped 的路径匹配一致。
 */
export function isNodeUnzipping(
    node: FileTree,
    unzippingFile: string,
    running: boolean,
): boolean {
    if (!running || !unzippingFile || !node.unziped) return false;
    if (node.value.type === "none") return false;
    return norm(node.value.name) === norm(unzippingFile);
}

function dtoToTree(node: FileTreeNodeDto): FileTree {
    return {
        value: node.value,
        children: node.children.map(dtoToTree),
        unziped: false,
    };
}

export function fileTreeFromDto(nodes: FileTreeNodeDto[]): FileTree {
    return {
        value: { type: "none" },
        children: nodes.map(dtoToTree),
        unziped: false,
    };
}

export function createFileCount(): FileCounter {
    return { dir: [0, 0], file: [0, 0] };
}

export function countTree(file: FileStore): FileCounter {
    const count = createFileCount();
    if (!file.hasRootDir) count.dir[0] += 1;
    const walk = (node: FileTree) => {
        if (node.value.type === "dir") count.dir[0] += 1;
        if (node.value.type === "file") count.file[0] += 1;
        if (node.unziped) {
            if (node.value.type === "dir" || node.value.type === "none") count.dir[1] += 1;
            if (node.value.type === "file") count.file[1] += 1;
        }
        node.children.forEach(walk);
    };
    file.contents.children.forEach(walk);
    if (!file.hasRootDir && file.contents.unziped) count.dir[1] += 1;
    return count;
}

export function isUnzipCompleted(file: FileStore): boolean {
    const { dir, file: files } = file.count;
    return (dir[1] > 0 || files[1] > 0) && dir[0] === dir[1] && files[0] === files[1];
}

/**
 * 不可变地标记已解压节点：沿路径复制节点，返回新树和刚标记的名字。
 * 这样状态更新可以只重建树对象，不需要给 Accordion 换 key（换 key 会丢失展开状态）。
 */
export function markUnzipped(
    tree: FileTree,
    parts: string[],
): { tree: FileTree; name: string | null } {
    if (parts.length === 0) return { tree, name: null };
    const wanted = norm(parts[0]);
    const index = tree.children.findIndex((child) => {
        if (child.value.type === "none") return true;
        return "name" in child.value && norm(child.value.name) === wanted;
    });
    if (index < 0) return { tree, name: null };
    const node = tree.children[index];
    const replace = (children: FileTree[]): FileTree => ({ ...tree, children });

    if (parts.length === 1) {
        if (node.unziped) return { tree, name: null };
        const children = tree.children.slice();
        children[index] = { ...node, unziped: true };
        return { tree: replace(children), name: parts[0] };
    }

    const marked = markUnzipped(node, parts.slice(1));
    if (!marked.name) return { tree, name: null };
    const children = tree.children.slice();
    children[index] = marked.tree;
    return { tree: replace(children), name: marked.name };
}

export function toArchiveDto(file: FileStore): ArchiveDto {
    return {
        path: file.path,
        password: file.password || null,
        codepage: file.codepage,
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
    stores: FileStore[],
    data: ArchiveContentsDto,
): FileStore[] {
    if (!data.multiVolume) return stores;
    const first = data.multiVolume.volumes[0];
    const actual = data.multiVolume.actualPath;
    const firstExists = stores.some((file) => file.path === first);
    if (firstExists && actual !== first) {
        return stores.filter((file) => file.path !== actual);
    }
    return stores;
}
