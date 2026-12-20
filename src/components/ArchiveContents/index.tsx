/**
 * 对应原 ArchiveContents.tsx：监听 DRAG_DROP、维护 files store、处理 show/refresh/unzip 事件。
 * 原 Tauri listen + emit → 这里用面板内 onFileDrop + EZip 的 Callback。
 * 原 createStore/produce → files signal + patchFile；用稳定 key 保持 Accordion 展开状态。
 */
import { Scroll, signal, Text, View } from "nsh";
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

import { passwordInput } from "../Password";
import { type FileStore } from "../../model";
import { colors, tints } from "shadcn-nsh/theme";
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
} from "../../utils";
import { ArchiveContent } from "./ArchiveContent";
import { CodepageButton } from "../CodepageButton";
import {
    LoadingArchiveButton,
    RefreshArchiveButton,
    RemoveArchiveButton,
} from "../ArchiveButtons";
import { UnzipControl } from "../UnzipControl";

const files = signal<FileStore[]>([]);
const expanded = signal<string[]>([]);
const unzipedPaths = signal<(string | string[])[]>([]);
const recentlyUnzipedPath = signal<string | string[]>("");
const dropActive = signal(false);

/** 每秒 tick 的时钟：状态旁的计时读取它，数字持续跳动即可证明界面未冻结。 */
export const clock = signal(Date.now());
setInterval(() => clock.set(Date.now()), 1000);

function elapsedSeconds(file: FileStore): number {
    if (file.unzipStartedAt === 0) return 0;
    const end = file.unzipFinishedAt || clock();
    return Math.max(0, Math.floor((end - file.unzipStartedAt) / 1000));
}

let nextId = 0;

// 原 produce(setFiles, ...) 就地更新；这里替换数组元素，让读取 item() 的视图重绘。
function patchFile(id: number, patch: (file: FileStore) => FileStore) {
    files.set(files().map((file) => (file.id === id ? patch(file) : file)));
}

function newFileStore(path: string): FileStore {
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

function fileName(file: FileStore): string {
    return file.path.split(/[\\/]/).pop() ?? file.path;
}

function fileRunning(file: FileStore): boolean {
    return file.unzipStatus === "Running" || file.unzipStatus === "Testing";
}

/** 状态槽位的文字：同一条解压流水线的三档进行态，按阶段切换。 */
function runningLabel(file: FileStore): string {
    if (file.unzipStatus === "Testing") return "校验中";
    if (file.unzippingFile) return "解压中";
    return "展开中";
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

    patchFile(match.id, (file) => ({ ...file, unzipStatus: "Completed", unzipFinishedAt: Date.now() }));
    const completed = files().find((file) => file.id === match.id);
    if (completed && isUnzipCompleted(completed)) {
        const paths = completed.multiVolume?.volumes ?? completed.path;
        unzipedPaths.set([...unzipedPaths(), paths]);
        recentlyUnzipedPath.set(paths);
    }
}

export function ArchiveContents() {
    return (
        <View testID="archive-contents-root" style={{ flex: 1, gap: 8, padding: 8 }}>
            <Label>{"压缩内容"}</Label>
            <UnzipControl
                files={files}
                unzipedPaths={unzipedPaths()}
                recentlyUnzipedPath={recentlyUnzipedPath()}
                onUnzipedArchive={handleUnzipedFile}
                onRemove={removeArchive}
            />

            <View
                testID="archive-list"
                style={{
                    flex: 1,
                    backgroundColor: dropActive() ? tints.primary : colors.card,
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
                <Scroll testID="archive-list-scroll" style={{ flex: 1 }} horizontal={false}>
                        <Accordion
                        multiple
                        value={expanded()}
                        onValueChange={(value) => expanded.set(value)}
                    >
                        {/* key 只跟 id 走：状态更新时复用行，保住内部文件树的展开状态。 */}
                        <Each of={files()} key={(item) => item.id}>
                            {(item) => (
                                <AccordionItem value={`item-${item().id}`}>
                                    <AccordionHeader>
                                        <AccordionTrigger testID={`archive-trigger-${item().id}`}>
                                            <View
                                                style={{
                                                    flex: 1,
                                                    minWidth: 0,
                                                    flexDirection: "row",
                                                    alignItems: "center",
                                                    gap: 8,
                                                }}
                                            >
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <Text
                                                            style={{
                                                                flexShrink: 1,
                                                                minWidth: 0,
                                                                fontSize: 13,
                                                                fontWeight: "600",
                                                                color: fileComplete(item()) ? colors.primaryInk : colors.foreground,
                                                            }}
                                                        >
                                                            {fileName(item())}
                                                        </Text>
                                                    </TooltipTrigger>
                                                    <TooltipContent>{item().path}</TooltipContent>
                                                </Tooltip>
                                                <Separator orientation="vertical" />
                                                <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                                                    {`📁${item().count.dir[1]}/${item().count.dir[0]}`}
                                                </Text>
                                                <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                                                    {`📄${item().count.file[1]}/${item().count.file[0]}`}
                                                </Text>
                                                <If when={item().multiVolume}>
                                                    <Badge tone="info">
                                                        {`分卷：${item().multiVolume?.volumes.length ?? 0}`}
                                                    </Badge>
                                                </If>
                                            </View>
                                            <View
                                                testID={`archive-actions-${item().id}`}
                                                style={{
                                                    flexDirection: "row",
                                                    alignItems: "center",
                                                    flexShrink: 0,
                                                    gap: 4,
                                                }}
                                            >
                                                <If when={fileRunning(item())}>
                                                    <Text
                                                        testID={`archive-status-${item().id}`}
                                                        style={{ fontSize: 12, color: colors.mutedForeground }}
                                                    >
                                                        {`${runningLabel(item())} ⏳ ${elapsedSeconds(item())}s`}
                                                    </Text>
                                                </If>
                                                <If when={item().unzipStatus === "Failed"}>
                                                    <Badge testID={`archive-failed-${item().id}`} tone="destructive">
                                                        {"解压失败"}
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
                                            </View>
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
                                                <Text
                                                    testID={`archive-unzipping-${item().id}`}
                                                    style={{ fontSize: 12, color: colors.mutedForeground }}
                                                >
                                                    {`Unzipping: ${item().unzippingFile}`}
                                                </Text>
                                            </If>
                                            <If when={item().unzipError}>
                                                <Text
                                                    testID={`archive-error-${item().id}`}
                                                    style={{ fontSize: 12, color: colors.destructive, flex: 1, minWidth: 0 }}
                                                >
                                                    {item().unzipError}
                                                </Text>
                                            </If>
                                        </View>
                                        <Accordion multiple>
                                            <Each of={item().hasRootDir ? item().contents.children : [item().contents]}>
                                                {(child) => (
                                                    <ArchiveContent
                                                        contents={child()}
                                                        unzippingFile={item().unzippingFile}
                                                        running={fileRunning(item())}
                                                    />
                                                )}
                                            </Each>
                                        </Accordion>
                                    </AccordionPanel>
                                </AccordionItem>
                            )}
                        </Each>
                    </Accordion>
                </Scroll>
            </View>
        </View>
    );
}
