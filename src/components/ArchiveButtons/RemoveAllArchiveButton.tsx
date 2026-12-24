/**
 * 原：普通 Button 逐个调用 onRemove，文本为「移除全部」。
 * 现：shadcn Button 保持默认样式，只补测试入口。
 */
import { Button } from "shadcn-nsh/button";

export function RemoveAllArchiveButton(props: {
    paths: string[];
    onRemove: (path: string) => void;
}) {
    return (
        <Button testID="remove-all-archives" onPress={() => props.paths.forEach(props.onRemove)}>
            {"移除全部"}
        </Button>
    );
}
