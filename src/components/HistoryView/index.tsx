/**
 * 最近解压历史视图：接管整个主区内容区，不受解压视图的 2fr:auto:3fr 约束。
 * 一条历史对应一次解压的顶层落地条目；显示落地与源包的完整路径，
 * 仅当源包已不存在时标注"源文件已删除"。
 * 点击条目调用 native openPath 用系统文件管理器打开；路径不存在时显示错误，不崩溃。
 */
import { Scroll, signal, Text, View } from "nsh";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";
import { colors } from "shadcn-nsh/theme";

import { currentView, unzipHistory } from "../../store";
import { formatHistoryTime } from "../../utils";

export function HistoryView() {
    const openError = signal("");

    const open = (destination: string) => {
        openError.set("");
        void EZip.openPath(destination).catch(() => {
            openError.set("打开失败：路径不存在或已被删除");
        });
    };

    return (
        <View testID="history-view" style={{ flex: 1, minHeight: 0, gap: 8, padding: 8 }}>
            <View testID="history-header" style={{ flexDirection: "row", alignItems: "center", height: 40 }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.foreground }}>{"最近解压"}</Text>
            </View>
            <If when={openError()}>
                <View testID="history-open-error" style={{ paddingHorizontal: 4 }}>
                    <Text style={{ fontSize: 12, color: colors.destructive }}>{openError()}</Text>
                </View>
            </If>
            <View
                testID="history-list"
                style={{
                    flex: 1,
                    backgroundColor: colors.card,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: colors.line,
                    padding: 8,
                }}
            >
                <Scroll testID="history-list-scroll" style={{ flex: 1 }} horizontal={false}>
                    <If when={unzipHistory().length === 0}>
                        <View testID="history-empty" style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 }}>
                            <Text style={{ fontSize: 12, color: colors.mutedForeground }}>{"暂无解压历史"}</Text>
                        </View>
                    </If>
                    <Each of={unzipHistory()} key={(item) => item.destination}>
                        {(item) => (
                            <Button
                                testID={`history-item-${item().destination}`}
                                variant="ghost"
                                style={{ width: "100%", minHeight: 56, paddingHorizontal: 8, justifyContent: "flex-start" }}
                                onPress={() => open(item().destination)}
                            >
                                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                                    <Text
                                        testID={`history-item-name-${item().destination}`}
                                        style={{ fontSize: 13, fontWeight: "600", color: colors.foreground }}
                                    >
                                        {item().destination}
                                    </Text>
                                    <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                                        {`来自 ${item().sourceArchive}${item().sourceExists ? "" : " · 源文件已删除"}`}
                                    </Text>
                                    <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                                        {formatHistoryTime(item().atMs)}
                                    </Text>
                                </View>
                            </Button>
                        )}
                    </Each>
                </Scroll>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
                <Button testID="history-back" variant="ghost" size="sm" onPress={() => currentView.set("unzip")}>
                    {"返回解压"}
                </Button>
            </View>
        </View>
    );
}
