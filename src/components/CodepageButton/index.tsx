/**
 * 代码页：按钮显示当前代码页（预设显示名称如 Shift-JIS，自定义显示数字）。
 * 点击展开卡片（类似 password 的 Combobox），按钮原地变成"刷新"；再点按钮应用并关闭。
 */
import { linkedSignal, signal, Text, View } from "nsh";
import { Icon, type IconNode } from "shadcn-nsh";
import {
	Combobox,
	ComboboxContent,
	ComboboxTrigger,
} from "shadcn-nsh/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "shadcn-nsh/popover";
import { colors } from "shadcn-nsh/theme";

// 输入数字无匹配时让第一项显示输入值，命中预设或输入"自动"时恢复"自动"，列表其余项不变。
function itemsForQuery(query: string) {
	const text = query.trim();
	if (!/^\d+$/.test(text)) return COMBO_ITEMS;
	const matched = COMBO_ITEMS.find((item) => item.value === text);
	if (matched) return COMBO_ITEMS;
	return [{ value: text, title: text }, ...COMBO_ITEMS.slice(1)];
}

import { CODEPAGE_ITEMS } from "../../model";

type ParsedCodepage = { ok: true; value: number | null } | { ok: false };

function parseCodepage(value: string): ParsedCodepage {
	const text = value.trim();
	if (text === "" || text === "自动") return { ok: true, value: null };
	const parsed = Number(text);
	if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65001)
		return { ok: false };
	return { ok: true, value: parsed };
}

/** 预设值显示名称，自定义数字显示数字本身。 */
function displayName(codepage: number | null): string {
	if (codepage === null) return "自动";
	const preset = CODEPAGE_ITEMS.find((item) => item.value === String(codepage));
	return preset ? preset.title : String(codepage);
}

// Combobox 把选中项的 title 当作输入框文本（prompt）。让 title 就是代码页数字，
// 输入框便显示数字；下拉行再用 renderItem 换回可读名称，两者由 value 对齐。
const COMBO_ITEMS = CODEPAGE_ITEMS.map((item) => ({
	...item,
	title: item.value === "" ? "自动" : item.value,
}));

function optionTitle(value: string): string {
	return CODEPAGE_ITEMS.find((item) => item.value === value)?.title ?? value;
}

const CheckIcon: IconNode = [["path", { d: "M20 6 9 17l-5-5" }]];

// 下拉项字号与输入框一致（12）；勾选标记绝对定位，不挤占文字空间，避免窄卡片里换行。
function CodepageOption(props: { item: { value: string } }) {
	return (
		<View style={{ position: "relative", paddingRight: 16 }}>
			<Text
				testID={`codepage-option-${props.item.value || "auto"}`}
				style={{ numberOfLines: 1, fontSize: 12 }}
			>
				{optionTitle(props.item.value)}
			</Text>
			<View
				class="group-selected:flex hidden"
				style={{
					position: "absolute",
					top: 0,
					bottom: 0,
					end: 0,
					alignItems: "center",
				}}
			>
				<Icon icon={CheckIcon} size={12} tint={colors.primaryInk} />
			</View>
		</View>
	);
}

export function CodepageButton(props: {
	codepage: number | null;
	onApply: (codepage: number | null) => void;
}) {
	const open = signal(false);
	const comboOpen = signal(false);
	const appliedQuery = () =>
		props.codepage === null ? "" : String(props.codepage);
	const query = linkedSignal(appliedQuery);
	const comboboxValue = () => {
		const text = query().trim();
		if (text === "自动") return [""];
		return text ? [text] : [];
	};
	const triggerWidth = signal(88);

	return (
		<Popover
			open={open()}
			onOpenChange={(value, details) => {
				if (!value) {
					comboOpen.set(false);
					// 点按钮关闭（展开态按钮是"刷新"）才应用；点外部/Escape 或非法值一律放弃，
					// 输入框回到已应用的代码页，避免下次展开残留未生效的选择。
					const parsed =
						details?.reason === "triggerPress"
							? parseCodepage(query().trim())
							: null;
					if (parsed?.ok) props.onApply(parsed.value);
					else query.set(appliedQuery());
				}
				open.set(value);
			}}
		>
			<PopoverTrigger
				testID="codepage-trigger"
				size="sm"
				style={{ minWidth: 88, paddingHorizontal: 4 }}
				onLayout={(event) => triggerWidth.set(event.bounds.size.width)}
			>
				{open()
					? "刷新"
					: props.codepage === null
						? "代码页"
						: displayName(props.codepage)}
			</PopoverTrigger>
			<PopoverContent
				testID="codepage-panel"
				side="bottom"
				width={triggerWidth()}
				style={{ padding: 4 }}
			>
				<View style={{ width: "100%" }}>
					<Combobox
						multiple
						open={comboOpen()}
						onOpenChange={(value) => comboOpen.set(value)}
						value={comboboxValue()}
						placeholder="数字"
						onValueChange={(values) => {
							const value = values[values.length - 1] ?? "";
							query.set(value === "" ? "自动" : value);
							// 代码页是单选：选中即收起列表，避免 base 把 hover 高亮跳回首项。
							comboOpen.set(false);
						}}
					>
						<ComboboxTrigger
							testID="codepage-combo-trigger"
							size="sm"
							style={{ width: 18, minWidth: 18 }}
						/>
						<ComboboxContent
							testID="codepage-combo-content"
							accessibilityLabel="代码页"
							inputTestID="codepage-input"
							inputStyle={{ fontSize: 12 }}
							style={{ width: "100%", minWidth: 0 }}
							minWidth={40}
							filterable={false}
							items={itemsForQuery(query())}
							renderItem={(item) => <CodepageOption item={item} />}
							query={query()}
							onQueryChange={({ query: value }) => query.set(value)}
						/>
					</Combobox>
				</View>
			</PopoverContent>
		</Popover>
	);
}
