/**
 * 对应原 ArchiveContents.tsx：监听 DRAG_DROP、维护文件树展开状态、渲染压缩包列表。
 * 状态和解压事件逻辑已抽到 src/store.ts，中栏与右栏共享同一份 files()；
 * 这里只保留视图，并 re-export 供测试夹具注入。
 */
import { Scroll, Text, View } from "nsh";
import {
    Accordion,
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "shadcn-nsh/accordion";
import { Badge } from "shadcn-nsh/badge";
import { Separator } from "shadcn-nsh/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

import { colors, tints } from "shadcn-nsh/theme";
import {
    addPaths,
    applyArchiveContents,
    clock,
    dropActive,
    expanded,
    fileComplete,
    fileRunning,
    fileName,
    files,
    handleUnzipedFile,
    patchFile,
    refreshArchive,
    removeArchive,
    recentlyUnzipedPath,
    unzipedPaths,
} from "../../store";
import { fileUrlToPath } from "../../utils";
import { ArchiveContent } from "./ArchiveContent";
import { CodepageButton } from "../CodepageButton";
import {
    LoadingArchiveButton,
    RefreshArchiveButton,
    RemoveArchiveButton,
} from "../ArchiveButtons";
import { UnzipControl } from "../UnzipControl";

export { applyArchiveContents, clock, handleUnzipedFile };

export function ArchiveContents() {
    return (
        <View
            testID="archive-contents-root"
            style={{ flex: 1, gap: 8, padding: 8 }}
        >
            <View testID="archive-header" style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-start" }}>
                <UnzipControl
                    files={files}
                    running={files().some(fileRunning)}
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
                                                onApply={(codepage) => {
                                                    const current = item();
                                                    const updated = { ...current, codepage };
                                                    patchFile(current.id, () => updated);
                                                    void refreshArchive(updated);
                                                }}
                                            />
                                            <If when={item().password}>
                                                <Badge tone="info">{item().password ?? ""}</Badge>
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
                    <If when={files().length === 0}>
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
