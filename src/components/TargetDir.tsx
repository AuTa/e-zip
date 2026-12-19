/**
 * 原：TargetDirProvider 持有 targetDir / canInput，用 Tauri dialog.open({ directory: true }) 选目录。
 * 现：canInput 为 signal，路径仍存 AppConfig.target；目录选择改为 EZip.pickTargetDir。
 */
import { signal, View } from "nsh";
import { EZip } from "e-zip-native";
import { Button } from "shadcn-nsh/button";
import { Input } from "shadcn-nsh/input";
import { Label } from "shadcn-nsh/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "shadcn-nsh/tooltip";

import { appConfig } from "./Config";

export const canInput = signal(false);

export function TargetDir() {
    const setDir = (dir: string) => appConfig.setTarget(dir, canInput());
    const pick = () =>
        void EZip.pickTargetDir().then((dir: string | null) => dir && setDir(dir));

    return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Label>{"解压路径"}</Label>
            <Input
                value={appConfig.target().dir}
                readOnly={!canInput()}
                placeholder="解压路径"
                onValueChange={setDir}
            />
            <Tooltip>
                <TooltipTrigger>
                    <Button size="sm" variant="ghost" onPress={() => setDir("")}>
                        {"清空"}
                    </Button>
                </TooltipTrigger>
                <TooltipContent>{"清空路径"}</TooltipContent>
            </Tooltip>
            <Tooltip>
                <TooltipTrigger>
                    <Button
                        size="sm"
                        variant="ghost"
                        onPress={() => canInput.set(!canInput())}
                    >
                        {canInput() ? "编辑" : "只读"}
                    </Button>
                </TooltipTrigger>
                <TooltipContent>{canInput() ? "Edit" : "Edit Off"}</TooltipContent>
            </Tooltip>
            <Button size="sm" onPress={pick}>
                {"选择"}
            </Button>
        </View>
    );
}
