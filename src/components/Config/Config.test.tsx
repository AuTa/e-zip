/**
 * Config 回归测试：覆盖 colorScheme 与 theme 写回 config.toml、窗口尺寸变化写回，以及旧配置的默认值补全。
 * 用同目录的 Config.fixture.tsx 隔离真实 config.toml 与系统窗口。
 */
import { expect, open, test } from "nsh/test";

const THEME_TRIGGER = "id:theme-trigger";
const COLOR_SCHEME_TRIGGER = "id:color-scheme-trigger";

let writes: unknown[] = [];

async function setup(loaded: Record<string, unknown>) {
    writes = [];
    return open("./Config.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
        modules: {
            "e-zip-native": {
                "EZip.initConfig": () => ({
                    target: { dir: "", canInput: false },
                    autoDelete: false,
                    passwords: [],
                    colorScheme: "system",
                    theme: "system",
                    window: { width: 0, height: 0 },
                    ...loaded,
                }),
                "EZip.updateConfig": (next: unknown) => {
                    writes.push(next);
                },
            },
        },
    });
}

test("启动时从 config 恢复明暗、主题和窗口尺寸", async () => {
    const app = await setup({
        colorScheme: "dark",
        theme: "shadcn",
        window: { width: 1024, height: 768 },
    });
    expect(app.texts()).toContain("dark");
    expect(app.texts()).toContain("shadcn");
    expect(app.texts()).toContain("1024x768");
});

test("旧配置缺少明暗和主题时使用默认值", async () => {
    const app = await setup({ colorScheme: undefined, theme: undefined, window: undefined });
    expect(app.texts()).toContain("system");
    // system 在 macos 上解析为平台主题 apple
    expect(app.texts()).toContain("apple");
    expect(app.texts()).toContain("0x0");
});

test("明暗切换写回 config", async () => {
    const app = await setup({});
    await app.press(COLOR_SCHEME_TRIGGER);
    await app.press("text:Light");

    expect(app.texts()).toContain("light");
    expect(writes.length).toBeGreaterThan(0);
    expect((writes[writes.length - 1] as { colorScheme: string }).colorScheme).toBe("light");
});

test("主题切换写回 config", async () => {
    const app = await setup({});
    await app.press(THEME_TRIGGER);
    await app.press("text:Material");

    expect(app.texts()).toContain("material");
    expect(writes.length).toBeGreaterThan(0);
    expect((writes[writes.length - 1] as { theme: string }).theme).toBe("material");
});

test("窗口尺寸变化写回 config", async () => {
    const app = await setup({});
    await app.setViewport(1100, 720);

    expect(app.texts()).toContain("1100x720");
    expect(writes.length).toBeGreaterThan(0);
    const last = writes[writes.length - 1] as { window: { width: number; height: number } };
    expect(last.window.width).toBe(1100);
    expect(last.window.height).toBe(720);
});
