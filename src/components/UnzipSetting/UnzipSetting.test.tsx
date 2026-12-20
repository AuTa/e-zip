/**
 * UnzipSetting 回归测试：覆盖 TargetDir / Password 的渲染顺序、纵向拉伸、最小宽度和 8pt 间距。
 * 用同目录的 UnzipSetting.fixture.tsx 复现 App 中的固定宽度容器。
 */
import { expect, open, test } from "nsh/test";

async function setup() {
    return open("./UnzipSetting.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 600,
    });
}

test("按原布局渲染路径设置和密码设置", async () => {
    const app = await setup();
    expect(app.texts()).toContain("解压路径");
    expect(app.texts()).toContain("密码列表");
});

test("两段设置纵向拉伸并保持原版间距", async () => {
    const app = await setup();
    const target = app.layout("id:target-dir-row")!;
    const password = app.layout("id:password-row")!;

    expect(target.y).toBeLessThan(password.y);
    expect(Math.abs(target.x - password.x)).toBeLessThan(1);
    expect(Math.abs(target.width - password.width)).toBeLessThan(1);
    expect(target.width).toBeGreaterThanOrEqual(320);

    const gap = password.y - (target.y + target.height);
    expect(gap).toBeGreaterThan(6);
    expect(gap).toBeLessThan(10);
});

test("标签独占一行，输入框占中段，操作按钮在输入框内且动作按钮居右", async () => {
    const app = await setup();

    const dirLabel = app.layout("id:target-dir-label")!;
    const dirInput = app.layout("id:target-dir-input")!;
    const dirClear = app.layout("id:target-dir-clear")!;
    const dirPick = app.layout("id:target-dir-pick")!;

    expect(dirLabel.y + dirLabel.height).toBeLessThan(dirInput.y);
    expect(dirInput.width).toBeGreaterThan(180);
    expect(dirClear.x).toBeGreaterThan(dirInput.x);
    expect(dirClear.x + dirClear.width).toBeLessThan(dirInput.x + dirInput.width);
    expect(dirPick.x).toBeGreaterThan(dirInput.x + dirInput.width);
    expect(Math.abs(dirPick.y - dirInput.y)).toBeLessThan(2);

    const passwordLabel = app.layout("id:password-label")!;
    const passwordInput = app.layout("id:password-input")!;
    const passwordField = app.layout("id:password-field")!;
    const passwordDelete = app.layout("id:password-delete")!;
    const passwordAdd = app.layout("id:password-add")!;

    expect(passwordLabel.y + passwordLabel.height).toBeLessThan(passwordInput.y);
    expect(passwordInput.width).toBeGreaterThan(180);
    expect(passwordDelete.x).toBeGreaterThan(passwordField.x);
    expect(passwordDelete.x + passwordDelete.width).toBeLessThan(passwordField.x + passwordField.width);
    expect(passwordAdd.x).toBeGreaterThan(passwordField.x + passwordField.width);
    expect(Math.abs(passwordAdd.y - passwordInput.y)).toBeLessThan(2);
});

test("密码与解压路径的输入框同宽同高", async () => {
    const app = await setup();
    const dirField = app.layout("id:target-dir-field")!;
    const passwordField = app.layout("id:password-field")!;

    // Combobox 的 input 在 field 边框内，比外层容器矮 2px；视觉边界要看 field。
    expect(dirField.width).toBe(passwordField.width);
    expect(dirField.height).toBe(passwordField.height);
});

test("两排图标左右对齐", async () => {
    const app = await setup();
    const clear = app.layout("id:target-dir-clear")!;
    const toggle = app.layout("id:target-dir-toggle")!;
    const del = app.layout("id:password-delete")!;
    const trigger = app.layout("id:password-trigger")!;

    expect(Math.abs(clear.x - del.x)).toBeLessThan(1);
    expect(Math.abs(toggle.x - trigger.x)).toBeLessThan(2);
});

test("两组图标按钮纵向对齐且都在输入框内", async () => {
    const app = await setup();
    const trigger = app.layout("id:password-trigger")!;
    const del = app.layout("id:password-delete")!;
    const clear = app.layout("id:target-dir-clear")!;
    const toggle = app.layout("id:target-dir-toggle")!;
    const dirInput = app.layout("id:target-dir-input")!;
    const passwordField = app.layout("id:password-field")!;

    expect(Math.abs(trigger.y - del.y)).toBeLessThan(1);
    expect(Math.abs(clear.y - toggle.y)).toBeLessThan(1);
    expect(del.x).toBeGreaterThan(passwordField.x);
    expect(clear.x).toBeGreaterThan(dirInput.x);
});
