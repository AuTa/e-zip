/**
 * App 布局回归测试：覆盖主区单层网格、标题栏主题选择器与侧栏折叠按钮，以及 lg 断点的三列/三行切换。
 * 宽窗口用 1280，窄窗口用 900；两者都高于 sidebar 的 768 自动折叠阈值。
 */
import { expect, open, test } from "nsh/test";

async function setup(width: number) {
    return open("./App.tsx", { width, height: 700 });
}

test("渲染设置区、侧栏标题和压缩内容", async () => {
    const app = await setup(900);
    expect(app.texts()).toContain("e-zip");
    expect(app.texts()).toContain("解压路径");
    expect(app.texts()).toContain("密码列表");
    expect(app.texts()).toContain("压缩内容");
});

test("折叠按钮与主题选择器同在标题栏，边栏顶部留出系统控件高度", async () => {
    const app = await setup(900);
    const trigger = app.layout("id:sidebar-trigger")!;
    const theme = app.layout("id:theme-trigger")!;
    const colorScheme = app.layout("id:color-scheme-trigger")!;
    const sidebar = app.layout("id:app-sidebar")!;
    const header = app.layout("id:sidebar-header")!;
    const root = app.layout("id:app-root")!;

    expect(trigger.x).toBeLessThan(theme.x);
    expect(theme.x).toBeLessThan(colorScheme.x);
    expect(Math.abs(trigger.y - theme.y)).toBeLessThan(2);
    expect(trigger.x).toBeGreaterThan(sidebar.x + sidebar.width);
    expect(Math.abs(header.y - (root.y + 40))).toBeLessThan(2);
    expect(Math.abs(header.height - 40)).toBeLessThan(2);
});

test("宽窗口按 2fr / auto / 3fr 三列排列", async () => {
    const app = await setup(1280);
    const settings = app.layout("id:app-settings")!;
    const separator = app.layout("id:app-separator")!;
    const archive = app.layout("id:app-archive")!;

    expect(settings.x).toBeLessThan(separator.x);
    expect(separator.x).toBeLessThan(archive.x);
    expect(Math.abs(settings.y - archive.y)).toBeLessThan(2);
    expect(archive.width).toBeGreaterThan(settings.width);
});

test("概览卡片顶部与压缩内容列表框顶部齐平", async () => {
    const app = await setup(1280);
    const cardRow = app.layout("id:unzip-overview")!;
    const list = app.layout("id:archive-list")!;

    expect(Math.abs(cardRow.y - list.y)).toBeLessThan(2);
});

test("压缩内容区域填满分配到的空间", async () => {
    const app = await setup(1280);
    const archive = app.layout("id:app-archive")!;
    const root = app.layout("id:archive-contents-root")!;
    const list = app.layout("id:archive-list")!;
    const scroll = app.layout("id:archive-list-scroll")!;

    expect(Math.abs(root.x - archive.x)).toBeLessThan(1);
    expect(Math.abs(root.y - archive.y)).toBeLessThan(1);
    expect(Math.abs(root.width - archive.width)).toBeLessThan(1);
    expect(Math.abs(root.height - archive.height)).toBeLessThan(1);
    expect(scroll.width).toBeGreaterThan(list.width - 20);
    expect(scroll.height).toBeGreaterThan(list.height - 20);
});

test("窄窗口按设置 / 分隔 / 压缩内容三行堆叠", async () => {
    const app = await setup(900);
    const settings = app.layout("id:app-settings")!;
    const separator = app.layout("id:app-separator")!;
    const archive = app.layout("id:app-archive")!;

    expect(settings.y).toBeLessThan(separator.y);
    expect(separator.y).toBeLessThan(archive.y);
    expect(Math.abs(settings.x - archive.x)).toBeLessThan(2);
});
