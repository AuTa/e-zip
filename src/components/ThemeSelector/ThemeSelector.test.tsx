/**
 * ThemeSelector（设计主题）回归测试：五个设计主题可逐个选择，触发器显示对应主题。
 * 用同目录的 ThemeSelector.fixture.tsx 隔离完整 App 的原生依赖。
 */
import { expect, open, test } from "nsh/test";

const TRIGGER = "id:theme-trigger";

async function setup() {
    return open("./ThemeSelector.fixture.tsx", {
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

test("默认显示平台主题 Apple", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Apple");
});

test("可切换到五个主题且不回退", async () => {
    const app = await setup();
    for (const label of ["NSH Gallery", "shadcn/ui", "Apple", "Material", "WinUI 3"]) {
        await app.press(TRIGGER);
        await app.press(`text:${label}`);
        expect(app.texts()).toContain(label);
    }
});
