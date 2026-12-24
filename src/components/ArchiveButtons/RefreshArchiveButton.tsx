/**
 * 原：ghost 小按钮 + Refresh Archive tooltip，样式为 text-base px-2。
 * 现：shadcn Button + Tooltip，保留原样式与测试入口。
 */
import { Button } from "shadcn-nsh/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

export function RefreshArchiveButton(props: { onRefresh: () => void; disabled?: boolean }) {
    return (
        <Tooltip>
            <TooltipTrigger>
                <Button
                    testID="refresh-archive"
                    accessibilityLabel="Refresh Archive"
                    size="sm"
                    variant="ghost"
                    class="text-base px-2"
                    disabled={props.disabled}
                    onPress={props.onRefresh}
                >
                    {"↻"}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{"Refresh Archive"}</TooltipContent>
        </Tooltip>
    );
}
