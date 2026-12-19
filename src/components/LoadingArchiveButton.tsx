import { Button } from "shadcn-nsh/button";
import { Spinner } from "shadcn-nsh/spinner";

import { colors } from "../model";

export function LoadingArchiveButton() {
    return (
        <Button size="sm" variant="ghost" disabled>
            <Spinner size="sm" tint={colors.accent} />
        </Button>
    );
}
