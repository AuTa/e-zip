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

test("下拉显示全部历史密码，不被输入文本过滤", async () => {
    const app = await setup();
    // 输入会打开列表；filterable=false 时输入文本不过滤历史。
    await app.type(INPUT, "someRandomText");
    await app.waitFor("text:历史密码A");
    await app.waitFor("text:历史密码B");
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
    await app.press("text:删除");
    await app.press(TRIGGER);
    expect(app.count("text:历史密码A")).toBe(0);
    await app.waitFor("text:历史密码B");
});
