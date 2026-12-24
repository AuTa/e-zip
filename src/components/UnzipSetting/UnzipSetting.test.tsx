/**
 * UnzipSetting 回归测试：中栏控制区移入、全局概览、当前解压详情跟状态实时变化。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./UnzipSetting.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 700,
        modules: {
            "e-zip-native": {
                "EZip.updateConfig": () => undefined,
                "EZip.deleteArchives": () => undefined,
            },
        },
    });
}

test("中栏保留路径密码和概览详情，三个控制已移出", async () => {
    const app = await setup();
    expect(app.texts()).toContain("解压路径");
    expect(app.texts()).toContain("密码列表");
    expect(app.texts()).toContain("压缩包");
    expect(app.texts()).not.toContain("Unzip");
    expect(app.texts()).not.toContain("移除全部");
});

test("概览显示包数、文件数，进度条悬浮显示百分比", async () => {
    const app = await setup();
    expect(app.texts()).toContain("压缩包");
    expect(app.texts()).toContain("文件");
    expect(app.count("text:2")).toBeGreaterThan(0);
    const bar = app.layout("id:unzip-progress")!;
    expect(app.layout("id:unzip-progress-tip")).toBeNull();
    await app.hover("id:unzip-progress");
    await app.wait(50);
    const tip = app.layout("id:unzip-progress-tip")!;
    expect(tip).not.toBeNull();
    expect(tip.y + tip.height).toBeLessThanOrEqual(bar.y);
    expect(tip.x).toBeGreaterThanOrEqual(bar.x);
    expect(tip.x + tip.width).toBeLessThanOrEqual(bar.x + bar.width);
});

test("概览三个卡片单行排列，进度条独立一行", async () => {
    const app = await setup();
    const cards = app.layout("id:overview-cards")!;
    const a = app.layout("id:overview-压缩包")!;
    const b = app.layout("id:overview-文件")!;
    const c = app.layout("id:overview-已解压")!;
    const progress = app.layout("id:unzip-progress")!;

    expect(a.y).toBe(b.y);
    expect(b.y).toBe(c.y);
    expect(a.x).toBeLessThan(b.x);
    expect(b.x).toBeLessThan(c.x);
    expect(progress.y).toBeGreaterThan(cards.y + cards.height);
});

test("空闲时当前解压显示空闲", async () => {
    const app = await setup();
    expect(app.texts()).toContain("空闲");
});

test("当前解压区高度在空闲、解压和两行满内容时保持一致", async () => {
    const app = await setup();
    const idle = app.layout("id:unzip-current")!;
    await app.press("text:触发运行中");
    const running = app.layout("id:unzip-current")!;
    await app.press("text:触发满内容");
    const full = app.layout("id:unzip-current")!;

    expect(Math.abs(idle.height - running.height)).toBeLessThan(1);
    expect(Math.abs(idle.height - full.height)).toBeLessThan(1);
});

test("解压中显示包名、状态和耗时，计时跟随推进", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    expect(app.texts()).toContain("sample.7z");
    expect(app.texts()).toContain("展开中");
    const before = app.texts().find((text) => /^\d+s$/.test(text));

    await app.press("text:推进计时5秒");
    const after = app.texts().find((text) => /^\d+s$/.test(text));
    expect(after).not.toBe(before);
});

test("计时位数变化时状态标记位置不抖动", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    const before = app.layout("id:current-status")!;
    for (let i = 0; i < 3; i++) await app.press("text:推进计时5秒");
    const after = app.layout("id:current-status")!;

    expect(Math.abs(before.x - after.x)).toBeLessThan(1);
});

test("文件落盘后详情行显示当前文件名", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发文件落盘");
    expect(app.texts()).toContain("当前文件：a.txt");
});

test("逐个落盘时进度条递增", async () => {
    const app = await setup();
    await app.hover("id:unzip-progress");
    await app.wait(50);
    expect(app.texts()).toContain("0%");
    await app.press("text:触发文件落盘");
    await app.wait(50);
    expect(app.texts()).toContain("50%");
    await app.press("text:触发第二个文件落盘");
    await app.wait(50);
    expect(app.texts()).toContain("100%");
});

test("解压完成后进度条到 100% 并显示已完成", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发解压完成");
    await app.hover("id:unzip-progress");
    await app.wait(50);
    expect(app.texts()).toContain("100%");
    expect(app.texts()).toContain("已完成");
});

test("文件夹落盘不计入概览已解压数", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发文件夹落盘");
    await app.press("text:触发解压完成");
    await app.hover("id:unzip-progress");
    await app.wait(50);
    // 2 个文件全部落盘即 100%；文件夹若被计入会超出。
    expect(app.texts()).toContain("100%");
    expect(app.texts()).not.toContain("150%");
});

test("失败时当前解压显示错误", async () => {
    const app = await setup();
    await app.press("text:触发失败");
    expect(app.texts()).toContain("Wrong password?");
});

test("取消后当前解压显示已取消", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发取消");
    expect(app.texts()).toContain("已取消");
});

test("移除压缩包后清掉旧 tick，换包进度从 0% 开始", async () => {
    const app = await setup();
    await app.press("text:触发解压完成");
    await app.hover("id:unzip-progress");
    await app.wait(50);
    expect(app.texts()).toContain("100%");

    await app.press("text:移除并换包");
    await app.wait(50);
    expect(app.texts().find((text) => /^\d+%$/.test(text))).toBe("0%");
});
