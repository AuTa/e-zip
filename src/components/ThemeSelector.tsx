/**
 * 原：下拉菜单选择 Light / Dark / System 并调用 setColorScheme。
 * 现：循环按钮；按钮文字固定为「切换」，主题名放外部 Text，避免 shadcn Button 的 growOn effect 写信号。
 */
import { setColorScheme, signal, Text, View } from "nsh";
import { Button } from "shadcn-nsh/button";

type Theme = "light" | "dark" | "system";

const THEMES: { value: Theme; title: string }[] = [
    { value: "light", title: "Light" },
    { value: "dark", title: "Dark" },
    { value: "system", title: "System" },
];

const selectedTheme = signal<Theme>("system");

export function ThemeSelector() {
    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 12 }}>
                {`Theme: ${THEMES.find((item) => item.value === selectedTheme())?.title ?? "System"}`}
            </Text>
            <Button
                size="sm"
                variant="ghost"
                onPress={() => {
                    const index = THEMES.findIndex((item) => item.value === selectedTheme());
                    const next = THEMES[(index + 1) % THEMES.length].value;
                    selectedTheme.set(next);
                    setColorScheme(next);
                }}
            >
                {"切换"}
            </Button>
        </View>
    );
}
