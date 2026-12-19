/**
 * 原：PasswordInputProvider + Kobalte Combobox，同一个控件里输入密码并从下拉选历史密码。
 * 现：shadcn-nsh Combobox 本身就是「输入框 + 箭头 + 历史列表」的组合体，直接对应原控件；
 *     不再手动拼 Input + SelectTrigger，避免两个控件尺寸/边框错位。
 *
 * 原 onInputChange -> query/onQueryChange（自由输入文本）；原 options -> items（历史密码）。
 * value 与 query 都绑 passwordInput：单选 Combobox 失焦后输入框显示的是 value 选中项的 title，
 * 而不是 query；失焦时 query 被清掉，所以必须让输入文本同时成为 value 并出现在 items 里，
 * 失焦后才会保留显示（仅靠 titleOf 兜底不够，实测 value 不在 items 时输入框会空）。
 * items = 历史密码 + 当前自由输入（未 Add 时临时追加），这样未保存的密码也能正确显示。
 * filterable={false}：关闭内置按输入过滤，点箭头始终能看到全部历史密码（原 Combobox
 * 的下拉是完整 options），输入的新密码只留在框内，不会被过滤掉历史。
 */
import { signal, View } from "nsh";
import { Button } from "shadcn-nsh/button";
import { Combobox, ComboboxContent, ComboboxTrigger } from "shadcn-nsh/combobox";
import { Label } from "shadcn-nsh/label";

import { appConfig } from "../Config";

export const passwordInput = signal("");

export function Password() {
    const passwords = () => appConfig.passwords();

    const add = () => {
        const value = passwordInput();
        if (!value || passwords().includes(value)) return;
        appConfig.setPasswords([...passwords(), value]);
    };

    const remove = () => {
        const value = passwordInput();
        appConfig.setPasswords(passwords().filter((item) => item !== value));
        passwordInput.set("");
    };

    return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Label>{"密码列表"}</Label>
            <View style={{ flexGrow: 1, minWidth: 220 }}>
                <Combobox
                    size="sm"
                    value={passwordInput() || null}
                    placeholder="Password..."
                    onValueChange={(value) => passwordInput.set(value ?? "")}
                >
                    <ComboboxTrigger testID="password-trigger" />
                    <ComboboxContent
                        accessibilityLabel="Password"
                        inputTestID="password-input"
                        style={{ width: "100%" }}
                        filterable={false}
                        items={[
                            ...passwords().map((value) => ({ value, title: value })),
                            ...(passwordInput() && !passwords().includes(passwordInput())
                                ? [{ value: passwordInput(), title: passwordInput() }]
                                : []),
                        ]}
                        query={passwordInput()}
                        onQueryChange={({ query }) => passwordInput.set(query)}
                    />
                </Combobox>
            </View>
            <Button size="sm" variant="ghost" onPress={remove}>
                {"删除"}
            </Button>
            <Button size="sm" onPress={add}>
                {"Add"}
            </Button>
        </View>
    );
}
