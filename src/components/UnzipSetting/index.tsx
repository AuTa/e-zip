/**
 * 中栏：解压工作流面板。保留 TargetDir / Password，并从右栏移入解压控制区，
 * 新增全局概览与当前解压详情。状态全部来自 src/store.ts，跟着解压实时变化。
 * 这是工作流面板不是可隐藏的设置，所以不折叠。
 */
import { computed, signal, Text, View } from "nsh";
import { Badge } from "shadcn-nsh/badge";
import { Label } from "shadcn-nsh/label";
// import { Progress, ProgressValue } from "shadcn-nsh/progress"; // 恢复下方注释掉的 Progress 时一并取消注释
import { Separator } from "shadcn-nsh/separator";
import { colors, controlHeight } from "shadcn-nsh/theme";

import type { ArchiveStore } from "../../model";
import {
    elapsedSeconds,
    fileRunning,
    archives,
    archiveName,
    runningLabel,
    stateOf,
    unzipTicks,
} from "../../store";
import { countTotal, currentUnzipFile, normalizeTickPath } from "../../utils";

import { Password } from "../Password";
import { TargetDir } from "../TargetDir";



/** 进度条兼分割线，百分比浮层跟着鼠标横向移动。 */
function ProgressDivider() {
    const hovered = signal(false);
    const pointerX = signal(0);
    const percent = computed(() => {
        const total = totalFiles();
        const done = doneFiles();
        return total === 0 ? 0 : Math.round((done / total) * 100);
    });
    return (
        <View
            testID="unzip-progress"
            style={{ position: "relative", paddingVertical: 4 }}
            onMouseEnter={() => hovered.set(true)}
            onMouseLeave={() => hovered.set(false)}
            onMouseMove={(e) => pointerX.set(e.position.x)}
        >
            {/* shadcn-nsh Progress 依赖 w-full + translate 平移和 transition-transform 补间，
                快速连续落盘时填充条追不上新值，暂改为宽度绑定；修好后可取消下面注释恢复。 */}
            {/* <Progress value={percent()} accessibilityLabel={`解压进度 ${percent()}%`} ><ProgressValue /></Progress> */}
            <View
                accessibilityLabel={`解压进度 ${percent()}%`}
                style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: "hidden" }}
            >
                <View
                    style={{ height: 6, backgroundColor: colors.foreground, width: `${percent()}%` }}
                />
            </View>
            {hovered() && (
                <View
                    testID="unzip-progress-tip"
                    style={{
                        pointerEvents: "none",
                        position: "absolute",
                        bottom: "100%",
                        left: Math.max(0, pointerX() - 20),
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 4,
                        backgroundColor: colors.popover,
                        borderWidth: 1,
                        borderColor: colors.border,
                    }}
                >
                    <Text style={{ fontSize: 12, color: colors.foreground }}>{`${percent()}%`}</Text>
                </View>
            )}
        </View>
    );
}

const totalFiles = computed(() => {
    let total = 0;
    for (const archive of archives()) {
        total += countTotal(archive.contents, archive.hasRootDir).file;
    }
    return total;
});
const doneFiles = computed(
    () =>
        new Set(
            unzipTicks()
                .filter((tick) => !tick.isDir)
                .map((tick) => `${tick.archivePath}|${normalizeTickPath(tick.path)}`),
        ).size,
);
function Overview() {
    const cardStyle = {
        flex: 1,
        minWidth: 72,
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.card,
    };
    const labelStyle = { fontSize: 12, color: colors.mutedForeground };
    const valueStyle = { fontSize: 18, fontWeight: 600, color: colors.foreground };
    return (
        <View testID="unzip-overview" style={{ gap: 8 }}>
            <View testID="overview-cards" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <View testID="overview-压缩包" style={cardStyle}>
                    <Text style={labelStyle}>{"压缩包"}</Text>
                    <Text style={valueStyle}>{`${archives().length}`}</Text>
                </View>
                <View testID="overview-文件" style={cardStyle}>
                    <Text style={labelStyle}>{"文件"}</Text>
                    <Text style={valueStyle}>{`${totalFiles()}`}</Text>
                </View>
                <View testID="overview-已解压" style={cardStyle}>
                    <Text style={labelStyle}>{"已解压"}</Text>
                    <Text style={valueStyle}>{`${doneFiles()}`}</Text>
                </View>
            </View>
        </View>
    );
}

function CurrentUnzip() {
    // 优先正在解压的包；没有则显示最近一次有结果的包，这样失败/取消/完成的信息仍可见。
    const active = () =>
        archives().find((archive) => fileRunning(stateOf(archive.id))) ??
        [...archives()].reverse().find((archive) => stateOf(archive.id).unzipStatus !== null);
    // 当前文件从 tick 派生，不在 archiveStates 里存副本。
    const currentFile = () => {
        const archive = active();
        return archive ? currentUnzipFile(unzipTicks(), archive) : "";
    };
    // 错误非空时优先显示错误，否则显示当前文件；两者都空时详情行留空（opacity 0）。
    const detail = () => {
        const archive = active();
        if (!archive) return "";
        const name = currentFile();
        return stateOf(archive.id).unzipError || (name ? `当前文件：${name}` : "");
    };

    return (
        <View testID="unzip-current" style={{ gap: 8 }}>
            <Label class="font-semibold">{"当前解压"}</Label>
            <View testID="unzip-current-body" style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 }}>
                    <Text
                        testID="current-archive-name"
                        style={{ flex: 1, minWidth: 0, fontSize: 13, color: colors.foreground }}
                    >
                        {active() ? archiveName(active() as ArchiveStore) : "空闲"}
                    </Text>
                    <View testID="current-status" style={{ opacity: active() ? 1 : 0, height: 18, justifyContent: "center" }}>
                        <Badge tone="info">{active() ? runningLabel(stateOf(active()!.id), currentFile()) : ""}</Badge>
                    </View>
                    <Text
                        testID="current-elapsed"
                        style={{
                            fontSize: 12,
                            color: colors.mutedForeground,
                            opacity: active() ? 1 : 0,
                            minWidth: 36,
                            textAlign: "right",
                        }}
                    >
                        {active() ? `${elapsedSeconds(stateOf(active()!.id))}s` : ""}
                    </Text>
                </View>
                {/* 详情行始终渲染、占据容器高度；无内容时 opacity 0 隐藏，不卸载。 */}
                <Text
                    testID="current-detail"
                    style={{
                        fontSize: 12,
                        height: 16,
                        opacity: detail() ? 1 : 0,
                        color: active() && stateOf(active()!.id).unzipError ? colors.destructive : colors.mutedForeground,
                    }}
                >
                    {detail()}
                </Text>
            </View>
        </View>
    );
}

export function UnzipSetting() {
    // 宽屏两栏时，右栏列表框在标题行（按钮高度 controlHeight.md）下方；中栏标题行取同样高度，
    // 让概览卡片行顶部与列表框顶部齐平。窄屏三行堆叠时标题行用自然高度。
    // 断点用容器查询（@5xl = 主区容器宽 ≥ 1024），不再读 windowSize。
    return (
        <View
            testID="unzip-setting"
            style={{
                flex: 1,
                flexDirection: "column",
                alignItems: "stretch",
                justifyContent: "flex-start",
                maxWidth: "100%",
                minWidth: 0,
                gap: 8,
                padding: 8,
            }}
        >
            <View
                testID="unzip-overview-header"
                class={`@5xl:h-[${controlHeight.md}px]`}
                style={{ justifyContent: "center" }}
            >
                <Label class="font-semibold">{"解压概览"}</Label>
            </View>
            <Overview />
            <ProgressDivider />
            <CurrentUnzip />
            <Separator />
            <View testID="unzip-fields" class="flex-row gap-2 @5xl:flex-col">
                <View style={{ flex: 1, minWidth: 0 }}>
                    <TargetDir />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Password />
                </View>
            </View>
        </View>
    );
}
