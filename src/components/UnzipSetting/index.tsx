/**
 * 原：Flex 纵向铺满、内容拉伸、从顶部排列，限制最小宽度并保留 8pt 间距与内边距。
 * 现：View 用同样的纵向布局；maxWidth 用 100% 对应原 max-w-[1fr] / <lg:max-w-full，
 *     minWidth 320 对应 min-w-xs。
 */
import { View } from "nsh";

import { Password } from "../Password";
import { TargetDir } from "../TargetDir";

export function UnzipSetting() {
    return (
        <View
            testID="unzip-setting"
            style={{
                flex: 1,
                flexDirection: "column",
                alignItems: "stretch",
                justifyContent: "flex-start",
                maxWidth: "100%",
                minWidth: 320,
                gap: 8,
                padding: 8,
            }}
        >
            <TargetDir />
            <Password />
        </View>
    );
}
