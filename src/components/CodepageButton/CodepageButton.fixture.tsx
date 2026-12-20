/**
 * 回归测试夹具：只挂载 CodepageButton，暴露当前代码页与刷新次数文本。
 * 不进入完整 App，避免依赖真实压缩包和原生刷新。
 */
import { mount, signal, Text, View } from "nsh";

import { CodepageButton } from "./index";

const codepage = signal<number | null>(null);
const refreshCount = signal(0);

mount(() => (
    <View style={{ width: 480, height: 420, gap: 8, padding: 12 }}>
        <Text testID="codepage-current">
            {codepage() === null ? "null" : String(codepage())}
        </Text>
        <Text testID="refresh-count">{String(refreshCount())}</Text>
        <CodepageButton
            codepage={codepage()}
            setCodepage={(value) => codepage.set(value)}
            onRefresh={() => refreshCount.set(refreshCount() + 1)}
        />
    </View>
));
