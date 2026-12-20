/**
 * TargetDir 回归测试：覆盖初始只读状态、编辑切换持久化、清空、手动输入和目录选择。
 * 用同目录的 TargetDir.fixture.tsx 隔离真实 config 与系统目录选择框。
 */
import { expect, open, test } from "nsh/test";

const INPUT = "id:target-dir-input";
const CLEAR = "id:target-dir-clear";
const TOGGLE = "id:target-dir-toggle";
const PICK = "id:target-dir-pick";

async function setup() {
    return open("./TargetDir.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.updateConfig": () => undefined,
                "EZip.pickTargetDir": () => "/tmp/picked",
            },
        },
    });
}

test("初始显示 config 中的路径和只读状态", async () => {
    const app = await setup();
    expect(app.value(INPUT)).toBe("/tmp/initial");
    expect(app.texts()).toContain("false");
});

test("切换编辑状态会写回 config 并允许输入", async () => {
    const app = await setup();
    await app.press(TOGGLE);

    expect(app.texts()).toContain("true");

    await app.clear(INPUT);
    await app.type(INPUT, "/tmp/typed");
    expect(app.texts()).toContain("/tmp/typed");
});

test("清空按钮会清空 config 中的路径", async () => {
    const app = await setup();
    await app.press(CLEAR);

    expect(app.texts()).toContain("(empty)");
    expect(app.value(INPUT)).toBe("");
});

test("选择按钮使用原生目录结果更新路径", async () => {
    const app = await setup();
    await app.press(PICK);

    expect(app.texts()).toContain("/tmp/picked");
    expect(app.value(INPUT)).toBe("/tmp/picked");
});
