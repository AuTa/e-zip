import { Text, View } from "nsh";

import { colors } from "../model";
import { SevenZipVersion } from "./SevenZipVersion";

export function AppSidebar() {
    return (
        <View style={{ width: 220, backgroundColor: colors.panel, borderRightWidth: 1, borderRightColor: colors.line, padding: 12, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: colors.panel, fontSize: 12 }}>{"7Z"}</Text>
                </View>
                <Text style={{ fontWeight: "600", color: colors.ink }}>{"Welcome to E-Zip"}</Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 }}>
                <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: colors.panel, fontSize: 9 }}>{"7Z"}</Text>
                </View>
                <Text style={{ color: colors.ink }}>{"设置"}</Text>
            </View>

            <View style={{ flex: 1 }} />

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: colors.panel, fontSize: 9 }}>{"7Z"}</Text>
                </View>
                <SevenZipVersion />
            </View>
        </View>
    );
}
