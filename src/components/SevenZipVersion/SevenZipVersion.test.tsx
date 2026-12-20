/**
 * SevenZipVersion 回归测试：覆盖版本显示、更新提示与按钮、未安装 Download。
 * 用同目录的 SevenZipVersion.fixture.tsx 隔离真实 7-Zip 安装状态。
 */
import { expect, open, test } from "nsh/test";

type VersionDto = {
    installed: string;
    latest: string;
    updateAvailable: boolean;
    latestError?: string | null;
};

async function setup(
    check: () => VersionDto,
    download: () => unknown = () => undefined,
) {
    return open("./SevenZipVersion.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.check7zVersion": check,
                "EZip.download7z": download,
            },
        },
    });
}

test("显示已安装版本，无更新时不显示提示", async () => {
    const app = await setup(() => ({
        installed: "26.06",
        latest: "26.06",
        updateAvailable: false,
    }));
    expect(app.texts()).toContain("7-Zip 26.06");
    expect(app.texts()).not.toContain("Update");
});

test("按钮出现与否不改变版本文字位置", async () => {
    const without = await setup(() => ({
        installed: "26.06",
        latest: "26.06",
        updateAvailable: false,
    }));
    const withUpdate = await setup(() => ({
        installed: "24.09",
        latest: "26.06",
        updateAvailable: true,
    }));
    const yWithout = without.layout("id:sevenzip-version")!.y;
    const yWith = withUpdate.layout("id:sevenzip-version")!.y;
    expect(Math.abs(yWithout - yWith)).toBeLessThan(1);
});

test("有更新时显示提示与 Update 按钮，点击触发下载并重新检测", async () => {
    let downloads = 0;
    let checks = 0;
    const app = await setup(
        () => {
            checks += 1;
            return {
                installed: "24.09",
                latest: "26.06",
                updateAvailable: true,
            };
        },
        () => {
            downloads += 1;
        },
    );
    expect(app.texts()).toContain("7-Zip 24.09");
    expect(app.texts()).toContain("Update 26.06");

    const versionRow = app.layout("id:sevenzip-version")!;
    const button = app.layout("id:sevenzip-update")!;
    expect(Math.abs(button.y - versionRow.y)).toBeLessThan(6);
    expect(button.x).toBeGreaterThan(versionRow.x + versionRow.width);
    expect(button.x + button.width).toBeLessThanOrEqual(232);

    await app.press("id:sevenzip-update");
    expect(downloads).toBe(1);
    expect(checks).toBeGreaterThan(1);
});

test("未安装时显示 Download 按钮，点击触发下载", async () => {
    let downloads = 0;
    const app = await setup(
        () => ({ installed: "", latest: "26.06", updateAvailable: true }),
        () => {
            downloads += 1;
        },
    );
    expect(app.texts()).toContain("7z not found.");
    expect(app.texts()).toContain("Latest: 26.06");

    await app.press("id:sevenzip-download");
    expect(downloads).toBe(1);
});

test("检测抛错时仍显示 Download 按钮", async () => {
    const app = await open("./SevenZipVersion.fixture.tsx", {
        platform: "macos",
        width: 900,
        height: 500,
        modules: {
            "e-zip-native": {
                "EZip.check7zVersion": () => {
                    throw new Error("NotFound7z");
                },
                "EZip.download7z": () => undefined,
            },
        },
    });
    expect(app.texts()).toContain("7z not found.");
    expect(app.texts()).toContain("Download");
});

test("GitHub 不可达时显示红字，即便 debug 强制可更新也不显示 Update", async () => {
    const app = await setup(() => ({
        installed: "24.09",
        latest: "",
        latestError: "无法连接 GitHub，无法检查更新",
        updateAvailable: true,
    }));
    expect(app.texts()).toContain("7-Zip 24.09");
    expect(app.texts()).toContain("无法连接 GitHub，无法检查更新");
    expect(app.texts()).not.toContain("Update");
    expect(app.texts()).not.toContain("Download");
});

test("未安装且 GitHub 不可达时不显示 Download 按钮", async () => {
    const app = await setup(() => ({
        installed: "",
        latest: "",
        latestError: "无法连接 GitHub，无法检查更新",
        updateAvailable: false,
    }));
    expect(app.texts()).toContain("7z not found.");
    expect(app.texts()).toContain("无法连接 GitHub，无法检查更新");
    expect(app.texts()).not.toContain("Download");
});
