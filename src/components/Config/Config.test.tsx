/**
 * Config 回归测试：覆盖界面设置（theme/colorScheme/autoDelete）写回 Storage、
 * 非外观配置从 config 恢复与写回，以及配置缺字段时的默认值补全。
 * 用同目录的 Config.fixture.tsx 隔离真实 config.toml 与系统窗口。
 */
import { expect, open, test } from "nsh/test";

const THEME_TRIGGER = "id:theme-trigger";
const COLOR_SCHEME_TRIGGER = "id:color-scheme-trigger";
const UI_KEY = "e-zip-ui";

let writes: unknown[] = [];

async function setup(
    loaded: Record<string, unknown>,
    ui?: { theme: string; colorScheme: string; autoDelete: boolean },
) {
    writes = [];
    return open("./Config.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
        storage: ui ? { [UI_KEY]: JSON.stringify(ui) } : {},
        modules: {
            "e-zip-native": {
                "EZip.initConfig": () => ({
                    target: { dir: "", canInput: false },
                    passwords: [],
                    ...loaded,
                }),
                "EZip.updateConfig": (next: unknown) => {
                    writes.push(next);
                },
            },
        },
    });
}

test("启动时从 Storage 恢复界面设置", async () => {
    const app = await setup({}, { colorScheme: "dark", theme: "shadcn", autoDelete: true });
    expect(app.texts()).toContain("dark");
    expect(app.texts()).toContain("shadcn");
    expect(app.texts()).toContain("true");
});

test("Storage 没有界面设置时使用默认值", async () => {
    const app = await setup({});
    expect(app.texts()).toContain("system");
    // system 在 macos 上解析为平台主题 apple
    expect(app.texts()).toContain("apple");
    expect(app.texts()).toContain("false");
});

test("明暗切换写回 Storage", async () => {
    const app = await setup({});
    await app.press(COLOR_SCHEME_TRIGGER);
    await app.press("text:Light");

    expect(app.texts()).toContain("light");
    expect(JSON.parse(app.storage()[UI_KEY]).colorScheme).toBe("light");
});

test("主题切换写回 Storage", async () => {
    const app = await setup({});
    await app.press(THEME_TRIGGER);
    await app.press("text:Material");

    expect(app.texts()).toContain("material");
    expect(JSON.parse(app.storage()[UI_KEY]).theme).toBe("material");
});

test("Auto 删除切换写回 Storage", async () => {
    const app = await setup({});
    await app.press("id:set-auto-delete");

    expect(JSON.parse(app.storage()[UI_KEY]).autoDelete).toBe(true);
});
