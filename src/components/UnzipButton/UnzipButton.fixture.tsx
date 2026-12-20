/**
 * 回归测试夹具：预置目标目录、全局密码和一个压缩包，只挂载 UnzipButton。
 * 不进入完整 App，避免依赖真实解压命令与 7-Zip 安装。
 */
import { mount, signal, View } from "nsh";
import { Button } from "shadcn-nsh/button";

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

const running = signal(false);

mount(() => (
    <View style={{ width: 400, height: 200, padding: 12, gap: 8 }}>
        <UnzipButton
            archives={[{ path: "/tmp/sample.7z", password: null, codepage: null }]}
            running={running()}
            onUnzipedArchive={() => undefined}
        />
        <Button onPress={() => running.set(true)}>{"模拟解压中"}</Button>
        <Button onPress={() => running.set(false)}>{"模拟解压结束"}</Button>
    </View>
));
