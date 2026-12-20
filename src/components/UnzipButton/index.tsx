/**
 * 原：普通主按钮，点击后注册一次事件监听，再调用 unzipArchives，结束后取消监听。
 * 现：EZip.unzipArchives 直接接收回调，取消监听由原生层完成；目标目录和密码仍从 Config/Password 读取。
 * 解压期间主按钮原地变成 Cancel，调用 cancelUnzip 结束整批，空闲时恢复 Unzip。
 */
import type { ArchiveDto, UnzipEventDto } from "e-zip-native";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";

import { appConfig } from "../Config";
import { passwordInput } from "../Password";

export function UnzipButton(props: {
    archives: ArchiveDto[];
    running: boolean;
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
        <>
            <If when={props.running}>
                <Button testID="cancel-unzip" variant="destructive" onPress={() => EZip.cancelUnzip()}>
                    {"Cancel"}
                </Button>
            </If>
            <If when={!props.running}>
                <Button testID="unzip-archives" onPress={unzip}>
                    {"Unzip"}
                </Button>
            </If>
        </>
    );
}
