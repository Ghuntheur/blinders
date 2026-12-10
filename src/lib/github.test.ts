import { describe, expect, it, vi } from "vitest";
import { fetchPullRequest, GithubError, markViewed, viewerLogin } from "./github";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sent = (fetchFn: ReturnType<typeof vi.fn>, call = 0) =>
  JSON.parse(fetchFn.mock.calls[call]![1].body) as { query: string; variables: Record<string, unknown> };

const page = (paths: string[], next: string | null) => ({
  data: {
    repository: {
      pullRequest: {
        id: "PR_1",
        files: {
          nodes: paths.map((path) => ({ path, viewerViewedState: "UNVIEWED" })),
          pageInfo: { hasNextPage: next !== null, endCursor: next },
        },
      },
    },
  },
});

const pr = { owner: "o", repo: "r", number: 3 };

describe("fetchPullRequest", () => {
  it("follows the pages", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(reply(page(["a"], "c1")))
      .mockResolvedValueOnce(reply(page(["b"], null)));
    const result = await fetchPullRequest("t", pr, fetchFn);
    expect(result).toEqual({
      id: "PR_1",
      files: [
        { path: "a", state: "UNVIEWED" },
        { path: "b", state: "UNVIEWED" },
      ],
    });
    expect(sent(fetchFn, 1).variables.after).toBe("c1");
    expect(fetchFn.mock.calls[0]![1].headers.Authorization).toBe("Bearer t");
  });

  it("says so when the PR is out of reach", async () => {
    const fetchFn = vi.fn().mockResolvedValue(reply({ data: { repository: null } }));
    await expect(fetchPullRequest("t", pr, fetchFn)).rejects.toThrow(/introuvable/);
  });

  it("surfaces GraphQL errors, such as SSO", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(reply({ errors: [{ message: "Resource protected by SAML enforcement" }] }));
    await expect(fetchPullRequest("t", pr, fetchFn)).rejects.toThrow(/SAML/);
  });

  it("surfaces HTTP errors", async () => {
    const fetchFn = vi.fn().mockResolvedValue(reply({ message: "Bad credentials" }, 401));
    await expect(fetchPullRequest("t", pr, fetchFn)).rejects.toThrow(
      new GithubError("HTTP 401 : Bad credentials"),
    );
  });
});

describe("markViewed", () => {
  it("sends nothing for nothing", async () => {
    const fetchFn = vi.fn();
    await markViewed("t", "PR_1", [], fetchFn);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("batches the mutations as aliases, paths as variables", async () => {
    const fetchFn = vi.fn().mockImplementation(async () => reply({ data: {} }));
    const paths = Array.from({ length: 30 }, (_, i) => `it/f${i}.ts`);
    await markViewed("t", "PR_1", paths, fetchFn);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const first = sent(fetchFn, 0);
    expect(first.query.match(/markFileAsViewed/g)).toHaveLength(25);
    expect(first.variables).toMatchObject({ id: "PR_1", p0: "it/f0.ts", p24: "it/f24.ts" });
    expect(sent(fetchFn, 1).variables).toMatchObject({ p0: "it/f25.ts", p4: "it/f29.ts" });
  });
});

describe("viewerLogin", () => {
  it("returns the login", async () => {
    const fetchFn = vi.fn().mockResolvedValue(reply({ data: { viewer: { login: "me" } } }));
    expect(await viewerLogin("t", fetchFn)).toBe("me");
  });
});
