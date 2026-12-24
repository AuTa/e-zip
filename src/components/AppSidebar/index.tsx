/**
 * 原：SidebarProvider + SidebarTrigger 控制可折叠 Sidebar，Header/Content/Footer 三段布局，小屏自动折叠。
 * 现：sidebarOpen signal 控制手动折叠；窗口宽度 <768 的自动折叠交给 Tailwind 的 max-md 断点 class，
 *     不再读 windowSize。边栏顶天、半透明，顶部留出标题栏高度避开 macOS 红黄绿按钮。
 */
import { signal, Text, View } from "nsh";
import { Button } from "shadcn-nsh/button";
import { TITLE_BAR_HEIGHT } from "shadcn-nsh/title-bar";

import { colors, resolveColor } from "shadcn-nsh/theme";
import { currentView } from "../../store";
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
    const folded = () => !sidebarOpen();

    return (
        <View
            testID="app-sidebar"
            class={folded() ? "w-[72px] px-4 pb-2 items-center" : "w-64 max-md:w-[72px] max-md:px-4 max-md:pb-2 max-md:items-center max-md:px-4 px-3 pb-3 items-stretch"}
            macos={{
                backdrop: {
                    material: "sidebar",
                    blending: "behindWindow",
                    state: "followsWindowActiveState",
                },
            }}
            windows={{ backdrop: { material: "blur" } }}
            style={{
                backgroundColor: translucent(colors.card, 0),
                borderRightWidth: 1,
                borderRightColor: colors.line,
                // 边栏顶天，顶部空出系统标题栏区域，避免和 macOS 红黄绿按钮重叠。
                paddingTop: TITLE_BAR_HEIGHT,
                gap: 12,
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
                <Text
                    class={folded() ? "hidden" : "max-md:hidden"}
                    style={{ fontWeight: "600", color: colors.foreground }}
                >
                    {"e-zip"}
                </Text>
            </View>

            <View testID="sidebar-content" class="flex-1 gap-2">
                <View
                    testID="sidebar-view-unzip"
                    class={folded() ? "items-center" : "max-md:items-center"}
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        paddingHorizontal: 8,
                        paddingVertical: 8,
                        borderRadius: 6,
                        backgroundColor: currentView() === "unzip" ? colors.secondary : "transparent",
                    }}
                    onPress={() => currentView.set("unzip")}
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
                    <Text class={folded() ? "hidden" : "max-md:hidden"} style={{ color: colors.foreground }}>
                        {"解压"}
                    </Text>
                </View>
                <View
                    testID="sidebar-view-history"
                    class={folded() ? "items-center" : "max-md:items-center"}
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        paddingHorizontal: 8,
                        paddingVertical: 8,
                        borderRadius: 6,
                        backgroundColor: currentView() === "history" ? colors.secondary : "transparent",
                    }}
                    onPress={() => currentView.set("history")}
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
                        <Text style={{ color: colors.card, fontSize: 9 }}>{"H"}</Text>
                    </View>
                    <Text class={folded() ? "hidden" : "max-md:hidden"} style={{ color: colors.foreground }}>
                        {"历史"}
                    </Text>
                </View>
            </View>

            <View testID="sidebar-footer" class="gap-1">
                <View class={folded() ? "hidden" : "max-md:hidden"}>
                    <SevenZipVersion />
                </View>
                <View
                    class={folded() ? "" : "max-md:flex hidden"}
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
            </View>
        </View>
    );
}
