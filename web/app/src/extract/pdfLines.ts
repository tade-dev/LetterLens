/**
 * Turns a PDF.js text layer into plain text.
 * `hasEOL` ends a line. A shift in y does the same when a file omits that flag.
 * The caller separates pages with a blank line.
 */

/** Same baseline, allowing a point or two of jitter. A new line is much further. */
const SAME_LINE_Y = 2;
/** A gap wider than this, with no space already in the text, gets one space. */
const SPACE_GAP = 1;
/**
 * A scan comes back empty, or with a lone mark such as a page number.
 * Three non-whitespace characters is enough to keep a short real line.
 */
const MIN_READABLE_CHARS = 3;

export const PDF_NO_TEXT_MESSAGE =
  "This PDF has no readable text (it may be a scan). Try a text-based PDF or paste the text.";

export const PDF_PASSWORD_MESSAGE =
  "This PDF is password-protected. Remove the password, or paste the text.";

export const PDF_DAMAGED_MESSAGE =
  "That PDF could not be read. It may be damaged. Try another file, or paste the text.";

interface PdfTextRun {
  str: string;
  transform?: readonly number[];
  hasEOL: boolean;
  width?: number;
}

export function joinPdfTextItems(items: readonly unknown[]): string {
  const lines: string[] = [];
  let line = "";
  let lastY: number | undefined;
  let lastEndX: number | undefined;

  const flush = () => {
    const trimmed = line.replace(/[ \t]+$/g, "");
    if (trimmed.length > 0) lines.push(trimmed);
    line = "";
    lastEndX = undefined;
  };

  for (const item of items) {
    const run = textRun(item);
    if (!run || run.str.length === 0) {
      if (run?.hasEOL) flush();
      continue;
    }
    const y = coord(run.transform, 5);
    const x = coord(run.transform, 4);
    if (
      line.length > 0 &&
      lastY !== undefined &&
      y !== undefined &&
      Math.abs(y - lastY) > SAME_LINE_Y
    ) {
      flush();
    }
    line = appendRun(line, run.str, x, lastEndX);
    if (y !== undefined) lastY = y;
    if (x !== undefined) lastEndX = x + (run.width ?? 0);
    if (run.hasEOL) flush();
  }
  if (line.length > 0) flush();
  return lines.join("\n");
}

/** Drops blank pages and leaves one blank line between the pages that have text. */
export function joinPdfPages(pages: readonly string[]): string {
  return pages
    .map((page) => page.trim())
    .filter((page) => page.length > 0)
    .join("\n\n");
}

export function hasReadablePdfText(text: string): boolean {
  return text.replace(/\s/gu, "").length >= MIN_READABLE_CHARS;
}

/** Maps a PDF.js load failure to a message that can be shown as-is. */
export function describePdfReadError(error: unknown): string {
  return isPasswordError(error) ? PDF_PASSWORD_MESSAGE : PDF_DAMAGED_MESSAGE;
}

function isPasswordError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "PasswordException";
}

function textRun(item: unknown): PdfTextRun | null {
  if (typeof item !== "object" || item === null || !("str" in item)) return null;
  const record = item as { str?: unknown; transform?: unknown; hasEOL?: unknown; width?: unknown };
  if (typeof record.str !== "string") return null;
  const transform =
    Array.isArray(record.transform) && record.transform.every((value) => typeof value === "number")
      ? (record.transform as number[])
      : undefined;
  return {
    str: record.str,
    transform,
    hasEOL: record.hasEOL === true,
    width: typeof record.width === "number" ? record.width : undefined,
  };
}

function coord(transform: readonly number[] | undefined, index: number): number | undefined {
  const value = transform?.[index];
  return typeof value === "number" ? value : undefined;
}

function appendRun(line: string, str: string, x: number | undefined, lastEndX: number | undefined): string {
  if (line.length === 0) return str;
  const gap = x !== undefined && lastEndX !== undefined ? x - lastEndX : 0;
  const needsSpace = gap > SPACE_GAP && !/\s$/u.test(line) && !/^\s/u.test(str);
  return line + (needsSpace ? " " : "") + str;
}
