import { Button } from "shadcn-nsh/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

export function RemoveArchiveButton(props: { onRemove: () => void; disabled?: boolean }) {
    return (
        <Tooltip>
            <TooltipTrigger>
                <Button
                    size="sm"
                    variant="ghost"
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
