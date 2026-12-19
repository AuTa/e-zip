import { expect, open, test } from "nsh/test";

test("shows the e-zip settings and empty archive list", async () => {
  const app = await open("./App.tsx");
  const texts = app.texts();
  expect(texts).toContain("Welcome to E-Zip");
  expect(texts).toContain("解压路径");
  expect(texts).toContain("密码列表");
});
