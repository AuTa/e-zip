/**
 * 原：TargetDirProvider 持有 targetDir / canInput，用 Tauri dialog.open({ directory: true }) 选目录。
 * 现：AppConfig.target 是唯一路径与编辑状态来源；目录选择改为 EZip.pickTargetDir。
 * 布局恢复为标签独占一行，输入框占满并留出右侧空间，清空/编辑按钮叠在输入框右端，选择按钮居右。
 */
import type { InputRef } from "nsh";
import { View } from "nsh";
import { EZip } from "e-zip-native";
import type { IconNode } from "shadcn-nsh";
import { Button, IconButton } from "shadcn-nsh/button";
import { Input } from "shadcn-nsh/input";
import { Label } from "shadcn-nsh/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

import { appConfig } from "../Config";

const ClearIcon: IconNode = [
    ["path", { d: "M18 6 6 18" }],
    ["path", { d: "m6 6 12 12" }],
];
const EditIcon: IconNode = [
    ["path", { d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" }],
    ["path", { d: "m15 5 4 4" }],
];

let input: InputRef | undefined;

export function TargetDir() {
    const target = () => appConfig.target();
    const setDir = (dir: string) => appConfig.setTarget(dir, target().canInput);
    const toggle = () => {
        const next = !target().canInput;
        appConfig.setTarget(target().dir, next);
        if (next) input?.focus();
    };
    const pick = () =>
        void EZip.pickTargetDir().then((dir: string | null) => dir && setDir(dir));

    return (
        <View testID="target-dir-row" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Label testID="target-dir-label" class="font-semibold" style={{ flexBasis: "100%" }}>
                {"解压路径"}
            </Label>
            <View testID="target-dir-field" style={{ flex: 1, minWidth: 220, position: "relative" }}>
                <Input
                    ref={(value) => {
                        input = value;
                    }}
                    testID="target-dir-input"
                    style={{ width: "100%", paddingRight: 84 }}
                    value={target().dir}
                    readOnly={!target().canInput}
                    placeholder="解压路径"
                    onValueChange={setDir}
                />
                <View
                    testID="target-dir-actions"
                    style={{
                        position: "absolute",
                        // 与密码框删除按钮对齐：两排图标组间距一致，统一用偶数。
                        right: 2,
                        top: 0,
                        bottom: 0,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 2,
                    }}
                >
                    <Tooltip>
                        <TooltipTrigger>
                            <IconButton
                                testID="target-dir-clear"
                                size="sm"
                                variant="destructive"
                                icon={ClearIcon}
                                accessibilityLabel="清空路径"
                                onPress={() => setDir("")}
                            />
                        </TooltipTrigger>
                        <TooltipContent>{"清空路径"}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                        <TooltipTrigger>
                            <IconButton
                                testID="target-dir-toggle"
                                size="sm"
                                variant="outline"
                                icon={EditIcon}
                                accessibilityLabel={target().canInput ? "切换为只读" : "切换为编辑"}
                                onPress={toggle}
                            />
                        </TooltipTrigger>
                        <TooltipContent>{target().canInput ? "Edit" : "Edit Off"}</TooltipContent>
                    </Tooltip>
                </View>
            </View>
            <Button testID="target-dir-pick" style={{ minWidth: 80 }} onPress={pick}>
                {"选择"}
            </Button>
        </View>
    );
}
