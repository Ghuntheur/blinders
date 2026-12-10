// The only module that knows GitHub's markup. When GitHub changes it, look here.

/** A two-state control in a file header: `on` = viewed, or collapsed. */
export interface Control {
  on: boolean;
  click(): void;
}

export interface FileEntry {
  path: string;
  viewed: Control | null;
  collapsed: Control | null;
}

// New "Files changed" (/changes): one region per file, labelled by its heading.
const NEW_FILE = '[id^="diff-"][aria-labelledby]';
const NEW_VIEWED = 'button[data-telemetry-action="pull_requests.diff.toggle_viewed"]';
/** Its action reads "…collapse" while expanded, "…expand" once collapsed. */
const NEW_COLLAPSE = 'button[data-telemetry-action^="shared.file_header."]';

// Classic "Files changed" (/files).
const CLASSIC_FILE = ".file[data-tagsearch-path]";
const CLASSIC_VIEWED = "input.js-reviewed-checkbox";
const CLASSIC_COLLAPSE = "button.js-details-target[aria-expanded]";

/** Headers wrap the path in bidi marks; a rename reads "old → new". */
export function cleanPath(text: string): string {
  const bare = text.replace(/[‎‏]/g, "").trim();
  return bare.split(" → ").at(-1)!.trim();
}

function control(el: HTMLElement | null, on: (el: HTMLElement) => boolean): Control | null {
  return el ? { on: on(el), click: () => el.click() } : null;
}

function newUiEntry(file: Element): FileEntry | null {
  const heading = document.getElementById(file.getAttribute("aria-labelledby")!) ?? file.querySelector("h3");
  const text = heading?.textContent;
  if (!text?.trim()) return null;
  return {
    path: cleanPath(text),
    viewed: control(file.querySelector<HTMLElement>(NEW_VIEWED), (b) => b.getAttribute("aria-pressed") === "true"),
    collapsed: control(file.querySelector<HTMLElement>(NEW_COLLAPSE), (b) =>
      b.getAttribute("data-telemetry-action")!.endsWith(".expand"),
    ),
  };
}

function classicEntry(file: Element): FileEntry {
  return {
    path: cleanPath(file.getAttribute("data-tagsearch-path")!),
    viewed: control(file.querySelector<HTMLInputElement>(CLASSIC_VIEWED), (i) => (i as HTMLInputElement).checked),
    collapsed: control(file.querySelector<HTMLElement>(CLASSIC_COLLAPSE), (b) =>
      b.getAttribute("aria-expanded") === "false",
    ),
  };
}

export function findFiles(root: ParentNode = document): FileEntry[] {
  const out: FileEntry[] = [];
  root.querySelectorAll(NEW_FILE).forEach((f) => {
    const e = newUiEntry(f);
    if (e) out.push(e);
  });
  root.querySelectorAll(CLASSIC_FILE).forEach((f) => out.push(classicEntry(f)));
  return out;
}
