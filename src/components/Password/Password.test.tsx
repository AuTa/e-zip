/**
 * Password 回归测试：覆盖输入失焦、历史密码追加、未保存标记、Add 与删除。
 * 用同目录的 Password.fixture.tsx 隔离真实 config 与 7-Zip。
 */
import { expect, open, test } from "nsh/test";

const INPUT = "id:password-input";
const TRIGGER = "id:password-trigger";

async function setup() {
    return open("./Password.fixture.tsx", {
        platform: "macos",
        width: 1000,
        height: 700,
        // 屏蔽原生 config 读写：initConfig 预置历史密码，updateConfig 忽略写入。
        modules: {
            "e-zip-native": {
                "EZip.initConfig": () => ({
                    target: { dir: "", canInput: false },
                    autoDelete: false,
                    passwords: ["历史密码A", "历史密码B"],
                    colorScheme: "system",
                    theme: "system",
                    window: { width: 0, height: 0 },
                }),
                "EZip.updateConfig": () => undefined,
            },
        },
    });
}

test("输入后失焦仍显示输入文本，不回退到 Password...", async () => {
    const app = await setup();
    await app.type(INPUT, "mySecret");
    await app.keyboard.press("tab");
    expect(app.value(INPUT)).toBe("mySecret");
});

test("在已保存密码后继续输入是追加而不是替换", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("text:历史密码A");
    expect(app.value(INPUT)).toBe("历史密码A");
    // 聚焦已有文本后追加，应保留原值。
    await app.type(INPUT, "XX");
    expect(app.value(INPUT)).toBe("历史密码AXX");
});

test("未保存的输入项排在历史密码之前", async () => {
    const app = await setup();
    await app.type(INPUT, "pendingSecret");
    const pending = app.layout("role:option[pendingSecret]")!;
    const firstHistory = app.layout("role:option[历史密码A]")!;
    expect(pending.y).toBeLessThan(firstHistory.y);
});

test("下拉显示全部历史密码，不被输入文本过滤", async () => {
    const app = await setup();
    // 输入会打开列表；filterable=false 时输入文本不过滤历史。
    await app.type(INPUT, "someRandomText");
    await app.waitFor("text:历史密码A");
    await app.waitFor("text:历史密码B");
});

test("未保存的输入项标记为未保存，Add 后标记消失", async () => {
    const app = await setup();
    await app.type(INPUT, "pendingSecret");
    // 临时项带「未保存」标记，已保存的历史密码不带。
    await app.waitFor("text:未保存");
    await app.press("text:Add");
    // clear 会重新展开列表；此时该项已写入 config，标记应消失。
    await app.clear(INPUT);
    await app.waitFor("text:pendingSecret");
    expect(app.count("text:未保存")).toBe(0);
});

test("Add 把新密码写入历史，清空后下拉仍能看到", async () => {
    const app = await setup();
    await app.type(INPUT, "brandNew");
    await app.press("text:Add");
    // 清空输入框后，临时输入项消失；下拉仍显示 brandNew 说明已写入历史。
    await app.clear(INPUT);
    await app.waitFor("text:brandNew");
});

test("删除会移除历史中的当前密码", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("text:历史密码A");
    expect(app.value(INPUT)).toBe("历史密码A");
    await app.press("id:password-delete");
    await app.press(TRIGGER);
    expect(app.count("text:历史密码A")).toBe(0);
    await app.waitFor("text:历史密码B");
});
