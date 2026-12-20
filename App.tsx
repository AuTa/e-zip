/**
 * 入口：负责窗口与主题初始化，布局交给 App。
 * 原 Tauri 的 App.tsx 用多个 Provider 包裹；NSH 里这些状态改到各组件模块的 signal 中。
 */
import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { selectTheme } from "shadcn-nsh/theme";
import nativeTheme from "shadcn-nsh/themes/native";

import { App } from "./src/components/App";

selectTheme(nativeTheme());

mount(() => (
    <Window
        id="main"
        title="e-zip"
        titleBar={{ style: "hidden" }}
        transparent
        defaultSize={{ width: 1000, height: 700 }}
        minSize={{ width: 640, height: 480 }}
    >
        <App />
    </Window>
));
