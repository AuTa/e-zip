/**
 * 对应原 App.tsx：边栏顶天，标题栏只覆盖主区；标题文字在边栏头部，折叠按钮在标题栏左侧。
 * 主区内容区在 lg 断点从三行改三列。
 */
import { View } from "nsh";
import { TitleBar } from "nsh/base";

import { colors } from "shadcn-nsh/theme";
import { currentView } from "../store";
import { ArchiveContents } from "./ArchiveContents";
import { AppSidebar, SidebarTrigger } from "./AppSidebar";
import { ColorSchemeSelector } from "./ColorSchemeSelector";
import { bootstrapConfig } from "./Config";
import { HistoryView } from "./HistoryView";
import { ThemeSelector } from "./ThemeSelector";
import { UnzipSetting } from "./UnzipSetting";

export function App() {
    bootstrapConfig();

    return (
        <View testID="app-root" class="@container" style={{ flex: 1, flexDirection: "row" }}>
            <AppSidebar />
            <View
                testID="app-main"
                style={{
                    flex: 1,
                    minWidth: 0,
                    flexDirection: "column",
                    backgroundColor: colors.background,
                }}
            >
                {/* TitleBar 自动避开左侧 macOS 与右侧 Windows/Linux 的系统控件 */}
                <TitleBar
                    style={{
                        height: 40,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.line,
                        backgroundColor: colors.card,
                    }}
                >
                    <View style={{ paddingLeft: 12 }}>
                        <SidebarTrigger />
                    </View>
                    <View style={{ flex: 1 }} />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 12 }}>
                        <ThemeSelector />
                        <ColorSchemeSelector />
                    </View>
                </TitleBar>
                <If when={currentView() === "unzip"}>
                    <View
                        testID="app-content"
                        class="grid grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)] @5xl:grid-cols-[2fr_auto_3fr] @5xl:grid-rows-[minmax(0,1fr)]"
                        style={{ flex: 1, minHeight: 0 }}
                    >
                        <View testID="app-settings" class="min-w-0 min-h-0">
                            <UnzipSetting />
                        </View>
                        <View
                            testID="app-separator"
                            class="bg-border shrink-0 self-stretch w-full h-px @5xl:w-px @5xl:h-auto"
                        />
                        <View testID="app-archive" class="min-w-0 min-h-0 flex">
                            <ArchiveContents />
                        </View>
                    </View>
                </If>
                <If when={currentView() === "history"}>
                    <HistoryView />
                </If>
            </View>
        </View>
    );
}
