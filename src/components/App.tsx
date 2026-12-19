/**
 * 对应原 src/components/App.tsx：侧边栏 + 顶部工具栏 + 设置区 + 压缩包列表。
 * 原 Context Provider → 模块级 signal（见 Config.tsx / TargetDir.tsx / Password.tsx）。
 */
import { View } from "nsh";
import { Separator } from "shadcn-nsh/separator";

import { colors } from "../model";
import { ArchiveContents } from "./ArchiveContents";
import { AppSidebar } from "./AppSidebar";
import { initConfig } from "./Config";
import { ThemeSelector } from "./ThemeSelector";
import { UnzipSetting } from "./UnzipSetting";

export function App() {
    initConfig();
    return (
        <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.bg }}>
            <AppSidebar />
            <View style={{ flex: 1, flexDirection: "column" }}>
                <View style={{ flexDirection: "row", justifyContent: "flex-end", padding: 8, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.panel }}>
                    <ThemeSelector />
                </View>
                <View style={{ flex: 1, flexDirection: "row" }}>
                    <View style={{ width: 360, padding: 8 }}>
                        <UnzipSetting />
                    </View>
                    <Separator orientation="vertical" />
                    <ArchiveContents />
                </View>
            </View>
        </View>
    );
}
