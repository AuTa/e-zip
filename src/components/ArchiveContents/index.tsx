/**
 * 对应原 ArchiveContents.tsx：监听 DRAG_DROP、维护文件树展开状态、渲染压缩包列表。
 * 状态和解压事件逻辑已抽到 src/store.ts，中栏与右栏共享同一份 archives()；
 * 这里只保留视图，并 re-export 供测试夹具注入。
 * 文件树改用 shadcn-nsh Tree：自带图标与展开，不再递归 ArchiveContent、不再做落盘高亮。
 * 每个压缩包用独立的 Collapsible 展开，不再需要外层 Accordion 统一管理展开项。
 */
import { batch, computed, effect, Scroll, signal, Text, View } from "nsh";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "shadcn-nsh/collapsible";
import { Badge } from "shadcn-nsh/badge";
import { Separator } from "shadcn-nsh/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";
import { Tree, TreeRow, treeRowHeight, type TreeItem } from "shadcn-nsh/tree";

import { colors, tints } from "shadcn-nsh/theme";
import { type ArchiveStore, type ArchiveTree } from "../../model";
import {
    addPaths,
    applyArchiveContents,
    clock,
    fileRunning,
    archiveName,
    archives,
    handleUnzipedFile,
    patchArchive,
    refreshArchive,
    removeArchive,
    recentlyUnzipedPath,
    stateOf,
    unzipedPaths,
    unzipTicks,
} from "../../store";
import {
    type CountPair,
    countTotal,
    emptyCount,
    fileUrlToPath,
    nodeName,
    nodePath,
    normalizeTickPath,
    tickBelongsTo,
} from "../../utils";
import { CodepageButton } from "../CodepageButton";
import {
    LoadingArchiveButton,
    RefreshArchiveButton,
    RemoveArchiveButton,
} from "../ArchiveButtons";
import { UnzipControl } from "../UnzipControl";

export { applyArchiveContents, clock, handleUnzipedFile };

/** 空目录时放一个占位项撑出一行高度，替代容器 minHeight。 */
const EMPTY_TREE_ITEM: TreeItem = { id: "__empty__", label: "" };

/** ArchiveTree 转成 Tree 的 items：id 用归一化路径（与 tick 对齐），label 用节点名，空 children 当叶子。 */
function toTreeItems(contents: ArchiveTree, prefix = ""): TreeItem[] {
    return contents.children.map((node) => {
        const id = normalizeTickPath(nodePath(node, prefix));
        const children = toTreeItems(node, id);
        return children.length > 0 ? { id, label: nodeName(node.value), children } : { id, label: nodeName(node.value) };
    });
}

/** 单个压缩包行。done 计数与完成路径集合一次遍历派生，用 batch 原子写入两个 signal。 */
function ArchiveItem(props: { archive: () => ArchiveStore; }) {
    const archive = props.archive;
    const done = signal<CountPair>({ dir: 0, file: 0 });
    const donePaths = signal<Map<string, boolean>>(new Map());
    effect(() => {
        const ticks = unzipTicks();
        const current = archive();
        const seen = new Map<string, boolean>();
        for (const tick of ticks) {
            if (!tickBelongsTo(tick, current)) continue;
            seen.set(normalizeTickPath(tick.path), tick.isDir);
        }
        const count = emptyCount();
        for (const isDir of seen.values()) {
            if (isDir) count.dir += 1;
            else count.file += 1;
        }
        batch(() => {
            done.set(count);
            donePaths.set(seen);
        });
    });
    const total = computed(() => countTotal(archive().contents, archive().hasRootDir));
    const treeItems = computed(() => {
        const items = toTreeItems(archive().contents);
        return items.length > 0 ? items : [EMPTY_TREE_ITEM];
    });
    const treeExpanded = signal<string[]>([]);
    const running = () => fileRunning(stateOf(archive().id));
    const dirCount = () => `${done().dir}/${total().dir}`;
    const fileCount = () => `${done().file}/${total().file}`;

    return (
        <Collapsible defaultOpen>
            <CollapsibleTrigger
                chevron="down"
                testID={`archive-trigger-${archive().id}`}
                style={{ marginHorizontal: 0, paddingStart: 0, paddingEnd: 0, borderRadius: 8 }}
            >
                <View style={{ flexDirection: "row", alignItems: "center", flexGrow: 1, gap: 8 }}>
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
                                        color: colors.foreground,
                                    }}
                                >
                                    {archiveName(archive())}
                                </Text>
                            </TooltipTrigger>
                            <TooltipContent>{archive().path}</TooltipContent>
                        </Tooltip>
                        <Separator orientation="vertical" />
                        <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                            {`📁${dirCount()}`}
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                            {`📄${fileCount()}`}
                        </Text>
                        <If when={archive().multiVolume}>
                            <Badge tone="info">
                                {`分卷：${archive().multiVolume?.volumes.length ?? 0}`}
                            </Badge>
                        </If>
                    </View>
                    <View
                        testID={`archive-actions-${archive().id}`}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            flexShrink: 0,
                            gap: 4,
                        }}
                    >
                        <If when={running()}>
                            <LoadingArchiveButton />
                        </If>
                        <If when={!running()}>
                            <RefreshArchiveButton
                                onRefresh={() => void refreshArchive(archive())}
                            />
                        </If>
                        <RemoveArchiveButton
                            onRemove={() => removeArchive(archive().path)}
                            disabled={archives().some((item) => fileRunning(stateOf(item.id)))}
                        />
                    </View>
                </View>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <CodepageButton
                        codepage={archive().codepage ?? null}
                        onApply={(codepage) => {
                            const current = archive();
                            const updated = { ...current, codepage };
                            patchArchive(current.id, () => updated);
                            void refreshArchive(updated);
                        }}
                    />
                    <If when={archive().password}>
                        <Badge tone="info">{archive().password ?? ""}</Badge>
                    </If>
                </View>
                <View testID="archive-tree">
                    <Tree
                        items={treeItems()}
                        expanded={treeExpanded()}
                        accessibilityLabel={`${archiveName(archive())} 内容`}
                        onExpandedChange={(expanded) => treeExpanded.set(expanded)}
                        renderItem={(entry) =>
                            entry.id === EMPTY_TREE_ITEM.id ? (
                                <View style={{ height: treeRowHeight() }} />
                            ) : (
                                <TreeRow
                                    entry={entry}
                                    detail={donePaths().has(entry.id) && !donePaths().get(entry.id) ? "✓" : undefined}
                                />
                            )
                        }
                    />
                </View>
            </CollapsibleContent>
        </Collapsible>
    );
}

export function ArchiveContents() {
    // 拖放高亮是纯本组件 UI 状态，下沉到这里，不进 store。
    const dropActive = signal(false);
    return (
        <View
            testID="archive-contents-root"
            style={{ flex: 1, gap: 8, padding: 8 }}
        >
            <View testID="archive-header" style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-start" }}>
                <UnzipControl
                    archives={archives}
                    running={archives().some((item) => fileRunning(stateOf(item.id)))}
                    unzipedPaths={unzipedPaths()}
                    recentlyUnzipedPath={recentlyUnzipedPath()}
                    onUnzipedArchive={handleUnzipedFile}
                    onRemove={removeArchive}
                />
            </View>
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
                onFileDrop={(event: { uris: string[]; }) => {
                    dropActive.set(false);
                    addPaths(event.uris.map(fileUrlToPath));
                }}
            >
                <Scroll testID="archive-list-scroll" style={{ flex: 1 }} horizontal={false}>
                    {/* key 只跟 id 走：状态更新时复用行，保住 Collapsible 与内部文件树的展开状态。 */}
                    <Each of={archives()} key={(item) => item.id}>
                        {(item) => <ArchiveItem archive={item} />}
                    </Each>
                    <If when={archives().length === 0}>
                        <View
                            testID="archive-empty"
                            style={{ flex: 1, alignItems: "center", justifyContent: "center", minHeight: 120, gap: 4 }}
                        >
                            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.mutedForeground }}>
                                {"压缩内容"}
                            </Text>
                            <Text style={{ fontSize: 13, color: colors.mutedForeground }}>
                                {"拖动压缩包到此处"}
                            </Text>
                        </View>
                    </If>
                </Scroll>
            </View>
        </View>
    );
}

