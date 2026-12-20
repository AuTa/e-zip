/**
 * 明暗选择器：下拉菜单选择 Light / Dark / System 并设置 colorScheme（明暗），与 Theme（设计主题）正交。
 * 选中值写入 appConfig.colorScheme 并写回 config.toml；setColorScheme 由 Config.applyColorScheme 统一处理，
 * 启动时也由 initConfig 应用已保存的明暗。
 *
 * trigger 不放 children、title 由 SelectItem 子组件注册，placeholder 走 Select root：
 * 这样避开 SelectValue / 字符串 children 在 effect 里写 prompt signal 的警告。
 */
import { View } from "nsh";
import { Select, SelectContent, SelectItem, SelectTrigger } from "shadcn-nsh/select";

import { appConfig, type ColorScheme } from "../Config";

export function ColorSchemeSelector() {
    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Select
                value={appConfig.colorScheme()}
                placeholder="Color scheme"
                onValueChange={(value) => {
                    if (!value) return;
                    appConfig.setColorScheme(value as ColorScheme);
                }}
            >
                <SelectTrigger testID="color-scheme-trigger" size="sm" variant="filled" />
                <SelectContent>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                </SelectContent>
            </Select>
        </View>
    );
}
