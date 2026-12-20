/**
 * 原：PasswordInputProvider + Kobalte Combobox，同一个控件里输入密码并从下拉选历史密码。
 * 现：shadcn-nsh Combobox 本身就是「输入框 + 箭头 + 历史列表」的组合体，直接对应原控件；
 *     不再手动拼 Input + SelectTrigger，避免两个控件尺寸/边框错位。
 *
 * 原 onInputChange -> query/onQueryChange（自由输入文本）；原 options -> items（历史密码）。
 * 用 multiple 模式：input 始终显示 query 文本，聚焦时不会全选，聚焦已保存密码可继续追加
 * 修改（单选模式有 value 时聚焦会全选，输入会替换整段，无法追加）。value 只放当前输入的
 * 单个值作选中标记，query 承载实际文本；选中历史项时把值写回 query。
 * items = 当前自由输入的临时项（未 Add 时）+ 历史密码（已写入 config），临时项用 renderItem
 * 加「未保存」标记，便于和历史区分，未保存项放第一行。filterable={false} 让下拉始终显示全部历史密码。
 * 布局恢复为标签独占一行，输入框占满并留出右侧空间，删除按钮叠在输入框右端，Add 居右。
 * 字段与 Add 按钮用默认 md 尺寸，跟解压路径的输入框和操作按钮同高；框内按钮用图标 + tooltip。
 */
import { signal, View } from "nsh";
import type { IconNode } from "shadcn-nsh";
import { Button, IconButton } from "shadcn-nsh/button";
import { Combobox, ComboboxContent, ComboboxOption, ComboboxTrigger } from "shadcn-nsh/combobox";
import { Label } from "shadcn-nsh/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

import { appConfig } from "../Config";

const DeleteIcon: IconNode = [
    ["path", { d: "M3 6h18" }],
    ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }],
    ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" }],
    ["path", { d: "M10 11v6" }],
    ["path", { d: "M14 11v6" }],
];

export const passwordInput = signal("");

export function Password() {
    const passwords = () => appConfig.passwords();
    const value = () => (passwordInput() ? [passwordInput()] : []);

    const add = () => {
        const current = passwordInput();
        if (!current || passwords().includes(current)) return;
        appConfig.setPasswords([...passwords(), current]);
    };

    const remove = () => {
        const current = passwordInput();
        appConfig.setPasswords(passwords().filter((item) => item !== current));
        passwordInput.set("");
    };

    return (
        <View testID="password-row" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Label testID="password-label" class="font-semibold" style={{ flexBasis: "100%" }}>
                {"密码列表"}
            </Label>
            <View testID="password-field" style={{ flex: 1, minWidth: 220, position: "relative" }}>
                <Combobox
                    multiple
                    value={value()}
                    placeholder="Password..."
                    onValueChange={(values) => passwordInput.set(values[values.length - 1] ?? "")}
                >
                    <ComboboxTrigger testID="password-trigger" style={{ marginRight: -4 }} />
                    <ComboboxContent
                        accessibilityLabel="Password"
                        inputTestID="password-input"
                        style={{ width: "100%" }}
                        inputStyle={{ paddingRight: 44 }}
                        filterable={false}
                        items={[
                            ...(passwordInput() && !passwords().includes(passwordInput())
                                ? [{ value: passwordInput(), title: passwordInput() }]
                                : []),
                            ...passwords().map((item) => ({ value: item, title: item })),
                        ]}
                        renderItem={(item) => (
                            <ComboboxOption
                                item={item}
                                note={passwords().includes(item.value) ? undefined : "未保存"}
                            />
                        )}
                        query={passwordInput()}
                        onQueryChange={({ query }) => passwordInput.set(query)}
                    />
                </Combobox>
                <View
                    testID="password-actions"
                    style={{
                        position: "absolute",
                        // 距 Combobox 展开箭头 2px，与解压路径两个图标按钮的间距一致。
                        right: 28,
                        top: 0,
                        bottom: 0,
                        flexDirection: "row",
                        alignItems: "center",
                    }}
                >
                    <Tooltip>
                        <TooltipTrigger>
                            <IconButton
                                testID="password-delete"
                                size="sm"
                                variant="destructive"
                                icon={DeleteIcon}
                                accessibilityLabel="删除密码"
                                onPress={remove}
                            />
                        </TooltipTrigger>
                        <TooltipContent>{"删除密码"}</TooltipContent>
                    </Tooltip>
                </View>
            </View>
            <Button testID="password-add" style={{ minWidth: 80 }} onPress={add}>
                {"Add"}
            </Button>
        </View>
    );
}
