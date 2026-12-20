/**
 * 回归测试夹具：按 App 中的固定宽度容器挂载 UnzipSetting，并预置路径与密码。
 * 不进入完整 App，避免依赖真实 config.toml 和 7-Zip 检测。
 */
import { mount, View } from "nsh";

import { config } from "../Config";
import { UnzipSetting } from "./index";

config.set({
    target: { dir: "/tmp/unzip-setting", canInput: false },
    autoDelete: false,
    passwords: ["历史密码"],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});

mount(() => (
    <View style={{ width: 360, height: 400, padding: 8 }}>
        <UnzipSetting />
    </View>
));
