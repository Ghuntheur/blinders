import { defineBackground } from "#imports";
import { browser } from "wxt/browser";
import { fetchPullRequest, markViewed, viewerLogin } from "@/lib/github";
import { compilePatterns } from "@/lib/patterns";
import { planMarks } from "@/lib/plan";
import { prKey } from "@/lib/pr";
import {
  DEFAULT_CONFIG,
  getConfig,
  getHandled,
  getToken,
  setApiError,
  setConfig,
  setHandled,
} from "@/lib/storage";
import type { Message, PrRef, SyncResult, TokenCheck } from "@/lib/types";

/** Moving between tabs of one PR fires several syncs: one API pass is enough. */
const DEDUPE_MS = 15_000;
const recent = new Map<string, { t: number; result: Promise<SyncResult> }>();

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason !== "install") return;
    await setConfig(DEFAULT_CONFIG);
    browser.runtime.openOptionsPage();
  });

  browser.action.onClicked.addListener(() => {
    browser.runtime.openOptionsPage();
  });

  // Chrome cannot read a promise returned from onMessage: return true and call
  // sendResponse, or the channel closes before the answer.
  browser.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
    handle(message).then(sendResponse, (error) => sendResponse({ error: String(error) }));
    return true;
  });
});

function handle(message: Message): Promise<SyncResult | TokenCheck> {
  if (message.type === "testToken") return testToken(message.token);
  const key = prKey(message.pr);
  const hit = recent.get(key);
  if (hit && Date.now() - hit.t < DEDUPE_MS) return hit.result;
  const result = sync(message.pr);
  recent.set(key, { t: Date.now(), result });
  return result;
}

async function sync(pr: PrRef): Promise<SyncResult> {
  const [config, token] = await Promise.all([getConfig(), getToken()]);
  if (!config.enabled || config.action !== "viewed" || !token) return { mode: "dom" };
  try {
    const matcher = compilePatterns(config.patterns);
    const { id, files } = await fetchPullRequest(token, pr);
    const plan = planMarks(files, (p) => matcher.match(p) !== null, await getHandled(pr));
    await markViewed(token, id, plan.toMark);
    await setHandled(pr, plan.handled);
    await setApiError(null);
    return { mode: "api", marked: plan.toMark };
  } catch (error) {
    // Never log the token, only what GitHub said.
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[blinders] API failed, falling back to the page", prKey(pr), message);
    await setApiError(`${prKey(pr)} : ${message}`);
    recent.delete(prKey(pr));
    return { mode: "dom" };
  }
}

async function testToken(token: string): Promise<TokenCheck> {
  try {
    return { ok: true, login: await viewerLogin(token.trim()) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
