/**
 * 原：ghost 小按钮内放 LoadingSpinner，并保留调用方传入的 class / type。
 * 现：shadcn Button + Spinner；保留 class，加载态不可用。
 */
import { Button } from "shadcn-nsh/button";
import { Spinner } from "shadcn-nsh/spinner";

import { colors } from "shadcn-nsh/theme";

export function LoadingArchiveButton(props: { class?: string }) {
    return (
        <Button testID="loading-archive" size="sm" variant="ghost" disabled class={props.class}>
            <Spinner size="sm" tint={colors.primary} />
        </Button>
    );
}
