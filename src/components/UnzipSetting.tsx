import { View } from "nsh";

import { Password } from "./Password";
import { TargetDir } from "./TargetDir";

export function UnzipSetting() {
    return (
        <View style={{ flex: 1, flexDirection: "column", alignItems: "stretch", gap: 8, padding: 8 }}>
            <TargetDir />
            <Password />
        </View>
    );
}
