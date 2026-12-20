/**
 * UnzipButton 回归测试：覆盖普通按钮形态，以及目标目录、全局密码和压缩包列表的传参。
 * 用同目录的 UnzipButton.fixture.tsx 隔离真实解压命令和事件回调。
 */
import { expect, open, test } from "nsh/test";

let calls: unknown[][] = [];

async function setup() {
    calls = [];
    return open("./UnzipButton.fixture.tsx", {
        platform: "macos",
        width: 800,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.unzipArchives": (...args) => {
                    calls.push(args);
                    return undefined;
                },
            },
        },
    });
}

test("渲染普通 Unzip 按钮", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Unzip");
});

test("点击时传入压缩包、目标目录和全局密码", async () => {
    const app = await setup();
    await app.press("id:unzip-archives");

    expect(calls.length).toBe(1);
    expect(calls[0]?.[0]).toEqual([{ path: "/tmp/sample.7z", password: null, codepage: null }]);
    expect(calls[0]?.[1]).toBe("/tmp/output");
    expect(calls[0]?.[2]).toBe("secret");
});
