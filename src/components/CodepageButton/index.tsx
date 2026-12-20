/**
 * 原：Kobalte Popover + Combobox 选择预设代码页或输入数字，带范围校验和刷新按钮。
 * 现：shadcn-nsh Popover + Combobox；multiple 模式让输入框保留自定义数字，
 *     query 承载当前文本，value 只标记已写回的代码页。非法输入只提示，不写回 props。
 */
import { signal, Text, View } from "nsh";
import { Combobox, ComboboxContent, ComboboxOption, ComboboxTrigger } from "shadcn-nsh/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "shadcn-nsh/popover";

import { CODEPAGE_ITEMS } from "../../model";
import { colors } from "shadcn-nsh/theme";
import { RefreshArchiveButton } from "../ArchiveButtons";

type ParsedCodepage = { ok: true; value: number | null } | { ok: false };

function parseCodepage(value: string): ParsedCodepage {
    if (value.trim() === "") return { ok: true, value: null };
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65001) return { ok: false };
    return { ok: true, value: parsed };
}

export function CodepageButton(props: {
    codepage: number | null;
    setCodepage: (codepage: number | null) => void;
    onRefresh: () => void;
}) {
    const current = () => (props.codepage === null ? "" : String(props.codepage));
    const input = signal(current());
    const invalid = () => !parseCodepage(input()).ok;
    const items = () => {
        const presets = CODEPAGE_ITEMS.filter((item) => item.value !== current()).map((item) => ({
            value: item.value,
            title: item.title,
        }));
        const custom = current() ? [{ value: current(), title: current() }] : [];
        return [...presets, ...custom];
    };
    const apply = (value: string) => {
        const parsed = parseCodepage(value);
        if (!parsed.ok) return;
        input.set(value);
        props.setCodepage(parsed.value);
    };

    return (
        <Popover>
            <PopoverTrigger testID="codepage-trigger" size="sm">
                {current() || "Codepage"}
            </PopoverTrigger>
            <PopoverContent testID="codepage-panel" width={320}>
                <View style={{ gap: 6 }}>
                    <Combobox
                        multiple
                        value={current() ? [current()] : []}
                        cleanable
                        size="sm"
                        onValueChange={(values) => apply(values[values.length - 1] ?? "")}
                    >
                        <ComboboxTrigger testID="codepage-select-trigger" />
                        <ComboboxContent
                            accessibilityLabel="Codepage"
                            inputTestID="codepage-input"
                            filterable={false}
                            items={items()}
                            query={input()}
                            renderItem={(item) => <ComboboxOption item={item} />}
                            onQueryChange={({ query }) => {
                                input.set(query);
                                apply(query);
                            }}
                        />
                    </Combobox>
                    <If when={invalid()}>
                        <Text style={{ fontSize: 12, color: colors.destructive }}>
                            {"代码页必须是 0 到 65001 的数字"}
                        </Text>
                    </If>
                    <RefreshArchiveButton onRefresh={props.onRefresh} />
                </View>
            </PopoverContent>
        </Popover>
    );
}
