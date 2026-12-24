/**
 * UnzipButton 回归测试：覆盖普通按钮形态，以及目标目录、全局密码和压缩包列表的传参。
 * 用同目录的 UnzipButton.fixture.tsx 隔离真实解压命令和事件回调。
 */
import { expect, open, test } from "nsh/test";

let calls: unknown[][] = [];
let cancelCalls = 0;

async function setup() {
    calls = [];
    cancelCalls = 0;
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
                "EZip.cancelUnzip": () => {
                    cancelCalls += 1;
                },
            },
        },
    });
}

test("渲染普通 Unzip 按钮", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Unzip");
});

test("解压中按钮变成 Cancel，点击调用 cancelUnzip", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Unzip");
    await app.press("text:模拟解压中");
    expect(app.texts()).toContain("Cancel");
    expect(app.texts()).not.toContain("Unzip");
    await app.press("id:cancel-unzip");
    expect(cancelCalls).toBe(1);
});

test("解压结束后按钮恢复 Unzip", async () => {
    const app = await setup();
    await app.press("text:模拟解压中");
    expect(app.texts()).toContain("Cancel");
    await app.press("text:模拟解压结束");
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
