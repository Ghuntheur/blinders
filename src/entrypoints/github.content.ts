import { defineContentScript, type ContentScriptContext } from "#imports";
import { browser } from "wxt/browser";
import { findFiles } from "@/lib/dom";
import { compilePatterns } from "@/lib/patterns";
import { parsePrUrl, prKey } from "@/lib/pr";
import { getConfig, getHandled, setHandled } from "@/lib/storage";
import type { Message, PrRef, SyncResult } from "@/lib/types";

export default defineContentScript({
  matches: ["https://github.com/*"],
  runAt: "document_idle",
  main(ctx) {
    let current: { key: string; stop: () => void } | null = null;

    const follow = (url: string) => {
      const pr = parsePrUrl(url);
      const key = pr ? prKey(pr) : null;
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

    let result: SyncResult = { mode: "dom" };
    try {
      result = await browser.runtime.sendMessage({ type: "sync", pr } satisfies Message);
    } catch (error) {
      console.warn("[blinders] background unreachable, page only", String(error));
    }
    if (stopped) return;

    // api: GitHub is already up to date, the rendered page may not be.
    const pending = new Set(result.mode === "api" ? result.marked : []);
    const handled = await getHandled(pr);

    const pass = () => {
      let changed = false;
      for (const file of findFiles()) {
        if (matcher.match(file.path) === null) continue;
        if (result.mode === "api") {
          if (pending.delete(file.path) && !file.viewed) file.toggle();
          continue;
        }
        if (handled.has(file.path)) continue;
        handled.add(file.path);
        changed = true;
        if (!file.viewed) file.toggle();
      }
      if (changed) void setHandled(pr, handled);
    };

    pass();
    // Diffs load progressively: catch the files as they appear.
    observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(pass, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  })().catch((error) => console.warn("[blinders]", String(error)));

  const stop = () => {
    stopped = true;
    observer?.disconnect();
    clearTimeout(timer);
  };
  ctx.onInvalidated(stop);
  return stop;
}
