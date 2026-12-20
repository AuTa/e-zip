/**
 * ArchiveButtons 回归测试：覆盖刷新、单个移除、移除全部、加载态禁用和 Auto/Manual 模式切换。
 * 用同目录的 ArchiveButtons.fixture.tsx 隔离真实删除命令与 config.toml。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./ArchiveButtons.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
        modules: {
            "e-zip-native": {
                "EZip.updateConfig": () => undefined,
                "EZip.deleteArchives": () => undefined,
            },
        },
    });
}

test("刷新和单个移除按钮触发各自回调", async () => {
    const app = await setup();
    await app.press("id:refresh-archive");
    await app.press("id:remove-archive");

    expect(app.texts()).toContain("1");
    expect(app.texts()).toContain("1");
});

test("移除全部按钮逐个回调", async () => {
    const app = await setup();
    await app.press("id:remove-all-archives");

    expect(app.texts()).toContain("/a,/b");
});

test("加载按钮保持禁用", async () => {
    const app = await setup();
    await expect(app.press("id:loading-archive")).rejects.toMatchObject({
        code: "ERR_NSH_TEST_DISABLED",
    });
});

test("下拉菜单可切换 Auto / Manual 模式，按钮文字跟随", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Manual删除");

    await app.press("id:delete-unziped-archives");
    await app.press("text:Auto删除");

    expect(app.texts()).toContain("Auto删除");
});

test("Manual 模式下删除按钮与下拉按钮并排，Auto 模式下删除按钮消失", async () => {
    const app = await setup();
    const now = app.layout("id:delete-archives-now")!;
    const menu = app.layout("id:delete-unziped-archives")!;

    expect(Math.abs(now.y - menu.y)).toBeLessThan(2);
    expect(menu.x).toBeLessThan(now.x);
    expect(now.x).toBeLessThan(menu.x + menu.width + 12);
    expect(Math.abs(now.height - menu.height)).toBeLessThan(1);

    await app.press("id:delete-unziped-archives");
    await app.press("text:Auto删除");
    expect(app.layout("id:delete-archives-now")).toBeNull();
});
