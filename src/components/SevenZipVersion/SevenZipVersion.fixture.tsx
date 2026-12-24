/**
 * 回归测试夹具：只挂载 SevenZipVersion，版本检测与下载由测试的原生 stub 提供。
 * 不进入完整 App，避免依赖真实 7-Zip 安装状态。
 */
import { mount, View } from "nsh";

import { SevenZipVersion } from "./index";

mount(() => (
    <View style={{ width: 232, height: 120, padding: 4 }}>
        <SevenZipVersion />
    </View>
));
