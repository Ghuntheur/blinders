import { defineContentScript, type ContentScriptContext } from "#imports";
import { browser } from "wxt/browser";
import { findFiles, type Control } from "@/lib/dom";
import { compilePatterns } from "@/lib/patterns";
import { parsePrUrl, prPageKey } from "@/lib/pr";
import { pagePass, RETRY_MS, type PageState } from "@/lib/plan";
import { getConfig, getHandled, setHandled } from "@/lib/storage";
import type { Message, PrRef, SyncResult } from "@/lib/types";

export default defineContentScript({
  matches: ["https://github.com/*"],
  runAt: "document_idle",
  main(ctx) {
    let current: { key: string; stop: () => void } | null = null;

    const follow = (url: string) => {
      const pr = parsePrUrl(url);
      // Per tab of the PR: coming back to the files re-renders them unfolded.
      const key = pr ? prPageKey(url) : null;
      if (key === current?.key) return;
      current?.stop();
      current = pr && key ? { key, stop: watch(ctx, pr) } : null;
    };

    follow(location.href);
    ctx.addEventListener(window, "wxt:locationchange", ({ newUrl }) => follow(newUrl.href));
    ctx.onInvalidated(() => current?.stop());
  },
});

/** Keeps the page in line with the patterns while this PR is open. Returns a stop. */
function watch(ctx: ContentScriptContext, pr: PrRef): () => void {
  let stopped = false;
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  (async () => {
    const config = await getConfig();
    if (!config.enabled || stopped) return;
    const matcher = compilePatterns(config.patterns);

    const viewed = config.action === "viewed";
    let result: SyncResult = { mode: "dom" };
    if (viewed) {
      try {
        result = await browser.runtime.sendMessage({ type: "sync", pr } satisfies Message);
      } catch (error) {
        console.warn("[blinders] background unreachable, page only", String(error));
      }
    }
    if (stopped) return;

    const state: PageState = {
      // api: GitHub is already up to date, the rendered page may not be.
      pending: result.mode === "api" ? new Set(result.marked) : null,
      // Viewed is stored by GitHub, so remembered per PR. Collapsing lives in this page only.
      handled: viewed ? await getHandled(pr) : new Set(),
      attempts: new Map(),
    };

    const pass = () => {
      if (stopped) return;
      const controls = new Map<string, Control>();
      for (const f of findFiles()) {
        const c = viewed ? f.viewed : f.collapsed;
        if (c) controls.set(f.path, c);
      }
      const files = [...controls].map(([path, c]) => ({ path, done: c.on }));
      const out = pagePass(files, (p) => matcher.match(p) !== null, state, Date.now());
      for (const path of out.click) controls.get(path)!.click();
      if (viewed && out.handledChanged) void setHandled(pr, state.handled);
      // A click on a button not yet hydrated changes nothing, so no mutation wakes us.
      if (out.retry) schedule(RETRY_MS + 50);
    };
    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(pass, ms);
    };

    pass();
    // Diffs load progressively: catch the files as they appear.
    observer = new MutationObserver(() => schedule(250));
    observer.observe(document.documentElement, { childList: true, subtree: true });
  })().catch((error) => console.warn("[blinders]", String(error)));

  const stop = () => {
    stopped = true;
    observer?.disconnect();
    clearTimeout(timer);
  };
  ctx.onInvalidated(stop);
  return stop;
}
