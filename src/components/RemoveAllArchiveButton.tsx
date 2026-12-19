import { Button } from "shadcn-nsh/button";

export function RemoveAllArchiveButton(props: {
    paths: string[];
    onRemove: (path: string) => void;
}) {
    return (
        <Button size="sm" variant="secondary" onPress={() => props.paths.forEach(props.onRemove)}>
            {"移除全部"}
        </Button>
    );
}
