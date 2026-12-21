/**
 * 回归测试夹具：顶层 await 恢复 Storage 界面设置，再调用 bootstrapConfig，
 * 把当前 autoDelete、colorScheme、theme 显示出来。原生 config 读写由测试 modules stub 提供。
 */
import { Button } from "shadcn-nsh/button";
import { mount, Text, View } from "nsh";

import { appConfig, bootstrapConfig, initSavedSettings } from "./index";
import { ColorSchemeSelector } from "../ColorSchemeSelector";
import { ThemeSelector } from "../ThemeSelector";

await initSavedSettings();

function ConfigFixture() {
    bootstrapConfig();

    return (
        <View style={{ width: 400, height: 300, gap: 8, padding: 12 }}>
            <Text testID="config-auto-delete">{String(appConfig.autoDelete())}</Text>
            <Text testID="config-color-scheme">{appConfig.colorScheme()}</Text>
            <Text testID="config-theme">{appConfig.theme()}</Text>
            <ThemeSelector />
            <ColorSchemeSelector />
            <Button testID="set-auto-delete" onPress={() => appConfig.setAutoDelete(true)}>
                {"SetAutoDelete"}
            </Button>
        </View>
    );
}

mount(() => <ConfigFixture />);
