import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import {
  PDF_NO_TEXT_MESSAGE,
  describePdfReadError,
  hasReadablePdfText,
  joinPdfPages,
  joinPdfTextItems,
} from "./pdfLines.js";

/** A letter PDF is small. Anything larger is refused before it is parsed. */
const MAX_PDF_BYTES = 20_000_000;

/**
 * Reads the PDF text layer in this browser and returns it as a string.
 * The bytes stay in memory: PDF.js is given `data` and no `url`, the worker
 * is the bundled file, and font/cmap/wasm URLs are left unset so nothing is fetched.
 */
export async function extractPdfText(file: File): Promise<string> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("That PDF is too large. Try a smaller file, or paste the text.");
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  let task: PDFDocumentLoadingTask | undefined;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    task = pdfjs.getDocument({
      data,
      disableRange: true,
      disableStream: true,
      disableAutoFetch: true,
      useWorkerFetch: false,
      useWasm: false,
      useSystemFonts: false,
      disableFontFace: true,
      isOffscreenCanvasSupported: false,
      isImageDecoderSupported: false,
      verbosity: pdfjs.VerbosityLevel.ERRORS,
    });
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
    const text = joinPdfPages(pages);
    if (!hasReadablePdfText(text)) throw new Error(PDF_NO_TEXT_MESSAGE);
    return text;
  } catch (error) {
    if (error instanceof Error && error.message === PDF_NO_TEXT_MESSAGE) throw error;
    throw new Error(describePdfReadError(error));
  } finally {
    if (task) await task.destroy().catch(() => undefined);
  }
}
