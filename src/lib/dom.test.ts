// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanPath, findFiles } from "./dom";

// Trimmed from a real /changes page.
const newUi = (path: string, n: number, { viewed = false, collapsed = false } = {}) => `
  <div id="diff-${n}" role="region" aria-labelledby="heading-${n}">
    <div data-diff-header-wrapper="true">
      <button data-telemetry-action="shared.file_header.${collapsed ? "expand" : "collapse"}"></button>
      <h3 id="heading-${n}"><a href="#diff-${n}"><code>‎<!-- -->${path}<!-- -->‎</code></a></h3>
      <button data-telemetry-action="shared.diff.toggle_expanded_lines"></button>
      <button data-telemetry-action="pull_requests.diff.toggle_viewed" aria-pressed="${viewed}">Viewed</button>
    </div>
  </div>`;

const classic = (path: string, { viewed = false, collapsed = false } = {}) => `
  <div class="file" data-tagsearch-path="${path}">
    <button class="js-details-target" aria-expanded="${!collapsed}"></button>
    <input type="checkbox" class="js-reviewed-checkbox" ${viewed ? "checked" : ""} />
  </div>`;

const states = () => findFiles().map((f) => [f.path, f.viewed?.on, f.collapsed?.on]);

describe("findFiles", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("reads the new Files changed view", () => {
    document.body.innerHTML =
      newUi("src/__integration__/a.test.ts", 1) + newUi("src/b.ts", 2, { viewed: true, collapsed: true });
    expect(states()).toEqual([
      ["src/__integration__/a.test.ts", false, false],
      ["src/b.ts", true, true],
    ]);
  });

  it("clicks the right buttons", () => {
    document.body.innerHTML = newUi("a.ts", 1);
    const [collapse, , viewed] = [...document.querySelectorAll("button")];
    const clicks: string[] = [];
    collapse!.addEventListener("click", () => clicks.push("collapse"));
    viewed!.addEventListener("click", () => clicks.push("viewed"));
    const file = findFiles()[0]!;
    file.collapsed!.click();
    file.viewed!.click();
    expect(clicks).toEqual(["collapse", "viewed"]);
  });

  it("reads the classic view", () => {
    document.body.innerHTML = classic("it/a.ts", { viewed: true }) + classic("it/b.ts", { collapsed: true });
    expect(states()).toEqual([
      ["it/a.ts", true, false],
      ["it/b.ts", false, true],
    ]);
  });

  it("skips a region without a path, and tolerates missing controls", () => {
    document.body.innerHTML =
      '<div id="diff-1" aria-labelledby="nope"></div>' +
      '<div id="diff-2" aria-labelledby="h2"><h3 id="h2">a.ts</h3></div>';
    expect(states()).toEqual([["a.ts", undefined, undefined]]);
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
