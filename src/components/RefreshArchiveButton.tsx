import { Button } from "shadcn-nsh/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

export function RefreshArchiveButton(props: { onRefresh: () => void; disabled?: boolean }) {
    return (
        <Tooltip>
            <TooltipTrigger>
                <Button
                    size="sm"
                    variant="ghost"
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
