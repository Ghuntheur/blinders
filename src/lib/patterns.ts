import picomatch from "picomatch/posix";

export interface PatternError {
  line: string;
  message: string;
}

export interface Matcher {
  /** The first pattern that hides this path, or null. */
  match(path: string): string | null;
  errors: PatternError[];
}

const REGEX_LINE = /^\/(.+)\/([a-z]*)$/;

/** Blank lines and # comments are skipped. */
export function cleanLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

function compileOne(line: string): (path: string) => boolean {
  const re = REGEX_LINE.exec(line);
  if (re) {
    const flags = re[2] ?? "";
    if (/[^dimsuvgy]/.test(flags)) throw new Error(`drapeau inconnu dans « ${flags} »`);
    // g and y make test() stateful: a second call on the same path would fail.
    const regex = new RegExp(re[1]!, flags.replace(/[gy]/g, ""));
    return (path) => regex.test(path);
  }
  // A lone "!x" would mean "everything but x": far too broad to hide files with.
  if (line.startsWith("!")) throw new Error("la négation n'est pas prise en charge");
  return picomatch(line, { dot: true });
}

export function compilePatterns(lines: string[]): Matcher {
  const compiled: { line: string; test: (path: string) => boolean }[] = [];
  const errors: PatternError[] = [];
  for (const line of lines) {
    try {
      compiled.push({ line, test: compileOne(line) });
    } catch (error) {
      errors.push({ line, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return {
    match: (path) => compiled.find((c) => c.test(path))?.line ?? null,
    errors,
  };
}
