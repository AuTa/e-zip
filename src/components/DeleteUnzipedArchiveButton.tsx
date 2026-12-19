/**
 * 原：Auto/Manual 选择 + trash 删除命令，Auto 跟随 AppConfig.autoDelete。
 * 现：按钮切换 AutoDelete signal；文字放外部 Text，避免 shadcn Button 的 growOn effect 警告。
 */
import { Text, View } from "nsh";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";

import { appConfig } from "./Config";

export function DeleteUnzipedArchiveButton(props: {
    paths: (string | string[])[];
    recentlyUnzipedPath: string | string[];
    onRemove: (path: string) => void;
}) {
    const mode = () => (appConfig.autoDelete() ? "Auto" : "Manual");

    const deletePaths = (paths: (string | string[])[]) =>
        void EZip.deleteArchives(paths.flat(), (event) => {
            if (!event.error) props.onRemove(event.path);
        });

    return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 12 }}>{`${mode()}删除`}</Text>
            <Button
                size="sm"
                variant="destructive"
                onPress={() => deletePaths(props.paths)}
            >
                {"删除"}
            </Button>
            <Button
                size="sm"
                variant="ghost"
                onPress={() => appConfig.setAutoDelete(!appConfig.autoDelete())}
            >
                {"切换"}
            </Button>
        </View>
    );
}
