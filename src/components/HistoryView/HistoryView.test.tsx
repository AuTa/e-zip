/**
 * 历史视图回归测试：显示完整落地/源包路径，源包仍在时不标注已删除、已删除时标注，
 * 点击用系统文件管理器打开对应目的地，路径不存在时显示错误而非崩溃。
 */
import { expect, open, test } from "nsh/test";

const FIRST_PATH = "/out/folder-a";

let opened: string[] = [];
let fail = false;

async function setup(openFails = false) {
    opened = [];
    fail = openFails;
    return open("./HistoryView.fixture.tsx", {
        width: 700,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.openPath": (path: string) => {
                    opened.push(path);
                    return fail ? Promise.reject(new Error("missing")) : undefined;
                },
            },
        },
    });
}

test("显示完整路径，源包仍在时不写已删除标注", async () => {
    const app = await setup();
    expect(app.texts()).toContain("最近解压");
    expect(app.texts()).toContain("/out/folder-a");
    expect(app.texts()).toContain("来自 /src/sample.7z");
    expect(app.texts()).not.toContain("源文件已删除");
    expect(app.texts()).toContain("2026-01-02 03:04");
});

test("源包已删除时标注源文件已删除", async () => {
    const app = await setup();
    expect(app.texts()).toContain("来自 /src/other.zip · 源文件已删除");
});

test("点击条目用系统文件管理器打开对应落地路径", async () => {
    const app = await setup();
    await app.press(`id:history-item-${FIRST_PATH}`);
    expect(opened).toEqual([FIRST_PATH]);
});

test("路径不存在时显示错误提示而不是崩溃", async () => {
    const app = await setup(true);
    await app.press(`id:history-item-${FIRST_PATH}`);
    expect(app.texts()).toContain("打开失败：路径不存在或已被删除");
});
