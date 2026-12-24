/**
 * ArchiveContents 回归测试：覆盖解压状态变化后已展开文件树保持展开，节点不重复，
 * 以及压缩包标题行的刷新/移除动作区靠右。
 * 用同目录的 ArchiveContents.fixture.tsx 注入压缩包内容和解压事件。
 * 文件树使用 shadcn-nsh Tree，节点标签是纯名字（图标由组件绘制）。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./ArchiveContents.fixture.tsx", {
        platform: "macos",
        width: 1000,
        height: 700,
    });
}

test("Unzip 按钮在标题行右侧、紧贴拖放列表上方", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Unzip");
    const unzip = app.layout("id:unzip-archives")!;
    const list = app.layout("id:archive-list")!;
    const header = app.layout("id:archive-header")!;

    expect(unzip.y).toBeLessThan(list.y);
    expect(header.y).toBeLessThan(list.y);
    expect(unzip.x).toBeGreaterThan(app.layout("id:archive-contents-root")!.x);
});

test("空列表显示拖动到此提示，有内容后隐藏", async () => {
    const app = await setup();
    expect(app.texts()).not.toContain("拖动压缩包到此处");
    await app.press("text:清空列表");
    expect(app.texts()).toContain("拖动压缩包到此处");
});

test("刷新和移除按钮靠标题行右侧排列", async () => {
    const app = await setup();
    const trigger = app.layout("id:archive-trigger-0")!;
    const actions = app.layout("id:archive-actions-0")!;

    expect(actions.x).toBeGreaterThan(trigger.x + trigger.width * 0.6);
    expect(trigger.x + trigger.width - (actions.x + actions.width)).toBeLessThan(48);
});

test("解压状态变化后，已展开的文件树保持展开", async () => {
    const app = await setup();
    await app.waitFor("text:folder");
    expect(app.count("text:inner.txt")).toBe(0);

    await app.press("text:folder");
    await app.waitFor("text:inner.txt");

    // Running / Ok / Completed 连续改变 ArchiveStore 状态，不应重建 Accordion。
    await app.press("text:触发解压状态");
    expect(app.count("text:inner.txt")).toBe(1);
});

test("状态变化后文件节点仍可见且不会重复", async () => {
    const app = await setup();
    await app.press("text:folder");
    await app.waitFor("text:inner.txt");

    await app.press("text:触发解压状态");
    expect(app.texts()).toContain("inner.txt");
    expect(app.count("text:inner.txt")).toBe(1);
});

test("右栏不再重复显示解压状态和错误，这些已移到中栏当前解压", async () => {
    const app = await setup();
    await app.press("text:触发校验失败");
    await app.press("text:触发首个文件落盘");
    expect(app.texts().some((text) => text.startsWith("校验中 ⏳ "))).toBe(false);
    expect(app.texts().some((text) => text.startsWith("解压中 ⏳ "))).toBe(false);
    expect(app.texts()).not.toContain("Unzipping: inner.txt");
    expect(app.texts()).not.toContain("7z t 校验失败：Wrong password?");
});
