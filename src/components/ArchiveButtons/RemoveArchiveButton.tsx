/**
 * 原：ghost 小按钮 + Remove Archive tooltip，样式为 text-base px-2。
 * 现：shadcn Button + Tooltip，保留原样式与测试入口。
 */
import { Button } from "shadcn-nsh/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

export function RemoveArchiveButton(props: { onRemove: () => void; disabled?: boolean }) {
    return (
        <Tooltip>
            <TooltipTrigger>
                <Button
                    testID="remove-archive"
                    accessibilityLabel="Remove Archive"
                    size="sm"
                    variant="ghost"
                    class="text-base px-2"
                    disabled={props.disabled}
                    onPress={props.onRemove}
                >
                    {"×"}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{"Remove Archive"}</TooltipContent>
        </Tooltip>
    );
}
