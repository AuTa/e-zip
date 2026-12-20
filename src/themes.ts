/**
 * 五个内置 Theme（设计主题），对应 https://shadcn-nsh.aning.dev/docs/themes/ 的 palettes 模式。
 * Theme 与 colorScheme（light/dark/system）是两个正交维度：这里只选设计主题，明暗由 setColorScheme 控制。
 */
import { selectTheme } from "shadcn-nsh/theme";
import { apple, material, nshGallery, shadcn, winui } from "shadcn-nsh/themes";
import nativeTheme from "shadcn-nsh/themes/native";

export type ThemeId = "system" | "nsh-gallery" | "shadcn" | "apple" | "material" | "winui";

/** 文档中的五个主题，顺序与官网一致。system 不是主题，表示跟随平台。 */
export const themes = [
    { id: "nsh-gallery", label: "NSH Gallery", value: nshGallery },
    { id: "shadcn", label: "shadcn/ui", value: shadcn },
    { id: "apple", label: "Apple", value: apple },
    { id: "material", label: "Material", value: material },
    { id: "winui", label: "WinUI 3", value: winui },
] as const;

export function normalizeTheme(id: string | undefined | null): ThemeId {
    if (typeof id !== "string") return "system";
    if (id === "system" || (themes as readonly { id: string }[]).some((item) => item.id === id)) {
        return id as ThemeId;
    }
    return "system";
}

/** UI 显示的当前主题：跟随平台时用平台解析出的主题 id。 */
export function effectiveTheme(id: string | undefined | null): ThemeId {
    const normalized = normalizeTheme(id);
    return normalized === "system" ? (nativeTheme().id as ThemeId) : normalized;
}

/** 按 id 应用主题；system 跟随平台。 */
export function applyTheme(id: string | undefined | null) {
    const normalized = normalizeTheme(id);
    if (normalized === "system") {
        selectTheme(nativeTheme());
        return;
    }
    const theme = themes.find((item) => item.id === normalized);
    if (theme) selectTheme(theme.value);
}
