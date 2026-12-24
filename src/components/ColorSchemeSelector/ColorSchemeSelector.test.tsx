/**
 * ColorSchemeSelector 回归测试：覆盖默认明暗、逐个切换 Light/Dark/System 与触发器标题。
 * 用同目录的 ColorSchemeSelector.fixture.tsx 隔离完整 App 的原生依赖。
 */
import { expect, open, test } from "nsh/test";

const TRIGGER = "id:color-scheme-trigger";

async function setup() {
    return open("./ColorSchemeSelector.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 400,
        modules: {
            "e-zip-native": {
                "EZip.updateConfig": () => undefined,
            },
        },
    });
}

test("默认显示 System，选中后触发器显示对应明暗", async () => {
    const app = await setup();
    expect(app.texts()).toContain("System");

    await app.press(TRIGGER);
    await app.press("text:Dark");
    expect(app.texts()).toContain("Dark");
});

test("可切换到每个明暗且不回退", async () => {
    const app = await setup();
    for (const title of ["Light", "Dark", "System"]) {
        await app.press(TRIGGER);
        await app.press(`text:${title}`);
        expect(app.texts()).toContain(title);
    }
});
