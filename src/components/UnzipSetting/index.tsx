/**
 * 中栏：解压工作流面板。保留 TargetDir / Password，并从右栏移入解压控制区，
 * 新增全局概览与当前解压详情。状态全部来自 src/store.ts，跟着解压实时变化。
 * 这是工作流面板不是可隐藏的设置，所以不折叠。
 */
import { signal, Text, View, windowSize } from "nsh";
import { Badge } from "shadcn-nsh/badge";
import { Label } from "shadcn-nsh/label";
import { Progress } from "shadcn-nsh/progress";
import { Separator } from "shadcn-nsh/separator";
import { colors, controlHeight } from "shadcn-nsh/theme";

import type { FileStore } from "../../model";
import {
    elapsedSeconds,
    fileRunning,
    files,
    fileName,
    runningLabel,
} from "../../store";
import { Password } from "../Password";
import { TargetDir } from "../TargetDir";

const progressPercent = () => {
    const total = files().reduce((sum, file) => sum + file.count.file[0], 0);
    const done = files().reduce((sum, file) => sum + file.count.file[1], 0);
    return total === 0 ? 0 : Math.round((done / total) * 100);
};

/** 进度条兼分割线，百分比浮层跟着鼠标横向移动。 */
function ProgressDivider() {
    const hovered = signal(false);
    const pointerX = signal(0);

    return (
        <View
            testID="unzip-progress"
            style={{ position: "relative", paddingVertical: 4 }}
            onMouseEnter={() => hovered.set(true)}
            onMouseLeave={() => hovered.set(false)}
            onMouseMove={(e) => pointerX.set(e.position.x)}
        >
            <Progress value={progressPercent()} accessibilityLabel={`解压进度 ${progressPercent()}%`} />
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
                    <Text style={{ fontSize: 12, color: colors.foreground }}>{`${progressPercent()}%`}</Text>
                </View>
            )}
        </View>
    );
}

function Overview() {
    const archives = () => files().length;
    const total = () => files().reduce((sum, file) => sum + file.count.file[0], 0);
    const done = () => files().reduce((sum, file) => sum + file.count.file[1], 0);

    const cells = () => [
        { label: "压缩包", value: `${archives()}` },
        { label: "文件", value: `${total()}` },
        { label: "已解压", value: `${done()}` },
    ];

    return (
        <View testID="unzip-overview" style={{ gap: 8 }}>
            <View testID="overview-cards" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Each of={cells()}>
                    {(cell) => (
                        <View
                            style={{
                                flex: 1,
                                minWidth: 72,
                                padding: 8,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: colors.line,
                                backgroundColor: colors.card,
                            }}
                        >
                            <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                                {cell().label}
                            </Text>
                            <Text
                                testID={`overview-${cell().label}`}
                                style={{ fontSize: 18, fontWeight: "600", color: colors.foreground }}
                            >
                                {cell().value}
                            </Text>
                        </View>
                    )}
                </Each>
            </View>
        </View>
    );
}

function CurrentUnzip() {
    // 优先正在解压的包；没有则显示最近一次有结果的包，这样失败/取消/完成的信息仍可见。
    const active = () =>
        files().find(fileRunning) ??
        [...files()].reverse().find((file) => file.unzipStatus !== null);
    // 错误非空时优先显示错误，否则显示当前文件；两者都空时详情行留空（opacity 0）。
    const detail = () => {
        const file = active();
        if (!file) return "";
        return file.unzipError || (file.unzippingFile ? `当前文件：${file.unzippingFile}` : "");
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
                        {active() ? fileName(active() as FileStore) : "空闲"}
                    </Text>
                    <View testID="current-status" style={{ opacity: active() ? 1 : 0, height: 18, justifyContent: "center" }}>
                        <Badge tone="info">{active() ? runningLabel(active() as FileStore) : ""}</Badge>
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
                        {active() ? `${elapsedSeconds(active() as FileStore)}s` : ""}
                    </Text>
                </View>
                {/* 详情行始终渲染、占据容器高度；无内容时 opacity 0 隐藏，不卸载。 */}
                <Text
                    testID="current-detail"
                    style={{
                        fontSize: 12,
                        height: 16,
                        opacity: detail() ? 1 : 0,
                        color: active()?.unzipError ? colors.destructive : colors.mutedForeground,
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
    const wide = () => windowSize().width >= 1024;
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
                style={{
                    height: wide() ? controlHeight.md : undefined,
                    justifyContent: "center",
                }}
            >
                <Label class="font-semibold">{"解压概览"}</Label>
            </View>
            <Overview />
            <ProgressDivider />
            <CurrentUnzip />
            <Separator />
            <View
                testID="unzip-fields"
                style={{
                    flexDirection: wide() ? "column" : "row",
                    gap: 8,
                }}
            >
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
