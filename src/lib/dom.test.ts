// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanPath, findFiles } from "./dom";

// Trimmed from a real /changes page.
const newUi = (path: string, pressed: boolean, n: number) => `
  <div id="diff-${n}" aria-labelledby="heading-${n}">
    <div data-diff-header-wrapper="true">
      <h3 id="heading-${n}"><a href="#diff-${n}"><code>‎<!-- -->${path}<!-- -->‎</code></a></h3>
      <button data-telemetry-action="pull_requests.diff.toggle_viewed" aria-pressed="${pressed}">Viewed</button>
    </div>
  </div>`;

const classic = (path: string, checked: boolean) => `
  <div class="file" data-tagsearch-path="${path}">
    <input type="checkbox" class="js-reviewed-checkbox" ${checked ? "checked" : ""} />
  </div>`;

describe("findFiles", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("reads the new Files changed view", () => {
    document.body.innerHTML =
      newUi("src/__integration__/a.test.ts", false, 1) + newUi("src/b.ts", true, 2);
    const files = findFiles();
    expect(files.map((f) => [f.path, f.viewed])).toEqual([
      ["src/__integration__/a.test.ts", false],
      ["src/b.ts", true],
    ]);
  });

  it("toggles through the button", () => {
    document.body.innerHTML = newUi("a.ts", false, 1);
    const button = document.querySelector("button")!;
    const click = vi.fn();
    button.addEventListener("click", click);
    findFiles()[0]!.toggle();
    expect(click).toHaveBeenCalledOnce();
  });

  it("reads the classic view", () => {
    document.body.innerHTML = classic("it/a.ts", true);
    expect(findFiles().map((f) => [f.path, f.viewed])).toEqual([["it/a.ts", true]]);
  });

  it("skips a header without a path", () => {
    document.body.innerHTML =
      '<div id="diff-1"><button data-telemetry-action="pull_requests.diff.toggle_viewed"></button></div>';
    expect(findFiles()).toEqual([]);
  });
});

describe("cleanPath", () => {
  it("strips the bidi marks", () => {
    expect(cleanPath("‎src/a.ts‎")).toBe("src/a.ts");
  });

  it("keeps the new name of a rename", () => {
    expect(cleanPath("old/a.ts → new/a.ts")).toBe("new/a.ts");
  });
});
