/**
 * 原：路径统计/解压标记在 Rust fs_tree.rs 与 Solid 组件内完成。
 * 现：这里只做 TS 侧纯函数：file: URL 转路径、文件树包装、计数、解压标记与 DTO 转换。
 */
import type { ArchiveDto, FileTreeNodeDto, FsNodeDto } from "e-zip-native";

import type { FileCounter, FileStore, FileTree } from "./model";

export function norm(value: string): string {
    return value.normalize("NFC");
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

export function markUnzipped(tree: FileTree, parts: string[]): string | null {
    if (parts.length === 0) return null;
    const wanted = norm(parts[0]);
    const node = tree.children.find((child) => {
        if (child.value.type === "none") return true;
        return "name" in child.value && norm(child.value.name) === wanted;
    });
    if (!node) return null;
    if (parts.length === 1) {
        if (node.unziped) return null;
        node.unziped = true;
        return parts[0];
    }
    return markUnzipped(node, parts.slice(1));
}

export function toArchiveDto(file: FileStore): ArchiveDto {
    return {
        path: file.path,
        password: file.password || null,
        codepage: file.codepage,
    };
}
