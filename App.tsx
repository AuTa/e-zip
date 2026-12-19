/**
 * 入口：只负责窗口、标题栏和主题初始化。
 * 原 Tauri 的 App.tsx 用多个 Provider 包裹；NSH 里这些状态改到各组件模块的 signal 中。
 */
import { mount, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { selectTheme } from "shadcn-nsh/theme";
import nativeTheme from "shadcn-nsh/themes/native";

import { colors } from "./src/model";
import { App } from "./src/components/App";

selectTheme(nativeTheme());

mount(() => (
    <Window
        id="main"
        title="e-zip"
        titleBar={{ style: "hidden" }}
        defaultSize={{ width: 1000, height: 700 }}
        minSize={{ width: 640, height: 480 }}
    >
        <View style={{ flex: 1, flexDirection: "column" }}>
            <TitleBar style={{ height: 40, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.panel }}>
                <View style={{ flex: 1, paddingHorizontal: 12, justifyContent: "center" }}>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: colors.ink }}>{"e-zip · 解压与分卷管理"}</Text>
                </View>
            </TitleBar>
            <App />
        </View>
    </Window>
));
