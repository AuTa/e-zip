/**
 * 对应原 App.tsx：边栏顶天，标题栏只覆盖主区；标题文字在边栏头部，折叠按钮在标题栏左侧。
 * 主区内容区在 lg 断点从三行改三列。
 */
import { View, windowSize } from "nsh";
import { TitleBar } from "nsh/base";
import { currentWindow, isAvailable } from "nsh/desktop";
import { Separator } from "shadcn-nsh/separator";

import { colors } from "shadcn-nsh/theme";
import { ArchiveContents } from "./ArchiveContents";
import { AppSidebar, SidebarTrigger } from "./AppSidebar";
import { ColorSchemeSelector } from "./ColorSchemeSelector";
import { initConfig } from "./Config";
import { ThemeSelector } from "./ThemeSelector";
import { UnzipSetting } from "./UnzipSetting";

export function App() {
    initConfig(isAvailable ? currentWindow() : undefined);
    const wide = () => windowSize().width >= 1024;

    return (
        <View testID="app-root" style={{ flex: 1, flexDirection: "row" }}>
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
                <View
                    testID="app-content"
                    style={{
                        flex: 1,
                        minHeight: 0,
                        display: "grid",
                        gridTemplateColumns: wide() ? "2fr auto 3fr" : undefined,
                        gridTemplateRows: wide() ? "minmax(0, 1fr)" : "auto auto minmax(0, 1fr)",
                    }}
                >
                    <View testID="app-settings" style={{ minWidth: 0, minHeight: 0 }}>
                        <UnzipSetting />
                    </View>
                    <Separator
                        testID="app-separator"
                        orientation={wide() ? "vertical" : "horizontal"}
                    />
                    <View testID="app-archive" style={{ minWidth: 0, minHeight: 0, display: "flex" }}>
                        <ArchiveContents />
                    </View>
                </View>
            </View>
        </View>
    );
}
