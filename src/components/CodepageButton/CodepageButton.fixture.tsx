/**
 * 回归测试夹具：挂载 CodepageButton，暴露当前代码页与应用次数文本。
 * 不进入完整 App，避免依赖真实压缩包和原生刷新。
 */
import { mount, signal, Text, View } from "nsh";

import { CodepageButton } from "./index";

const codepage = signal<number | null>(null);
const applyCount = signal(0);

mount(() => (
    <View style={{ width: 480, height: 420, gap: 8, padding: 12, alignItems: "flex-start" }}>
        <Text testID="codepage-current">
            {codepage() === null ? "null" : String(codepage())}
        </Text>
        <Text testID="apply-count">{String(applyCount())}</Text>
        <CodepageButton
            codepage={codepage()}
            onApply={(value) => {
                codepage.set(value);
                applyCount.set(applyCount() + 1);
            }}
        />
    </View>
));
