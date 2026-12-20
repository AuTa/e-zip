/**
 * 五个内置设计主题选择器，对应 shadcn-nsh 官网 themes 页的 palettes 模式。
 * 选中后由 Config 调用 selectTheme 应用主题并写回 config.toml；与 colorScheme（明暗）独立。
 */
import { View } from "nsh";
import { Select, SelectContent, SelectItem, SelectTrigger } from "shadcn-nsh/select";

import { appConfig } from "../Config";
import { themes, type ThemeId } from "../../themes";

export function ThemeSelector() {
    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Select
                value={appConfig.theme()}
                placeholder="Theme"
                onValueChange={(value) => {
                    if (!value) return;
                    appConfig.setTheme(value as ThemeId);
                }}
            >
                <SelectTrigger testID="theme-trigger" size="sm" variant="filled" />
                <SelectContent>
                    {themes.map((theme) => (
                        <SelectItem value={theme.id}>
                            {theme.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </View>
    );
}
