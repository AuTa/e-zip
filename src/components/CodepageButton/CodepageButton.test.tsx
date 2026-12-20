/**
 * CodepageButton 回归测试：覆盖预设选择、自定义数字、非法输入校验、清空和刷新。
 * 用同目录的 CodepageButton.fixture.tsx 隔离真实状态和原生刷新。
 */
import { expect, open, test } from "nsh/test";

const TRIGGER = "id:codepage-trigger";
const SELECT_TRIGGER = "id:codepage-select-trigger";
const INPUT = "id:codepage-input";

async function setup() {
    return open("./CodepageButton.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
    });
}

test("默认显示 Codepage，打开后可切换常用代码页", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Codepage");

    await app.press(TRIGGER);
    await app.press(SELECT_TRIGGER);
    await app.press("text:GB2312");

    expect(app.texts()).toContain("936");
});

test("可以输入自定义代码页数字", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.type(INPUT, "65001");

    expect(app.value(INPUT)).toBe("65001");
    expect(app.texts()).toContain("65001");
});

test("非法代码页保留原值并显示校验提示", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.type(INPUT, "65001");
    await app.type(INPUT, "0");

    expect(app.texts()).toContain("代码页必须是 0 到 65001 的数字");
    expect(app.texts()).toContain("65001");
});

test("自动检测清空代码页，刷新按钮仍可用", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.type(INPUT, "932");
    await app.press("text:自动检测");

    expect(app.texts()).toContain("null");

    await app.keyboard.press("Escape");
    await app.press("text:↻");
    expect(app.texts()).toContain("1");
});
