/**
 * 原：Config.tsx 用 Solid Context（useAppConfig）包装 config store，
 *     通过 commands.getConfig / updateConfig 读写 config.toml。
 * 现：模块级 signal + EZip.initConfig/updateConfig；appConfig 保留原字段和方法形状。
 */
import { signal } from "nsh";
import { EZip, type AppConfigDto } from "e-zip-native";

const defaultConfig: AppConfigDto = {
    target: { dir: "", canInput: false },
    autoDelete: false,
    passwords: [],
};

export const config = signal<AppConfigDto>(defaultConfig);

export function initConfig() {
    void EZip.initConfig().then((loaded: AppConfigDto) => config.set(loaded));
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
    autoDelete: () => config().autoDelete,
    setAutoDelete: (autoDelete: boolean) => saveConfig({ ...config(), autoDelete }),
};
