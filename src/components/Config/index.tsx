/**
 * 原：Config.tsx 用 Solid Context（useAppConfig）包装 config store，
 *     通过 commands.getConfig / updateConfig 读写 config.toml。
 * 现：模块级 signal + EZip.initConfig/updateConfig；colorScheme 与 theme 两个维度都纳入 config.toml，
 *     initConfig 把已保存的配置应用到当前会话，并监听窗口尺寸变化写回。
 */
import { setColorScheme, signal } from "nsh";
import { isAvailable, type WindowRef } from "nsh/desktop";
import { EZip, type AppConfigDto } from "e-zip-native";
import { applyTheme, effectiveTheme, normalizeTheme, type ThemeId } from "../../themes";

export type ColorScheme = "light" | "dark" | "system";

const defaultConfig: AppConfigDto = {
    target: { dir: "", canInput: false },
    autoDelete: false,
    passwords: [],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
};

export const config = signal<AppConfigDto>(defaultConfig);

export function applyColorScheme(value: string) {
    const next = normalizeColorScheme(value);
    setColorScheme(next);
    config.set({ ...config(), colorScheme: next });
}

export function normalizeColorScheme(value: string): ColorScheme {
    return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export function initConfig(win?: WindowRef) {
    if (isAvailable && win) {
        win.on("boundsChange", ({ bounds }) => {
            const width = Math.round(bounds.size.width);
            const height = Math.round(bounds.size.height);
            const current = config().window;
            if (width !== current.width || height !== current.height) appConfig.setWindow(width, height);
        });
    }
    void EZip.initConfig().then((loaded: AppConfigDto) => {
        const next = normalizeConfig(loaded);
        config.set(next);
        setColorScheme(next.colorScheme as ColorScheme);
        applyTheme(next.theme);
        if (isAvailable && win && next.window.width > 0 && next.window.height > 0) {
            win.setBounds({
                size: { width: next.window.width, height: next.window.height },
            });
        }
    });
}

export function saveConfig(next: AppConfigDto) {
    config.set(next);
    void EZip.updateConfig(next);
}

function normalizeConfig(loaded: AppConfigDto): AppConfigDto {
    return {
        ...loaded,
        colorScheme: normalizeColorScheme(loaded.colorScheme),
        theme: normalizeTheme(loaded.theme),
        window: {
            width: loaded.window?.width ?? 0,
            height: loaded.window?.height ?? 0,
        },
    };
}

export const appConfig = {
    target: () => config().target,
    setTarget: (dir: string, canInput: boolean) =>
        saveConfig({ ...config(), target: { dir, canInput } }),
    passwords: () => config().passwords,
    setPasswords: (passwords: string[]) => saveConfig({ ...config(), passwords }),
    autoDelete: () => config().autoDelete,
    setAutoDelete: (autoDelete: boolean) => saveConfig({ ...config(), autoDelete }),
    colorScheme: () => config().colorScheme as ColorScheme,
    setColorScheme: (value: ColorScheme) => {
        applyColorScheme(value);
        void EZip.updateConfig(config());
    },
    theme: (): ThemeId => effectiveTheme(config().theme),
    setTheme: (theme: ThemeId) => {
        applyTheme(theme);
        saveConfig({ ...config(), theme: normalizeTheme(theme) });
    },
    window: () => config().window,
    setWindow: (width: number, height: number) => {
        const current = config().window;
        if (width === current.width && height === current.height) return;
        saveConfig({ ...config(), window: { width, height } });
    },
};
