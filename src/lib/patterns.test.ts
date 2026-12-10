import { describe, expect, it } from "vitest";
import { cleanLines, compilePatterns } from "./patterns";

const hides = (patterns: string[], path: string) => compilePatterns(patterns).match(path);

describe("compilePatterns", () => {
  it("hides the integration tests by default glob, at any depth", () => {
    const p = ["**/__integration__/**"];
    expect(hides(p, "src/features/proxies/__integration__/ProxyCreate.test.ts")).toBe(p[0]);
    expect(hides(p, "src/features/proxies/__integration__/__screenshots__/a.png")).toBe(p[0]);
    expect(hides(p, "__integration__/root.test.ts")).toBe(p[0]);
    expect(hides(p, "src/features/proxies/ProxyCreate.vue")).toBeNull();
  });

  it("matches dotfiles and dot-folders", () => {
    expect(hides(["**/*.lock"], ".github/x/yarn.lock")).toBe("**/*.lock");
  });

  it("reads /…/ as a regex, and ignores the stateful flags", () => {
    const m = compilePatterns(["/\\.snap$/g"]);
    expect(m.errors).toEqual([]);
    expect(m.match("a/b.snap")).toBe("/\\.snap$/g");
    expect(m.match("a/b.snap")).toBe("/\\.snap$/g");
  });

  it("honours the i flag", () => {
    expect(hides(["/readme/i"], "README.md")).toBe("/readme/i");
    expect(hides(["/readme/"], "README.md")).toBeNull();
  });

  it("reports a broken regex and keeps the others", () => {
    const m = compilePatterns(["/(/", "*.md"]);
    expect(m.errors.map((e) => e.line)).toEqual(["/(/"]);
    expect(m.match("a.md")).toBe("*.md");
  });

  it("refuses negation, which would hide everything else", () => {
    const m = compilePatterns(["!src/**"]);
    expect(m.errors).toHaveLength(1);
    expect(m.match("docs/a.md")).toBeNull();
  });

  it("returns the first matching line", () => {
    expect(hides(["**/*.ts", "**/*.test.ts"], "a/b.test.ts")).toBe("**/*.ts");
  });
});

describe("cleanLines", () => {
  it("trims and drops blanks and comments", () => {
    expect(cleanLines("  a/**  \n\n# note\n/b/\n")).toEqual(["a/**", "/b/"]);
  });
});
