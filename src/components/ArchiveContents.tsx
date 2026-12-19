/**
 * 对应原 ArchiveContents.tsx：监听 DRAG_DROP、维护 files store、处理 show/refresh/unzip 事件。
 * 原 Tauri listen + emit → 这里用面板内 onFileDrop + EZip 的 Callback。
 * 原 createStore/produce → files signal + patchFile；version 递增后作为 Each key 强制行重建。
 */
import { signal, Text, View } from "nsh";
import { EZip, type ArchiveContentsDto, type UnzipEventDto } from "e-zip-native";
import {
    Accordion,
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "shadcn-nsh/accordion";
import { Badge } from "shadcn-nsh/badge";
import { Label } from "shadcn-nsh/label";
import { Separator } from "shadcn-nsh/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

import { appConfig } from "./Config";
import { passwordInput } from "./Password";
import { colors, type FileStore } from "../model";
import {
    countTree,
    createFileCount,
    fileTreeFromDto,
    fileUrlToPath,
    isUnzipCompleted,
    markUnzipped,
    toArchiveDto,
} from "../utils";
import { ArchiveContent } from "./ArchiveContent";
import { CodepageButton } from "./CodepageButton";
import { LoadingArchiveButton } from "./LoadingArchiveButton";
import { RefreshArchiveButton } from "./RefreshArchiveButton";
import { RemoveArchiveButton } from "./RemoveArchiveButton";
import { UnzipControl } from "./UnzipControl";

const files = signal<FileStore[]>([]);
const expanded = signal<string[]>([]);
const unzipedPaths = signal<(string | string[])[]>([]);
const recentlyUnzipedPath = signal<string | string[]>("");
const dropActive = signal(false);

let nextId = 0;

// 原 produce(setFiles, ...) 就地更新；这里替换数组元素并递增 version，确保 Each 行重建。
function patchFile(id: number, patch: (file: FileStore) => FileStore) {
    files.set(
        files().map((file) =>
            file.id === id ? { ...patch(file), version: file.version + 1 } : file,
        ),
    );
}

function newFileStore(path: string): FileStore {
    return {
        id: nextId++,
        version: 0,
        path,
        password: null,
        codepage: null,
        multiVolume: null,
        hasRootDir: false,
        contents: fileTreeFromDto([]),
        count: createFileCount(),
        unzippingFile: "",
        unzipStatus: null,
    };
}

function fileName(file: FileStore): string {
    return file.path.split(/[\\/]/).pop() ?? file.path;
}

function fileRunning(file: FileStore): boolean {
    return file.unzipStatus === "Running";
}

function fileComplete(file: FileStore): boolean {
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

async function listArchives(stores: FileStore[]) {
    if (stores.length === 0) return;
    await EZip.showArchivesContents(
        stores.map((file) => file.path),
        passwordInput(),
        (event) => {
            const result = event.result;
            if (result.status !== "ok") return;
            const data = result.data;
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
        },
    );
}

export function addPaths(paths: string[]) {
    const existing = new Set(files().map((file) => file.path));
    const fresh = paths
        .filter((path) => path && !existing.has(path))
        .map((path) => {
            const file = newFileStore(path);
            existing.add(path);
            return file;
        });
    if (fresh.length === 0) return;
    files.set([...files(), ...fresh]);
    void listArchives(fresh);
}

function removeArchive(path: string) {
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

async function refreshArchive(file: FileStore) {
    patchFile(file.id, (current) => {
        const next: FileStore = {
            ...current,
            contents: fileTreeFromDto([]),
            count: createFileCount(),
            unzippingFile: "",
            unzipStatus: null,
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

function deletePaths(paths: (string | string[])[]) {
    void EZip.deleteArchives(paths.flat(), (event) => {
        if (!event.error) removeArchive(event.path);
    });
}

// 原 unzip event 监听：Running 更新状态，Ok(path) 标记文件树节点，Completed 检查是否全解压完成。
function handleUnzipedFile(event: UnzipEventDto) {
    const status = event.status;
    const match = files().find(
        (file) =>
            file.path === event.archivePath ||
            file.multiVolume?.volumes.includes(event.archivePath),
    );
    if (!match) return;

    if (status.type === "running") {
        patchFile(match.id, (file) => ({ ...file, unzipStatus: "Running" }));
        return;
    }

    if (status.type === "ok") {
        patchFile(match.id, (file) => {
            const marked = markUnzipped(file.contents, status.path.split(/[\\/]/).filter(Boolean));
            const next: FileStore = {
                ...file,
                unzippingFile: marked ?? file.unzippingFile,
            };
            next.count = countTree(next);
            return next;
        });
        return;
    }

    patchFile(match.id, (file) => ({ ...file, unzipStatus: "Completed" }));
    const completed = files().find((file) => file.id === match.id);
    if (completed && isUnzipCompleted(completed)) {
        const paths = completed.multiVolume?.volumes ?? completed.path;
        unzipedPaths.set([...unzipedPaths(), paths]);
        recentlyUnzipedPath.set(paths);
        if (appConfig.autoDelete()) deletePaths([paths]);
    }
}

export function ArchiveContents() {
    return (
        <View style={{ flex: 1, gap: 8, padding: 8 }}>
            <Label>{"压缩内容"}</Label>
            <UnzipControl
                files={files}
                unzipedPaths={unzipedPaths()}
                recentlyUnzipedPath={recentlyUnzipedPath()}
                onUnzipedArchive={handleUnzipedFile}
                onRemove={removeArchive}
            />

            <View
                style={{
                    flex: 1,
                    backgroundColor: dropActive() ? colors.accentSoft : colors.panel,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: colors.line,
                    padding: 8,
                }}
                onFileDragEnter={() => dropActive.set(true)}
                onFileDragLeave={() => dropActive.set(false)}
                onFileDrop={(event: { uris: string[] }) => {
                    dropActive.set(false);
                    addPaths(event.uris.map(fileUrlToPath));
                }}
            >
                <Accordion
                    multiple
                    value={expanded()}
                    onValueChange={(value) => expanded.set(value)}
                >
                    {/* key 加 version：原 Solid store 的深层更新在 NSH 中不会自动重绘行，需重建。 */}
                    <Each of={files()} key={(item) => `${item.id}-${item.version}`}>
                        {(item) => (
                            <AccordionItem value={`item-${item().id}`}>
                                <AccordionHeader>
                                    <AccordionTrigger>
                                        <Tooltip>
                                            <TooltipTrigger>
                                                <Text
                                                    style={{
                                                        fontSize: 13,
                                                        fontWeight: "600",
                                                        color: fileComplete(item()) ? colors.violet : colors.ink,
                                                    }}
                                                >
                                                    {fileName(item())}
                                                </Text>
                                            </TooltipTrigger>
                                            <TooltipContent>{item().path}</TooltipContent>
                                        </Tooltip>
                                        <Separator orientation="vertical" />
                                        <Text style={{ fontSize: 12, color: colors.muted }}>
                                            {`📁${item().count.dir[1]}/${item().count.dir[0]}`}
                                        </Text>
                                        <Text style={{ fontSize: 12, color: colors.muted }}>
                                            {`📄${item().count.file[1]}/${item().count.file[0]}`}
                                        </Text>
                                        <If when={item().multiVolume}>
                                            <Badge tone="info">
                                                {`分卷：${item().multiVolume?.volumes.length ?? 0}`}
                                            </Badge>
                                        </If>
                                        <If when={fileRunning(item())}>
                                            <LoadingArchiveButton />
                                        </If>
                                        <If when={!fileRunning(item())}>
                                            <RefreshArchiveButton
                                                onRefresh={() => void refreshArchive(item())}
                                            />
                                        </If>
                                        <RemoveArchiveButton
                                            onRemove={() => removeArchive(item().path)}
                                            disabled={files().some((file) => fileRunning(file))}
                                        />
                                    </AccordionTrigger>
                                </AccordionHeader>
                                <AccordionPanel>
                                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                                        <CodepageButton
                                            codepage={item().codepage ?? null}
                                            setCodepage={(codepage) => {
                                                const current = item();
                                                patchFile(current.id, (file) => ({ ...file, codepage }));
                                                void refreshArchive({ ...current, codepage });
                                            }}
                                            onRefresh={() => void refreshArchive(item())}
                                        />
                                        <If when={item().password}>
                                            <Badge tone="info">{item().password ?? ""}</Badge>
                                        </If>
                                        <If when={item().unzippingFile}>
                                            <Text style={{ fontSize: 12, color: colors.muted }}>
                                                {`Unzipping: ${item().unzippingFile}`}
                                            </Text>
                                        </If>
                                    </View>
                                    <Accordion multiple>
                                        <Each of={item().hasRootDir ? item().contents.children : [item().contents]}>
                                            {(child) => (
                                                <ArchiveContent contents={child()} />
                                            )}
                                        </Each>
                                    </Accordion>
                                </AccordionPanel>
                            </AccordionItem>
                        )}
                    </Each>
                </Accordion>
            </View>
        </View>
    );
}
