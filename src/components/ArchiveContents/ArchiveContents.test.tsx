/**
 * ArchiveContents 回归测试：覆盖解压状态变化后已展开文件树保持展开，节点不重复，
 * 以及压缩包标题行的刷新/移除动作区靠右。
 * 用同目录的 ArchiveContents.fixture.tsx 注入压缩包内容和解压事件。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./ArchiveContents.fixture.tsx", {
        platform: "macos",
        width: 1000,
        height: 700,
    });
}

test("刷新和移除按钮靠标题行右侧排列", async () => {
    const app = await setup();
    const trigger = app.layout("id:archive-trigger-0")!;
    const actions = app.layout("id:archive-actions-0")!;

    expect(actions.x).toBeGreaterThan(trigger.x + trigger.width * 0.6);
    expect(trigger.x + trigger.width - (actions.x + actions.width)).toBeLessThan(48);
});

test("解压状态变化后，已展开的文件树保持展开", async () => {
    const app = await setup();
    await app.waitFor("text:📁 folder");
    expect(app.count("text:📄 inner.txt")).toBe(0);

    await app.press("text:📁 folder");
    await app.waitFor("text:📄 inner.txt");

    // Running / Ok / Completed 连续改变 FileStore 状态，不应重建 Accordion。
    await app.press("text:触发解压状态");
    expect(app.count("text:📄 inner.txt")).toBe(1);
});

test("状态变化后文件节点仍可见且不会重复", async () => {
    const app = await setup();
    await app.press("text:📁 folder");
    await app.waitFor("text:📄 inner.txt");

    await app.press("text:触发解压状态");
    expect(app.texts()).toContain("📄 inner.txt");
    expect(app.count("text:📄 inner.txt")).toBe(1);
});

test("状态槽位按展开中、校验中、解压中依次切换", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    expect(app.texts().some((text) => text.startsWith("展开中 ⏳ "))).toBe(true);
    await app.press("text:触发校验中");
    expect(app.texts().some((text) => text.startsWith("校验中 ⏳ "))).toBe(true);
    await app.press("text:触发首个文件落盘");
    expect(app.texts().some((text) => text.startsWith("解压中 ⏳ "))).toBe(true);
});

test("首个文件落盘后状态槽位切到解压中，文件名留在 panel", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发校验中");
    expect(app.texts().some((text) => text.startsWith("校验中 ⏳ "))).toBe(true);
    await app.press("text:触发首个文件落盘");
    expect(app.texts().some((text) => text.startsWith("解压中 ⏳ "))).toBe(true);
    expect(app.texts()).toContain("Unzipping: inner.txt");
});

test("计时推进后数字跳动", async () => {
    const app = await setup();
    await app.press("text:触发运行中");
    await app.press("text:触发校验中");
    const before = app.texts().find((text) => text.startsWith("校验中 ⏳ "));
    await app.press("text:推进计时5秒");
    const after = app.texts().find((text) => text.startsWith("校验中 ⏳ "));
    expect(after).not.toBe(before);
});

test("校验失败显示失败标记和错误内容", async () => {
    const app = await setup();
    await app.press("text:触发校验失败");
    expect(app.texts()).toContain("解压失败");
    expect(app.texts()).toContain("7z t 校验失败：Wrong password?");
});
