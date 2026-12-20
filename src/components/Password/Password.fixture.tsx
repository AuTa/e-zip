/**
 * 回归测试夹具：只挂载 Password 组件，预置两条历史密码。
 * 不进入完整 App，避免依赖真实 config.toml 与 7-Zip 检测。
 * 与 Password.test.tsx 同目录，供 nsh test 的 open() 加载。
 */
import { mount, View } from "nsh";

import { config } from "../Config";
import { Password } from "./index";

config.set({
    target: { dir: "", canInput: false },
    autoDelete: false,
    passwords: ["历史密码A", "历史密码B"],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});

mount(() => (
    <View style={{ padding: 12, width: 600 }}>
        <Password />
    </View>
));
