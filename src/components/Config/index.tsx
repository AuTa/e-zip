/**
 * 原：Config.tsx 用 Solid Context（useAppConfig）包装 config store，
 *     通过 commands.getConfig / updateConfig 读写 config.toml。
 * 现：模块级 signal + EZip.initConfig/updateConfig；config.toml 只存 target/passwords。
 * 界面设置（theme/colorScheme/autoDelete）统一走 Storage，入口顶层 await 恢复，切换即写回，不进 config.toml。
 * 窗口尺寸交给 nsh 的 restoreBounds 自动记忆，不在应用里读写或 setBounds。
 */
import { setColorScheme, signal, Storage } from "nsh";
import { EZip, type AppConfigDto } from "e-zip-native";
import { applyTheme, effectiveTheme, normalizeTheme, type ThemeId } from "../../themes";

export type ColorScheme = "light" | "dark" | "system";

/** 界面设置存进 Storage 的 key，一个 JSON 对象存所有界面开关。 */
const UI_SETTINGS_KEY = "e-zip-ui";

const defaultConfig: AppConfigDto = {
    target: { dir: "", canInput: false },
    passwords: [],
};

export const config = signal<AppConfigDto>(defaultConfig);

interface UiSettings {
    theme: ThemeId;
    colorScheme: ColorScheme;
    autoDelete: boolean;
}

/** 界面设置是运行时状态，来源只有 Storage，不进 config.toml。 */
const uiSettings = signal<UiSettings>({
    theme: "system",
    colorScheme: "system",
    autoDelete: false,
});

/** 组件会随 signal 重绘，初始化只能跑一次（Sip 的 booted 模式）。 */
let booted = false;

export function normalizeColorScheme(value: string | undefined | null): ColorScheme {
    return value === "light" || value === "dark" || value === "system" ? value : "system";
}

/**
 * 入口在 mount 前 await 调用：首帧就是 Storage 里保存的界面设置，不闪默认值。
 * 读不到或坏数据落回默认值；顶层 await 期间用户无法操作，不需要竞态守卫。
 */
export async function initSavedSettings() {
    let raw: string | null = null;
    try {
        raw = await Storage.getItem(UI_SETTINGS_KEY);
    } catch {
        // Storage 不可用时用默认值。
    }
    const next: UiSettings = {
        theme: "system",
        colorScheme: "system",
        autoDelete: false,
    };
    if (raw) {
        try {
            const parsed = JSON.parse(raw) as Partial<UiSettings>;
            next.theme = normalizeTheme(parsed.theme);
            next.colorScheme = normalizeColorScheme(parsed.colorScheme);
            next.autoDelete = parsed.autoDelete === true;
        } catch {
            // 坏数据用默认值。
        }
    }
    uiSettings.set(next);
    applyTheme(next.theme);
    setColorScheme(next.colorScheme);
}

/** 立即应用界面设置并存进 Storage。 */
function saveUiSettings(next: UiSettings) {
    uiSettings.set(next);
    applyTheme(next.theme);
    setColorScheme(next.colorScheme);
    void Storage.setItem(UI_SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
}

/** 一次性启动初始化：App 重绘时重复调用无效。 */
export function bootstrapConfig() {
    if (booted) return;
    booted = true;
    void EZip.initConfig().then((loaded: AppConfigDto) => {
        config.set(loaded);
    });
}

export function saveConfig(next: AppConfigDto) {
    config.set(next);
    void EZip.updateConfig(next);
}

export const appConfig = {
    target: () => config().target,
    setTarget: (dir: string, canInput: boolean) =>
        saveConfig({ ...config(), target: { dir, canInput } }),
    passwords: () => config().passwords,
    setPasswords: (passwords: string[]) => saveConfig({ ...config(), passwords }),
    autoDelete: () => uiSettings().autoDelete,
    setAutoDelete: (autoDelete: boolean) => saveUiSettings({ ...uiSettings(), autoDelete }),
    colorScheme: () => uiSettings().colorScheme,
    setColorScheme: (value: ColorScheme) => saveUiSettings({ ...uiSettings(), colorScheme: value }),
    theme: (): ThemeId => effectiveTheme(uiSettings().theme),
    setTheme: (theme: ThemeId) => saveUiSettings({ ...uiSettings(), theme: normalizeTheme(theme) }),
};
