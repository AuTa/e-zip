/**
 * 回归测试夹具：预置目标目录、全局密码和一个压缩包，只挂载 UnzipButton。
 * 不进入完整 App，避免依赖真实解压命令与 7-Zip 安装。
 */
import { mount, View } from "nsh";

import { config } from "../Config";
import { passwordInput } from "../Password";
import { UnzipButton } from "./index";

config.set({
    target: { dir: "/tmp/output", canInput: false },
    autoDelete: false,
    passwords: [],
    colorScheme: "system",
    theme: "system",
    window: { width: 0, height: 0 },
});
passwordInput.set("secret");

mount(() => (
    <View style={{ width: 400, height: 200, padding: 12 }}>
        <UnzipButton
            archives={[{ path: "/tmp/sample.7z", password: null, codepage: null }]}
            onUnzipedArchive={() => undefined}
        />
    </View>
));
