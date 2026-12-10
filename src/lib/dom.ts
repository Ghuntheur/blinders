// The only module that knows GitHub's markup. When GitHub changes it, look here.

export interface FileEntry {
  path: string;
  viewed: boolean;
  toggle(): void;
}

/** New "Files changed" (/changes): a toggle button per file header. */
const NEW_TOGGLE = 'button[data-telemetry-action="pull_requests.diff.toggle_viewed"]';
/** Classic "Files changed" (/files). */
const CLASSIC_TOGGLE = "input.js-reviewed-checkbox";

/** Headers wrap the path in bidi marks; a rename reads "old → new". */
export function cleanPath(text: string): string {
  const bare = text.replace(/[‎‏]/g, "").trim();
  return bare.split(" → ").at(-1)!.trim();
}

function newUiEntry(button: HTMLButtonElement): FileEntry | null {
  const diff = button.closest('[id^="diff-"]');
  const labelId = diff?.getAttribute("aria-labelledby");
  const heading = (labelId && document.getElementById(labelId)) || diff?.querySelector("h3");
  const text = heading?.textContent;
  if (!text) return null;
  return {
    path: cleanPath(text),
    viewed: button.getAttribute("aria-pressed") === "true",
    toggle: () => button.click(),
  };
}

function classicEntry(input: HTMLInputElement): FileEntry | null {
  const file = input.closest(".file");
  const path =
    file?.getAttribute("data-tagsearch-path") ??
    file?.querySelector("[data-path]")?.getAttribute("data-path");
  if (!path) return null;
  return { path: cleanPath(path), viewed: input.checked, toggle: () => input.click() };
}

export function findFiles(root: ParentNode = document): FileEntry[] {
  const out: FileEntry[] = [];
  root.querySelectorAll<HTMLButtonElement>(NEW_TOGGLE).forEach((b) => {
    const e = newUiEntry(b);
    if (e) out.push(e);
  });
  root.querySelectorAll<HTMLInputElement>(CLASSIC_TOGGLE).forEach((i) => {
    const e = classicEntry(i);
    if (e) out.push(e);
  });
  return out;
}
