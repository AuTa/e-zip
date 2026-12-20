/**
 * 回归测试夹具：调用 initConfig，并把当前 colorScheme、theme 和窗口尺寸显示出来。
 * 原生 config 读写由测试的 modules stub 提供，不依赖真实 config.toml。
 */
import { mount, Text, View } from "nsh";
import { currentWindow, isAvailable } from "nsh/desktop";

import { appConfig, initConfig } from "./index";
import { ColorSchemeSelector } from "../ColorSchemeSelector";
import { ThemeSelector } from "../ThemeSelector";

function ConfigFixture() {
    initConfig(isAvailable ? currentWindow() : undefined);

    return (
        <View style={{ width: 400, height: 300, gap: 8, padding: 12 }}>
            <Text testID="config-color-scheme">{appConfig.colorScheme()}</Text>
            <Text testID="config-theme">{appConfig.theme()}</Text>
            <Text testID="config-window">
                {`${appConfig.window().width}x${appConfig.window().height}`}
            </Text>
            <ThemeSelector />
            <ColorSchemeSelector />
        </View>
    );
}

mount(() => <ConfigFixture />);
