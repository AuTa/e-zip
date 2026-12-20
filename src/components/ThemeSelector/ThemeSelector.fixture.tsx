/**
 * 回归测试夹具：只挂载 ThemeSelector（设计主题），屏蔽原生 config 读写。
 * 与 ThemeSelector.test.tsx 同目录，供 nsh test 的 open() 加载。
 */
import { mount, View } from "nsh";

import { ThemeSelector } from "./index";

mount(() => (
    <View style={{ padding: 12, width: 300 }}>
        <ThemeSelector />
    </View>
));
