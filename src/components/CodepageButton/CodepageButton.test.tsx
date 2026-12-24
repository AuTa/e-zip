/**
 * CodepageButton：按钮显示代码页（预设显示名称）、点击展开卡片并原地变刷新、再点应用。
 */
import { expect, open, test } from "nsh/test";

const TRIGGER = "id:codepage-trigger";

async function setup() {
    return open("./CodepageButton.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
    });
}

test("默认显示代码页，按钮紧凑", async () => {
    const app = await setup();
    expect(app.texts()).toContain("代码页");
    expect(app.layout(TRIGGER)!.width).toBeGreaterThanOrEqual(88);
});

test("点击按钮展开卡片，按钮变刷新，卡片内无独立刷新键", async () => {
    const app = await setup();
    const trigger = app.layout(TRIGGER)!;
    await app.press(TRIGGER);
    const panel = app.layout("id:codepage-panel")!;

    expect(panel.y).toBeGreaterThan(trigger.y);
    expect(app.texts()).toContain("刷新");
    expect(app.layout("id:codepage-input")).not.toBeNull();
    expect(app.layout("id:refresh-archive")).toBeNull();
});

test("选预设后按钮显示名称，再点刷新应用一次", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-combo-trigger");
    await app.press("text:Shift-JIS");
    // 选中即收起下拉；输入框显示 932，高亮与数字一致。
    expect(app.value("id:codepage-input")).toBe("932");

    // 展开态按钮是"刷新"，选预设不改外部值；点刷新才应用。
    await app.press(TRIGGER);
    expect(app.texts()).toContain("932");
    expect(app.texts()).toContain("1");
    expect(app.texts()).toContain("Shift-JIS");
});

test("自定义数字点按钮应用", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-input");
    await app.type("id:codepage-input", "65001");
    await app.keyboard.press("Escape");
    await app.press(TRIGGER);

    expect(app.texts()).toContain("65001");
});

test("选自动后按钮显示代码页", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-combo-trigger");
    await app.press("text:自动");
    await app.press(TRIGGER);

    expect(app.texts()).toContain("代码页");
});

test("非法数字时点按钮不应用", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-input");
    await app.type("id:codepage-input", "999999");
    await app.keyboard.press("Escape");
    await app.press(TRIGGER);

    expect(app.texts()).toContain("null");
    expect(app.texts()).toContain("0");
});

test("放弃更改后再次展开，输入框回到已应用的代码页", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-combo-trigger");
    await app.press("text:Shift-JIS");
    // 不点刷新：选中已自动收起下拉，Escape 关卡片放弃这次选择。
    await app.keyboard.press("Escape");
    expect(app.texts()).toContain("代码页");

    await app.press(TRIGGER);
    expect(app.value("id:codepage-input")).toBe("");
});

test("输入数字时第一项跟随输入，匹配后恢复自动", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-combo-trigger");
    await app.press("id:codepage-input");

    // 无匹配数字：第一项变成输入值。
    await app.type("id:codepage-input", "999");
    expect(app.texts()).toContain("999");

    // 匹配预设：第一项恢复"自动"，列表顺序不变（自动仍在首位）。
    await app.keyboard.press("Meta+A");
    await app.type("id:codepage-input", "932");
    expect(app.texts()).toContain("自动");
    expect(app.layout("role:option[自动]")).not.toBeNull();
});

test("下拉项单行显示，不因窄卡片换行", async () => {
    const app = await setup();
    await app.press(TRIGGER);
    await app.press("id:codepage-combo-trigger");
    const auto = app.layout("id:codepage-option-auto")!;
    const other = app.layout("id:codepage-option-936")!;
    // 单行项高度应一致；换行会让"自动"明显更高。
    expect(auto.height).toBeLessThanOrEqual(other.height + 2);
});
