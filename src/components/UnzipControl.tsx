/**
 * 原：UnzipControl.tsx 组合 UnzipButton / RemoveAllArchiveButton / DeleteUnzipedArchiveButton。
 * 现：files 用访问器传入（不是快照），保证新拖入的压缩包立即出现在按钮所用数据中。
 */
import { View } from "nsh";
import type { UnzipEventDto } from "e-zip-native";

import type { FileStore } from "../model";
import { toArchiveDto } from "../utils";
import { DeleteUnzipedArchiveButton } from "./DeleteUnzipedArchiveButton";
import { RemoveAllArchiveButton } from "./RemoveAllArchiveButton";
import { UnzipButton } from "./UnzipButton";

export function UnzipControl(props: {
    files: () => FileStore[];
    unzipedPaths: (string | string[])[];
    recentlyUnzipedPath: string | string[];
    onUnzipedArchive: (event: UnzipEventDto) => void;
    onRemove: (path: string) => void;
}) {
    return (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <UnzipButton
                archives={props.files().map(toArchiveDto)}
                onUnzipedArchive={props.onUnzipedArchive}
            />
            <RemoveAllArchiveButton
                paths={props.files().map((file) => file.path)}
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
