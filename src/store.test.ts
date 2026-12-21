import { expect, test } from "nsh/test";

import { appendUnzipHistory, MAX_HISTORY, unzipHistory } from "./store";

test("追加历史时最新在前，同一目的地只留一条", () => {
    unzipHistory.set([]);
    appendUnzipHistory("/out/a", "/src/one.7z", true);
    appendUnzipHistory("/out/b", "/src/two.7z", false);
    appendUnzipHistory("/out/a", "/src/three.7z", true);

    const entries = unzipHistory();
    expect(entries.length).toBe(2);
    expect(entries[0]?.destination).toBe("/out/a");
    expect(entries[0]?.sourceArchive).toBe("/src/three.7z");
    expect(entries[0]?.sourceExists).toBe(true);
    expect(entries[1]?.destination).toBe("/out/b");
    expect(entries[1]?.sourceExists).toBe(false);
});

test("历史最多保留 MAX_HISTORY 条", () => {
    unzipHistory.set([]);
    for (let i = 0; i < MAX_HISTORY + 5; i += 1) {
        appendUnzipHistory(`/out/${i}`, "/src/many.7z", true);
    }
    expect(unzipHistory().length).toBe(MAX_HISTORY);
    expect(unzipHistory()[0]?.destination).toBe(`/out/${MAX_HISTORY + 4}`);
});
