import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  // Not ".output": a dot-folder is invisible in the Finder, and this is the one
  // we pick by hand in chrome://extensions.
  outDir: "build",
  // publicDir is relative to the root, not to srcDir.
  publicDir: "src/public",
  modules: ["@wxt-dev/module-vue"],

  // No throwaway profile: the extension needs your real GitHub session.
  webExt: { disabled: true },

  manifest: {
    name: "Blinders",
    description:
      "Des œillères pour la review : les fichiers sans intérêt sont repliés, ou marqués « Viewed », dès l'arrivée sur la PR.",
    permissions: ["storage"],
    // The GraphQL path; the content script declares github.com on its own.
    host_permissions: ["https://api.github.com/*"],
    action: { default_title: "Blinders — réglages" },
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      128: "icons/icon-128.png",
    },
  },
});
