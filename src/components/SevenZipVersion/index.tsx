/**
 * 原：createResource 检测 7-Zip 版本，失败时显示 Download 按钮，下载后重新读取。
 * 现：nsh resource 管理 loading / error / value；Rust 返回本地版本与 GitHub 最新版，
 * 下载后重新检测。GitHub 不可达时显示红字且不提供下载。
 * 布局：7Z 图标 + 版本 + 更新按钮同一行，最新版本号并入按钮文字。
 */
import { resource, Text, View } from "nsh";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";
import { colors, controlHeight } from "shadcn-nsh/theme";

export function SevenZipVersion() {
    const version = resource(() => EZip.check7zVersion());
    const download = async () => {
        await EZip.download7z();
        version.refetch();
    };
    const latestError = () => version() && version()!.latestError;
    const notInstalled = () => version() && version()!.installed === "";
    const hasUpdate = () =>
        version() && version()!.installed !== "" && version()!.updateAvailable && !latestError();
    const needsDownload = () => (version.error() || notInstalled()) && !latestError();

    return (
        <View style={{ flex: 1, gap: 4 }}>
            <If when={latestError()}>
                <Text testID="sevenzip-latest-error" style={{ color: colors.destructive }}>
                    {version()!.latestError}
                </Text>
            </If>

            <If when={needsDownload()}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <If when={version() && version()!.latest}>
                        <Text testID="sevenzip-latest">
                            {`Latest: ${version()!.latest}`}
                        </Text>
                    </If>
                    <Button
                        testID="sevenzip-download"
                        size="sm"
                        variant="default"
                        onPress={() => void download()}
                    >
                        {"Download"}
                    </Button>
                </View>
            </If>

            <View
                style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    height: controlHeight.sm,
                }}
            >
                <View
                    style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        backgroundColor: colors.primary,
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Text style={{ color: colors.card, fontSize: 9 }}>{"7Z"}</Text>
                </View>
                <If when={version() && version()!.installed !== ""}>
                    <Text testID="sevenzip-version">{`7-Zip ${version()!.installed}`}</Text>
                </If>
                <If when={hasUpdate()}>
                    <Button
                        testID="sevenzip-update"
                        size="sm"
                        variant="default"
                        onPress={() => void download()}
                    >
                        {`Update ${version()!.latest}`}
                    </Button>
                </If>
                <If when={version.error() || notInstalled()}>
                    <Text testID="sevenzip-error">{"7z not found."}</Text>
                </If>
                <If when={version.loading()}>
                    <Text testID="sevenzip-loading">{"Loading..."}</Text>
                </If>
            </View>
        </View>
    );
}
