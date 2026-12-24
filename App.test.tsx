/**
 * App 布局回归测试：覆盖主区单层网格、标题栏主题选择器与侧栏折叠按钮，以及 @5xl 断点的三列/三行切换。
 * 宽窗口用 1024，窄窗口用 900；两者都高于 sidebar 的 768 自动折叠阈值。
 */
import { expect, open, test } from "nsh/test";

async function setup(width: number, savedTheme = "system") {
    return open("./App.tsx", {
        width,
        height: 700,
        storage: {
            "e-zip-ui": JSON.stringify({ theme: savedTheme, colorScheme: "system", autoDelete: false }),
        },
        modules: {
            "e-zip-native": {
                "EZip.initConfig": () => ({
                    target: { dir: "", canInput: false },
                    passwords: [],
                }),
                "EZip.loadHistory": () => [
                    {
                        destination: "/out/folder-a",
                        sourceArchive: "/src/sample.7z",
                        sourceExists: true,
                        atMs: 0,
                    },
                ],
                "EZip.openPath": () => undefined,
            },
        },
    });
}

test("启动时同步应用已保存的主题", async () => {
    const app = await setup(900, "material");
    expect(app.texts()).toContain("Material");
});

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

test("窄窗口解压路径与密码列表横向并列", async () => {
    const app = await setup(900);
    const dir = app.layout("id:target-dir-row")!;
    const pw = app.layout("id:password-row")!;

    expect(Math.abs(dir.y - pw.y)).toBeLessThan(2);
    expect(dir.x).toBeLessThan(pw.x);
    expect(dir.x + dir.width).toBeLessThanOrEqual(pw.x);
});

test("宽屏断点处中栏内容不越线，输入框与按钮同行", async () => {
    const app = await setup(1024);
    const separator = app.layout("id:app-separator")!;
    const inner = app.layout("id:unzip-setting")!;
    const dirField = app.layout("id:target-dir-field")!;
    const dirPick = app.layout("id:target-dir-pick")!;
    const pwField = app.layout("id:password-field")!;
    const pwAdd = app.layout("id:password-add")!;

    expect(inner.x + inner.width).toBeLessThanOrEqual(separator.x + 1);
    expect(Math.abs(dirField.y - dirPick.y)).toBeLessThan(2);
    expect(Math.abs(pwField.y - pwAdd.y)).toBeLessThan(2);
    expect(dirPick.x + dirPick.width).toBeLessThanOrEqual(separator.x);
    expect(pwAdd.x + pwAdd.width).toBeLessThanOrEqual(separator.x);
});

test("宽屏解压路径与密码列表上下堆叠", async () => {
    const app = await setup(1024);
    const dir = app.layout("id:target-dir-row")!;
    const pw = app.layout("id:password-row")!;

    expect(Math.abs(dir.x - pw.x)).toBeLessThan(2);
    expect(dir.y).toBeLessThan(pw.y);
});

test("侧栏切换视图：历史接管主区，返回解压恢复三块布局", async () => {
    const app = await setup(900);
    expect(app.layout("id:app-content")).not.toBeNull();

    await app.press("id:sidebar-view-history");
    expect(app.layout("id:history-view")).not.toBeNull();
    expect(app.layout("id:app-content")).toBeNull();
    expect(app.texts()).toContain("/out/folder-a");

    await app.press("id:history-back");
    expect(app.layout("id:app-content")).not.toBeNull();
    expect(app.layout("id:history-view")).toBeNull();
});
