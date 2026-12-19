/**
 * 原：调用 commands.check7zVersion / download7z，用 Show/Match 切换 Loading / 错误 / 版本。
 * 现：调用 EZip.check7zVersion / download7z，用响应式 If；NSH 无 onMount，故在组件构建时触发检测。
 */
import { signal, Text, View } from "nsh";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";

const version = signal<string | null>(null);
const failed = signal(false);
const loading = signal(true);

async function loadVersion() {
    try {
        const value = await EZip.check7zVersion();
        version.set(value);
        failed.set(false);
    } catch {
        version.set(null);
        failed.set(true);
    } finally {
        loading.set(false);
    }
}

async function download() {
    loading.set(true);
    try {
        await EZip.download7z();
        await loadVersion();
    } catch {
        loading.set(false);
        failed.set(true);
    }
}

export function SevenZipVersion() {
    void loadVersion();
    return (
        <>
            <If when={loading()}>
                <Text>{"Loading..."}</Text>
            </If>
            <If when={!loading() && failed()}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text>{"7z not found."}</Text>
                    <Button size="sm" variant="ghost" onPress={() => void download()}>
                        {"Download"}
                    </Button>
                </View>
            </If>
            <If when={!loading() && !failed()}>
                <Text>{version()?.split(": C")[0] ?? ""}</Text>
            </If>
        </>
    );
}
