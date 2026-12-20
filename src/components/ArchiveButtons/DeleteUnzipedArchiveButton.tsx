/**
 * 下拉切换 Auto / Manual：trigger 是真正的 Button（与其他按钮同款），
 * 列表由 nsh/base Select 驱动，打开时焦点停在当前选中项（不固定在第一个）。
 * Auto 模式在新解压完成后自动删除；Manual 模式下额外显示一个并排的删除按钮。
 */
import { effect, View } from "nsh";
import { Select } from "nsh/base";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";
import { colors, rounded, stroke } from "shadcn-nsh/theme";

import { appConfig } from "../Config";

type DeleteMode = "Auto" | "Manual";

const items = [
    { value: "Auto", title: "Auto删除" },
    { value: "Manual", title: "Manual删除" },
];

export function DeleteUnzipedArchiveButton(props: {
    paths: (string | string[])[];
    recentlyUnzipedPath: string | string[];
    onRemove: (path: string) => void;
}) {
    const mode = (): DeleteMode => (appConfig.autoDelete() ? "Auto" : "Manual");
    const deletePaths = (paths: (string | string[])[]) =>
        void EZip.deleteArchives(paths.flat(), (event) => {
            if (!event.error) props.onRemove(event.path);
        });
    const hasRecent = () => {
        const path = props.recentlyUnzipedPath;
        return Array.isArray(path) ? path.length > 0 : path !== "";
    };

    effect(() => {
        if (appConfig.autoDelete() && hasRecent()) deletePaths([props.recentlyUnzipedPath]);
    });

    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Select
                items={items}
                value={mode()}
                onChange={({ value }) => {
                    if (!value) return;
                    appConfig.setAutoDelete(value === "Auto");
                }}
                trigger={
                    <Button testID="delete-unziped-archives" variant="default">
                        {`${mode()}删除`}
                    </Button>
                }
                popupStyle={{
                    minWidth: 100,
                    backgroundColor: colors.popover,
                    borderWidth: stroke.hairline,
                    borderColor: colors.border,
                    padding: 2,
                    ...rounded(8),
                }}
                itemStyle={{ color: colors.popoverForeground, paddingHorizontal: 6, paddingVertical: 4 }}
                cover={false}
                placement="bottom"
            />
            <If when={mode() === "Manual"}>
                <Button
                    testID="delete-archives-now"
                    onPress={() => deletePaths(props.paths)}
                >
                    {"删除"}
                </Button>
            </If>
        </View>
    );
}
