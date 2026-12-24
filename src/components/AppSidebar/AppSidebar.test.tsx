/**
 * AppSidebar 回归测试：覆盖 Header / Content / Footer 三段结构、触发按钮折叠与小屏自动折叠。
 * 用同目录的 AppSidebar.fixture.tsx 隔离真实 SidebarProvider 和 7-Zip 安装状态。
 */
import { expect, open, test } from "nsh/test";
import { colors } from "shadcn-nsh/theme";

import { translucent } from "./index";

async function setup(width: number) {
    return open("./AppSidebar.fixture.tsx", {
        platform: "macos",
        width,
        height: 600,
        modules: {
            "e-zip-native": {
                "EZip.check7zVersion": () => ({
                    installed: "24.09",
                    latest: "26.06",
                    updateAvailable: true,
                }),
                "EZip.download7z": () => undefined,
            },
        },
    });
}

test("展开时显示 header、视图入口和 footer 版本", async () => {
    const app = await setup(900);
    expect(app.texts()).toContain("e-zip");
    expect(app.texts()).toContain("解压");
    expect(app.texts()).toContain("历史");
    expect(app.texts()).toContain("7-Zip 24.09");
    expect(app.layout("id:app-sidebar")?.width).toBe(256);
});

test("触发按钮折叠为 icon 模式", async () => {
    const app = await setup(900);
    await app.press("id:sidebar-trigger");

    expect(app.texts()).not.toContain("e-zip");
    expect(app.texts()).not.toContain("解压");
    expect(app.texts()).not.toContain("历史");
    expect(app.layout("id:app-sidebar")?.width).toBe(72);
});

test("折叠后图标在边栏宽度方向居中", async () => {
    const app = await setup(900);
    await app.press("id:sidebar-trigger");

    const sidebar = app.layout("id:app-sidebar")!;
    const logo = app.layout("id:sidebar-logo")!;
    const sidebarCenter = sidebar.x + sidebar.width / 2;
    const logoCenter = logo.x + logo.width / 2;
    expect(Math.abs(logoCenter - sidebarCenter)).toBeLessThan(2);
});

test("小窗口自动折叠", async () => {
    const app = await setup(700);
    expect(app.texts()).not.toContain("e-zip");
    expect(app.layout("id:app-sidebar")?.width).toBe(72);
});

test("边栏背景色带 alpha 而不是完全不透明", () => {
    const faded = translucent(colors.card, 0.85);
    expect(faded).toMatch(/^#[0-9a-f]{8}$/i);
    expect(faded).not.toBe(colors.card);
});

test("折叠后图标保持原尺寸且不与边栏边缘重叠", async () => {
    const app = await setup(900);
    const before = app.layout("id:sidebar-logo")!;
    await app.press("id:sidebar-trigger");
    const after = app.layout("id:sidebar-logo")!;
    const sidebar = app.layout("id:app-sidebar")!;

    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    expect(after.x).toBeGreaterThanOrEqual(sidebar.x);
    expect(after.x + after.width).toBeLessThanOrEqual(sidebar.x + sidebar.width);
});
