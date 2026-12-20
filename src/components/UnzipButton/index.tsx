/**
 * 原：普通主按钮，点击后注册一次事件监听，再调用 unzipArchives，结束后取消监听。
 * 现：EZip.unzipArchives 直接接收回调，取消监听由原生层完成；目标目录和密码仍从 Config/Password 读取。
 */
import type { ArchiveDto, UnzipEventDto } from "e-zip-native";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";

import { appConfig } from "../Config";
import { passwordInput } from "../Password";

export function UnzipButton(props: {
    archives: ArchiveDto[];
    onUnzipedArchive: (event: UnzipEventDto) => void;
}) {
    const unzip = () =>
        void EZip.unzipArchives(
            props.archives,
            appConfig.target().dir,
            passwordInput() || null,
            props.onUnzipedArchive,
        );

    return (
        <Button testID="unzip-archives" onPress={unzip}>
            {"Unzip"}
        </Button>
    );
}
