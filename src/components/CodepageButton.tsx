/**
 * 原：Popover + Combobox 选择代码页，旁边是 RefreshArchiveButton。
 * 现：预设按钮 + 数字输入 + Badge；不用 shadcn Select，避免其 effect 写信号。
 */
import { signal, View } from "nsh";
import { Button } from "shadcn-nsh/button";
import { Badge } from "shadcn-nsh/badge";
import { Input } from "shadcn-nsh/input";

import { CODEPAGE_ITEMS } from "../model";
import { RefreshArchiveButton } from "./RefreshArchiveButton";

const customCodepage = signal("");

export function CodepageButton(props: {
    codepage: number | null;
    setCodepage: (codepage: number | null) => void;
    onRefresh: () => void;
}) {
    const current = props.codepage === null ? "" : String(props.codepage);
    const label = CODEPAGE_ITEMS.find((item) => item.value === current)?.title ?? "Codepage";

    const applyCustom = (value: string) => {
        customCodepage.set(value);
        if (value === "") props.setCodepage(null);
        else if (!Number.isNaN(Number(value))) props.setCodepage(Number(value));
    };

    return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Each of={CODEPAGE_ITEMS}>
                {(item) => (
                    <Button
                        size="sm"
                        variant={item().value === current ? "secondary" : "ghost"}
                        onPress={() => props.setCodepage(item().value === "" ? null : Number(item().value))}
                    >
                        {item().title}
                    </Button>
                )}
            </Each>
            <Input
                value={customCodepage() || current}
                placeholder="代码页数字"
                onValueChange={applyCustom}
            />
            <Badge tone="info">{label}</Badge>
            <RefreshArchiveButton onRefresh={props.onRefresh} />
            <Button size="sm" variant="ghost" onPress={() => applyCustom("")}>
                {"清除"}
            </Button>
        </View>
    );
}
