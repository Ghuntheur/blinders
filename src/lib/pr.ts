import type { PrRef } from "./types";

const PR_PATH = /^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/|$)/;

/** Any page of a pull request on github.com: conversation, commits, files. */
export function parsePrUrl(url: string): PrRef | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.hostname !== "github.com") return null;
  const m = PR_PATH.exec(u.pathname);
  if (!m) return null;
  return { owner: m[1]!, repo: m[2]!, number: Number(m[3]) };
}

export function prKey(pr: PrRef): string {
  return `${pr.owner}/${pr.repo}#${pr.number}`.toLowerCase();
}

/** One key per tab of a PR ("…#42/changes"); query and hash don't count. */
export function prPageKey(url: string): string | null {
  const pr = parsePrUrl(url);
  if (!pr) return null;
  const tab = new URL(url).pathname.replace(PR_PATH, "").replace(/\/$/, "");
  return `${prKey(pr)}/${tab}`;
}
