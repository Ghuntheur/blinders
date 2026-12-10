import { describe, expect, it } from "vitest";
import { parsePrUrl, prKey, prPageKey } from "./pr";

describe("parsePrUrl", () => {
  it.each([
    "https://github.com/evertrust/stream/pull/42",
    "https://github.com/evertrust/stream/pull/42/files",
    "https://github.com/evertrust/stream/pull/42/changes?w=1#diff-abc",
  ])("reads %s", (url) => {
    expect(parsePrUrl(url)).toEqual({ owner: "evertrust", repo: "stream", number: 42 });
  });

  it.each([
    "https://github.com/evertrust/stream/pulls",
    "https://github.com/evertrust/stream/pull/42x",
    "https://gist.github.com/evertrust/stream/pull/42",
    "not a url",
  ])("ignores %s", (url) => {
    expect(parsePrUrl(url)).toBeNull();
  });
});

describe("prKey", () => {
  it("is case-insensitive on owner and repo", () => {
    expect(prKey({ owner: "EverTrust", repo: "Stream", number: 7 })).toBe("evertrust/stream#7");
  });
});

describe("prPageKey", () => {
  it("tells the tabs of a PR apart, not their query or hash", () => {
    const base = "https://github.com/o/r/pull/4";
    expect(prPageKey(base)).toBe("o/r#4/");
    expect(prPageKey(`${base}/changes?w=1#diff-a`)).toBe("o/r#4/changes");
    expect(prPageKey(`${base}/changes/`)).toBe("o/r#4/changes");
    expect(prPageKey("https://github.com/o/r")).toBeNull();
  });
});
