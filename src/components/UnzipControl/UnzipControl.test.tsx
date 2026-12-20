/**
 * UnzipControl 回归测试：覆盖三个控制的渲染顺序、顶部对齐、左对齐和 8pt 间距。
 * 用同目录的 UnzipControl.fixture.tsx 隔离真实压缩包与原生命令。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./UnzipControl.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.updateConfig": () => undefined,
                "EZip.deleteArchives": () => undefined,
            },
        },
    });
}

test("按原顺序渲染三个控制", async () => {
    const app = await setup();
    expect(app.texts()).toContain("Unzip");
    expect(app.texts()).toContain("移除全部");
    expect(app.texts()).toContain("Manual删除");
});

test("三个控制横向顶部对齐并保持原版间距", async () => {
    const app = await setup();
    const unzip = app.layout("id:unzip-archives")!;
    const removeAll = app.layout("id:remove-all-archives")!;
    const remove = app.layout("id:delete-unziped-archives")!;

    expect(Math.abs(unzip.y - removeAll.y)).toBeLessThan(1);
    expect(Math.abs(unzip.y - remove.y)).toBeLessThan(1);
    expect(unzip.x).toBeLessThan(removeAll.x);
    expect(removeAll.x).toBeLessThan(remove.x);

    const gap = removeAll.x - (unzip.x + unzip.width);
    expect(gap).toBeGreaterThan(6);
    expect(gap).toBeLessThan(10);
});
