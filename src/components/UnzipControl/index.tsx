/**
 * 横向排列 Unzip / RemoveAll / Delete 三个控制，顶部对齐、从左侧开始、8pt 间距。
 * archives 用访问器传入，保证新拖入的压缩包立即出现在按钮所用数据中。
 * 整体放在右栏"压缩内容"标题行，紧邻拖放区。
 */
import { View } from "nsh";
import type { UnzipEventDto } from "e-zip-native";

import type { ArchiveStore } from "../../model";
import { toArchiveDto } from "../../utils";
import { DeleteUnzipedArchiveButton, RemoveAllArchiveButton } from "../ArchiveButtons";
import { UnzipButton } from "../UnzipButton";

export function UnzipControl(props: {
    archives: () => ArchiveStore[];
    running: boolean;
    unzipedPaths: (string | string[])[];
    recentlyUnzipedPath: string | string[];
    onUnzipedArchive: (event: UnzipEventDto) => void;
    onRemove: (path: string) => void;
}) {
    return (
        <View
            testID="unzip-control"
            style={{
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "flex-start",
                gap: 8,
            }}
        >
            <UnzipButton
                archives={props.archives().map(toArchiveDto)}
                running={props.running}
                onUnzipedArchive={props.onUnzipedArchive}
            />
            <RemoveAllArchiveButton
                paths={props.archives().map((archive) => archive.path)}
                onRemove={props.onRemove}
            />
            <DeleteUnzipedArchiveButton
                paths={props.unzipedPaths}
                recentlyUnzipedPath={props.recentlyUnzipedPath}
                onRemove={props.onRemove}
            />
        </View>
    );
}
