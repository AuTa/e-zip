/**
 * 原：直接调用 commands.unzipArchives 并监听 events.unzipEvent。
 * 现：EZip.unzipArchives 接受回调；目标目录/密码从 Config、Password 的 signal 读取。
 */
import type { ArchiveDto, UnzipEventDto } from "e-zip-native";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";

import { appConfig } from "./Config";
import { passwordInput } from "./Password";

export function UnzipButton(props: {
    archives: ArchiveDto[];
    onUnzipedArchive: (event: UnzipEventDto) => void;
}) {
    return (
        <Button
            size="sm"
            onPress={() =>
                void EZip.unzipArchives(
                    props.archives,
                    appConfig.target().dir,
                    passwordInput() || null,
                    props.onUnzipedArchive,
                )
            }
        >
            {"Unzip"}
        </Button>
    );
}
