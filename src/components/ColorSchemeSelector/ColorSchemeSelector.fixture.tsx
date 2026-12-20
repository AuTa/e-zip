/**
 * 回归测试夹具：只挂载 ColorSchemeSelector，避免依赖完整 App 的原生模块。
 * 与 ColorSchemeSelector.test.tsx 同目录，供 nsh test 的 open() 加载。
 */
import { mount, View } from "nsh";

import { ColorSchemeSelector } from "./index";

mount(() => (
    <View style={{ padding: 12, width: 300 }}>
        <ColorSchemeSelector />
    </View>
));
