/**
 * 回归测试夹具：预置解压路径和只读状态，暴露当前 config 的 dir / canInput 文本。
 * 不进入完整 App，避免依赖真实 config.toml 与系统目录选择框。
 */
import { mount, Text, View } from "nsh";

import { appConfig, config } from "../Config";
import { TargetDir } from "./index";

config.set({
    target: { dir: "/tmp/initial", canInput: false },
    autoDelete: false,
    passwords: [],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});

mount(() => (
    <View style={{ width: 600, height: 300, gap: 8, padding: 12 }}>
        <Text testID="target-dir-value">{appConfig.target().dir || "(empty)"}</Text>
        <Text testID="target-dir-can-input">{String(appConfig.target().canInput)}</Text>
        <TargetDir />
    </View>
));
