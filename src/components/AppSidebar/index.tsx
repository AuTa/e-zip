/**
 * 原：SidebarProvider + SidebarTrigger 控制可折叠 Sidebar，Header/Content/Footer 三段布局，小屏自动折叠。
 * 现：用 sidebarOpen signal 保存折叠状态，windowSize 替代 createMediaQuery；边栏顶天、半透明，
 *     顶部留出标题栏高度避开 macOS 红黄绿按钮，标题在头部，折叠按钮在右侧标题栏。
 */
import { signal, Text, View, windowSize } from "nsh";
import { Button } from "shadcn-nsh/button";
import { TITLE_BAR_HEIGHT } from "shadcn-nsh/title-bar";

import { colors, resolveColor } from "shadcn-nsh/theme";
import { SevenZipVersion } from "../SevenZipVersion";

export const sidebarOpen = signal(true);

// nsh 的 backgroundColor 只认 rgba/#rrggbbaa/oklch，alpha() 产出的 color-mix 不生效。
// 把主题 token 解析成实际颜色后追加 alpha，才能跟着主题切换又保持半透明。
export function translucent(color: string, a: number): string {
    const resolved = resolveColor(color) ?? color;
    const alphaHex = Math.round(a * 255).toString(16).padStart(2, "0");
    // 主题 token 解析后是 #rrggbbaa（如 #ffffffff），改写末两位 alpha。
    if (/^#[0-9a-f]{8}$/i.test(resolved)) {
        return `${resolved.slice(0, 7)}${alphaHex}`;
    }
    if (/^#[0-9a-f]{6}$/i.test(resolved)) {
        return `${resolved}${alphaHex}`;
    }
    if (resolved.startsWith("oklch(") && !resolved.includes("/")) {
        return resolved.replace(/\)$/, ` / ${a})`);
    }
    if (resolved.startsWith("rgb(")) {
        return resolved.replace("rgb(", "rgba(").replace(/\)$/, `, ${a})`);
    }
    return resolved;
}

const compact = () => windowSize().width < 768;
const collapsed = () => compact() || !sidebarOpen();

export function SidebarTrigger() {
    return (
        <Button
            testID="sidebar-trigger"
            size="sm"
            variant="ghost"
            onPress={() => sidebarOpen.set(!sidebarOpen())}
        >
            {"☰"}
        </Button>
    );
}

export function AppSidebar() {
    return (
        <View
            testID="app-sidebar"
            macos={{
                backdrop: {
                    material: "sidebar",
                    blending: "behindWindow",
                    state: "followsWindowActiveState",
                },
            }}
            windows={{ backdrop: { material: "blur" } }}
            style={{
                // 折叠宽 72 容得下 macOS 三个交通灯，避免右边界线切过系统控件。
                width: collapsed() ? 72 : 256,
                backgroundColor: translucent(colors.card, 0),
                borderRightWidth: 1,
                borderRightColor: colors.line,
                // 边栏顶天，顶部空出系统标题栏区域，避免和 macOS 红黄绿按钮重叠。
                paddingTop: TITLE_BAR_HEIGHT,
                paddingHorizontal: collapsed() ? 16 : 12,
                paddingBottom: collapsed() ? 8 : 12,
                gap: 12,
                // 折叠后只有图标，在边栏宽度方向居中；展开态文字靠左。
                alignItems: collapsed() ? "center" : "stretch",
            }}
        >
            <View
                testID="sidebar-header"
                style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40 }}
            >
                <View
                    testID="sidebar-logo"
                    style={{
                        width: 24,
                        height: 24,
                        borderRadius: 6,
                        backgroundColor: colors.primary,
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Text style={{ color: colors.card, fontSize: 10 }}>{"7Z"}</Text>
                </View>
                <If when={!collapsed()}>
                    <Text style={{ fontWeight: "600", color: colors.foreground }}>{"e-zip"}</Text>
                </If>
            </View>

            <View testID="sidebar-content" style={{ flex: 1, gap: 8 }}>
                <View
                    testID="sidebar-settings"
                    style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 }}
                >
                    <View
                        style={{
                            width: 16,
                            height: 16,
                            borderRadius: 4,
                            backgroundColor: colors.primary,
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <Text style={{ color: colors.card, fontSize: 9 }}>{"7Z"}</Text>
                    </View>
                    <If when={!collapsed()}>
                        <Text style={{ color: colors.foreground }}>{"设置"}</Text>
                    </If>
                </View>
            </View>

            <View testID="sidebar-footer" style={{ gap: 4 }}>
                <If when={!collapsed()}>
                    <SevenZipVersion />
                </If>
                <If when={collapsed()}>
                    <View
                        style={{
                            width: 16,
                            height: 16,
                            borderRadius: 4,
                            backgroundColor: colors.primary,
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <Text style={{ color: colors.card, fontSize: 9 }}>{"7Z"}</Text>
                    </View>
                </If>
            </View>
        </View>
    );
}
