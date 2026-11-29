import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  PDF_DAMAGED_MESSAGE,
  PDF_PASSWORD_MESSAGE,
  describePdfReadError,
  hasReadablePdfText,
  joinPdfPages,
  joinPdfTextItems,
} from "../src/extract/pdfLines.js";

const require = createRequire(import.meta.url);

test("hasEOL ends a line, and a y change starts the next when the flag is absent", () => {
  const withFlag = joinPdfTextItems([
    { str: "Council tax reminder", transform: [1, 0, 0, 1, 72, 720], hasEOL: true, width: 110 },
    { str: "Please pay £42.50 by 3 March 2027.", transform: [1, 0, 0, 1, 72, 702], hasEOL: false, width: 199 },
  ]);
  const byPosition = joinPdfTextItems([
    { str: "Council tax reminder", transform: [1, 0, 0, 1, 72, 720], hasEOL: false, width: 110 },
    { str: "Please pay £42.50 by 3 March 2027.", transform: [1, 0, 0, 1, 72, 702], hasEOL: false, width: 199 },
  ]);
  assert.equal(withFlag, "Council tax reminder\nPlease pay £42.50 by 3 March 2027.");
  assert.equal(byPosition, withFlag);
});

test("a space PDF.js already inserted is kept, and a gap without one gets a single space", () => {
  const inserted = joinPdfTextItems([
    { str: "Please", transform: [1, 0, 0, 1, 72, 720], hasEOL: false, width: 37 },
    { str: " ", transform: [1, 0, 0, 1, 108.684, 720], hasEOL: false, width: 21 },
    { str: "pay", transform: [1, 0, 0, 1, 130, 720], hasEOL: true, width: 19 },
  ]);
  const gapOnly = joinPdfTextItems([
    { str: "Please", transform: [1, 0, 0, 1, 72, 720], hasEOL: false, width: 37 },
    { str: "pay", transform: [1, 0, 0, 1, 130, 720], hasEOL: false, width: 19 },
  ]);
  assert.equal(inserted, "Please pay");
  assert.equal(gapOnly, "Please pay");
});

test("a small baseline jitter stays on one line", () => {
  const text = joinPdfTextItems([
    { str: "Pay", transform: [1, 0, 0, 1, 72, 720], hasEOL: false, width: 20 },
    { str: "now", transform: [1, 0, 0, 1, 100, 719], hasEOL: false, width: 20 },
  ]);
  assert.equal(text, "Pay now");
});

test("marked content and empty runs are skipped", () => {
  const text = joinPdfTextItems([
    { type: "beginMarkedContent", id: "span" },
    { str: "Hello", transform: [1, 0, 0, 1, 0, 10], hasEOL: true, width: 30 },
    { str: "", hasEOL: true },
  ]);
  assert.equal(text, "Hello");
});

test("pages are separated by a blank line and empty pages are dropped", () => {
  assert.equal(joinPdfPages(["First page", "", "   ", "Second page"]), "First page\n\nSecond page");
  assert.equal(joinPdfPages(["", "   "]), "");
});

test("empty and almost-empty text is not readable", () => {
  assert.equal(hasReadablePdfText(""), false);
  assert.equal(hasReadablePdfText(" \n\t"), false);
  assert.equal(hasReadablePdfText("1"), false);
  assert.equal(hasReadablePdfText("OK"), false);
  assert.equal(hasReadablePdfText("Pay"), true);
  assert.equal(hasReadablePdfText("Please pay £42.50"), true);
});

test("password and corrupt PDF.js errors stay friendly", () => {
  const password = Object.assign(new Error("No password given"), { name: "PasswordException" });
  assert.equal(describePdfReadError(password), PDF_PASSWORD_MESSAGE);
  const corrupt = Object.assign(new Error("Invalid PDF structure."), { name: "InvalidPDFException" });
  assert.equal(describePdfReadError(corrupt), PDF_DAMAGED_MESSAGE);
  assert.equal(describePdfReadError(new Error("boom")), PDF_DAMAGED_MESSAGE);
});

test("a generated text PDF comes back as lines, with a blank line between pages", async () => {
  const text = await readGeneratedPdf(
    buildPdf([
      ["Council tax reminder", "Please pay \\24342.50 by 3 March 2027."],
      ["This is the second page."],
    ]),
  );
  assert.equal(
    text,
    "Council tax reminder\nPlease pay £42.50 by 3 March 2027.\n\nThis is the second page.",
  );
  assert.equal(hasReadablePdfText(text), true);
});

test("a generated PDF with no text layer is not readable", async () => {
  const text = await readGeneratedPdf(buildPdf([[]]));
  assert.equal(text, "");
  assert.equal(hasReadablePdfText(text), false);
});

test("a corrupt file is the damaged-PDF error PDF.js actually throws", async () => {
  await assert.rejects(
    () => readGeneratedPdf(new Uint8Array([1, 2, 3, 4])),
    (error: unknown) => {
      assert.equal(describePdfReadError(error), PDF_DAMAGED_MESSAGE);
      return true;
    },
  );
});

interface PdfjsLegacy {
  getDocument: (src: Record<string, unknown>) => {
    promise: Promise<{
      numPages: number;
      getPage: (pageNumber: number) => Promise<{
        getTextContent: () => Promise<{ items: unknown[] }>;
        cleanup: () => boolean;
      }>;
    }>;
    destroy: () => Promise<void>;
  };
  GlobalWorkerOptions: { workerSrc: string };
}

/**
 * Node cannot run the browser build of PDF.js (it expects `Promise.try`).
 * The legacy build is the same parser, and it is what this check uses.
 * The page itself loads `pdfjs-dist` and the bundled worker.
 */
async function readGeneratedPdf(bytes: Uint8Array): Promise<string> {
  const specifier = "pdfjs-dist/legacy/build/pdf.mjs";
  const pdfjs = (await import(specifier)) as PdfjsLegacy;
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
  ).href;
  const task = pdfjs.getDocument({
    data: bytes,
    disableRange: true,
    disableStream: true,
    disableAutoFetch: true,
    useWorkerFetch: false,
    useWasm: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        pages.push(joinPdfTextItems(content.items));
      } finally {
        page.cleanup();
      }
    }
    return joinPdfPages(pages);
  } finally {
    await task.destroy();
  }
}

function buildPdf(pages: readonly (readonly string[])[]): Uint8Array {
  const objects: Array<string | undefined> = [];
  const fontId = 3 + pages.length * 2;
  const pageIds: number[] = [];
  let id = 3;
  for (const lines of pages) {
    const pageId = id;
    id += 1;
    const contentId = id;
    id += 1;
    pageIds.push(pageId);
    const stream = pageStream(lines);
    objects[contentId] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`;
  }
  objects[fontId] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((pageId) => `${pageId} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let number = 1; number < objects.length; number += 1) {
    const source = objects[number];
    if (!source) continue;
    offsets[number] = Buffer.byteLength(body);
    body += `${number} 0 obj\n${source}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let number = 1; number < objects.length; number += 1) {
    xref += `${String(offsets[number] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  body += xref;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(body));
}

function pageStream(lines: readonly string[]): string {
  const parts = ["BT", "/F1 12 Tf"];
  lines.forEach((line, index) => {
    const y = 720 - index * 18;
    parts.push(`1 0 0 1 72 ${y} Tm`);
    parts.push(`(${line}) Tj`);
  });
  parts.push("ET");
  return `${parts.join("\n")}\n`;
}
