import { PDFDocument, degrees, rgb } from "@cantoo/pdf-lib";
import JSZip from "jszip";
// oxlint-disable-next-line no-restricted-imports -- Shared with the offline IPC adapter.
import type { Payload, Result } from "../transport";

const operations = new Set([
  "general/merge-pdfs",
  "general/remove-pages",
  "general/rearrange-pages",
  "general/rotate-pdf",
  "general/split-pages",
  "general/split-by-size-or-count",
  "general/crop",
  "security/add-watermark",
  "convert/img/pdf",
  "convert/pdf/text",
  "convert/pdf/img",
]);
const enabled = new Set([
  ...Array.from(operations, (op) => op.split("/").at(-1)),
  "text-editor-pdf",
  "view-pdf",
  "multi-tool",
  "compare",
  "automate",
  "sign",
  "add-image",
  "form-fill",
  "remove-annotations",
  "adjust-contrast",
  "auto-redact",
  "img-to-pdf",
  "pdf-to-img",
  "pdf-to-text",
]);
type Options = Record<string, string>;

function select(pages: number[], spec: string) {
  if (spec === "all") return [...pages];
  return spec.split(",").flatMap((part) => {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!match) throw Error("Invalid page selection");
    const a = Number(match[1]),
      b = Number(match[2] ?? match[1]);
    if (Math.min(a, b) < 1 || Math.max(a, b) > pages.length)
      throw Error("Page outside document");
    return Array.from(
      { length: Math.abs(a - b) + 1 },
      (_, i) => a - 1 + i * Math.sign(b - a),
    );
  });
}

function output(
  bytes: Uint8Array,
  name = "output.pdf",
  mime = "application/pdf",
) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { bytes: btoa(binary), name, mime };
}

async function subset(doc: PDFDocument, pages: number[]) {
  if (!pages.length) throw Error("No pages selected");
  const out = await PDFDocument.create();
  for (const page of await out.copyPages(doc, pages)) out.addPage(page);
  return out.save();
}

async function archive(zip: JSZip) {
  return output(
    await zip.generateAsync({ type: "uint8array" }),
    "results.zip",
    "application/zip",
  );
}

async function split(
  doc: PDFDocument,
  pages: number[],
  op: string,
  opts: Options,
) {
  const n = pages.length;
  let parts: number[][];
  if (op === "general/rearrange-pages") {
    parts = [0, 1].map((k) => pages.filter((i) => i % 2 === k));
  } else {
    let cuts: number[];
    const count = Number(opts.splitValue);
    if (op === "general/split-pages") {
      cuts = select(pages, opts.pageNumbers).map((i) => i + 1);
    } else if (!Number.isInteger(count) || count < 1 || count > n) {
      throw Error("Invalid split count");
    } else if (opts.splitType === "1") {
      cuts = pages.filter((i) => i % count === 0);
    } else if (opts.splitType === "2") {
      cuts = Array.from({ length: count }, (_, i) =>
        Math.ceil((n * i) / count),
      );
    } else throw Error("Choose page or document count");
    const bounds = [...new Set([0, ...cuts, n])].sort((a, b) => a - b);
    parts = bounds.slice(1).map((end, i) => pages.slice(bounds[i], end));
  }
  if (parts.length < 2) throw Error("No split before final page");
  const zip = new JSZip();
  for (const [i, part] of parts.entries())
    zip.file(
      "part-" + String(i + 1).padStart(4, "0") + ".pdf",
      await subset(doc, part),
    );
  return archive(zip);
}

function watermark(doc: PDFDocument, opts: Options) {
  if (
    (opts.watermarkType ?? "text") !== "text" ||
    !opts.watermarkText ||
    opts.convertPDFToImage === "true"
  )
    throw Error("Select a text overlay");
  const size = Number(opts.fontSize ?? 30);
  const hex = opts.customColor || "#808080";
  if (!/^#[a-f\d]{6}$/i.test(hex) || !(size > 0))
    throw Error("Invalid watermark");
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const dx = Math.max(
      10,
      size * opts.watermarkText.length * 0.6 + Number(opts.widthSpacer ?? 40),
    );
    const dy = Math.max(10, size + Number(opts.heightSpacer ?? 40));
    if (
      !Number.isFinite(dx + dy) ||
      Math.ceil(width / dx) * Math.ceil(height / dy) > 10000
    )
      throw Error("Invalid watermark spacing");
    for (let x = 0; x < width; x += dx)
      for (let y = 0; y < height; y += dy)
        page.drawText(opts.watermarkText, {
          x,
          y,
          size,
          opacity: Number(opts.opacity ?? 0.5),
          rotate: degrees(Number(opts.rotation ?? 45)),
          color: rgb(channel(1), channel(3), channel(5)),
        });
  }
}

async function images(files: Uint8Array[], opts: Options) {
  if (opts.colorType && opts.colorType !== "color")
    throw Error("Choose color images");
  const doc = await PDFDocument.create();
  for (const file of files) {
    const image =
      file[0] === 255 ? await doc.embedJpg(file) : await doc.embedPng(file);
    const fit = opts.fitOption;
    const page = doc.addPage(
      fit === "fillPage" || fit === "fitDocumentToPage"
        ? [595, 842]
        : [image.width, image.height],
    );
    const { width, height } = page.getSize();
    const scale = (fit === "fillPage" ? Math.max : Math.min)(
      width / image.width,
      height / image.height,
    );
    page.drawImage(image, {
      x: (width - image.width * scale) / 2,
      y: (height - image.height * scale) / 2,
      ...image.scale(scale),
    });
  }
  return output(await doc.save());
}

async function convert(file: Uint8Array, op: string, opts: Options) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdf.getDocument({
    data: file,
    isEvalSupported: false,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
  });
  try {
    const doc = await task.promise;
    if (op === "convert/pdf/text") {
      if ((opts.outputFormat ?? "txt") !== "txt")
        throw Error("Select plain text");
      const text: string[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const data = await (await doc.getPage(i)).getTextContent();
        text.push(
          data.items
            .map((item) =>
              "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
            )
            .join(""),
        );
      }
      return output(
        new TextEncoder().encode(text.join("\n\f\n")),
        "text.txt",
        "text/plain",
      );
    }
    const fmt = (opts.imageFormat ?? opts.format ?? "png").toLowerCase();
    if (
      !["jpg", "jpeg", "png", "webp"].includes(fmt) ||
      (opts.colorType && opts.colorType !== "color") ||
      (opts.singleOrMultiple === "single" && doc.numPages > 1)
    )
      throw Error("Select separate color PNG, JPEG or WebP files");
    const mime = "image/" + (fmt === "jpg" ? "jpeg" : fmt);
    const zip = new JSZip();
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({
        scale: Number(opts.dpi ?? 150) / 72,
      });
      if (!(viewport.width * viewport.height <= 50000000))
        throw Error("Reduce output resolution");
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime),
      );
      if (!blob || blob.type !== mime) throw Error("Image conversion failed");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const name = "page-" + i + "." + fmt;
      if (doc.numPages === 1) return output(bytes, name, mime);
      zip.file(name, bytes);
      page.cleanup();
    }
    return archive(zip);
  } finally {
    await task.destroy();
  }
}

async function run({ path, fields, files }: Payload): Promise<Result> {
  if (!path.startsWith("/api/v1/")) throw Error("Invalid command");
  const [op, query] = path.slice(8).split("?");
  switch (op) {
    case "config/app-config":
      return {
        data: {
          enableLogin: false,
          enableAnalytics: false,
          enableFeedback: false,
          enablePosthog: false,
          enableScarf: false,
          version: "3.6.1",
          enableMobileScanner: false,
          showUpdate: false,
          premiumEnabled: false,
        },
      };
    case "config/endpoints-availability":
      return {
        data: Object.fromEntries(
          Array.from(enabled, (key) => [key, { enabled: true }]),
        ),
      };
    case "config/endpoint-enabled":
      return {
        data: enabled.has(new URLSearchParams(query).get("endpoint") ?? ""),
      };
    case "config/group-enabled":
      return { data: false };
    case "ui-data/ocr-pdf":
      return { data: { languages: [] } };
    case "ui-data/editor-fonts":
      return { data: [] };
    case "ui-data/footer-info":
      return { data: { analyticsEnabled: false } };
  }
  if (!operations.has(op)) throw Error("Unavailable offline: " + op);
  if (
    !files.length ||
    (files.length > 1 &&
      !["general/merge-pdfs", "convert/img/pdf"].includes(op))
  )
    throw Error("Unexpected file count");
  const opts = Object.fromEntries(fields);
  const inputs = files.map((raw) =>
    Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
  );
  if (op === "convert/img/pdf") return images(inputs, opts);
  if (op.startsWith("convert/pdf/")) return convert(inputs[0], op, opts);
  const doc = await PDFDocument.load(inputs[0]);
  const pages = doc.getPageIndices();
  switch (op) {
    case "general/merge-pdfs":
      if (opts.removeCertSign === "true" || opts.generateToc === "true")
        throw Error("Disable signature removal and table of contents");
      for (const bytes of inputs.slice(1)) {
        const other = await PDFDocument.load(bytes);
        for (const page of await doc.copyPages(other, other.getPageIndices()))
          doc.addPage(page);
      }
      break;
    case "general/rotate-pdf": {
      const angle = Number(opts.angle);
      if (!Number.isInteger(angle) || angle % 90)
        throw Error("Invalid rotation");
      for (const page of doc.getPages())
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      break;
    }
    case "general/remove-pages": {
      const removed = new Set(select(pages, opts.pageNumbers));
      return output(
        await subset(
          doc,
          pages.filter((i) => !removed.has(i)),
        ),
      );
    }
    case "general/rearrange-pages": {
      const mode = opts.customMode;
      if (!mode)
        return output(await subset(doc, select(pages, opts.pageNumbers)));
      if (mode === "ODD_EVEN_SPLIT") return split(doc, pages, op, opts);
      if (mode === "DUPLEX_SORT")
        return output(
          await subset(
            doc,
            pages.map((i) =>
              i % 2 ? pages.length - 1 - Math.floor(i / 2) : i / 2,
            ),
          ),
        );
      if (mode === "REVERSE_ORDER")
        return output(await subset(doc, pages.reverse()));
      if (
        ["REMOVE_FIRST", "REMOVE_LAST", "REMOVE_FIRST_AND_LAST"].includes(mode)
      )
        return output(
          await subset(
            doc,
            pages.slice(
              Number(mode.includes("FIRST")),
              pages.length - Number(mode.includes("LAST")),
            ),
          ),
        );
      throw Error("Choose custom page order");
    }
    case "general/split-pages":
    case "general/split-by-size-or-count":
      return split(doc, pages, op, opts);
    case "general/crop": {
      if (opts.autoCrop === "true") throw Error("Select manual crop");
      const [x, y, w, h] = [opts.x, opts.y, opts.width, opts.height].map(
        Number,
      );
      for (const i of select(pages, opts.pageNumbers ?? "all")) {
        const page = doc.getPage(i);
        const box = page.getMediaBox();
        if (
          !(
            x >= 0 &&
            y >= 0 &&
            w > 0 &&
            h > 0 &&
            x + w <= box.width &&
            y + h <= box.height
          )
        )
          throw Error("Invalid crop area");
        page.setCropBox(box.x + x, box.y + y, w, h);
      }
      break;
    }
    case "security/add-watermark":
      watermark(doc, opts);
      break;
    default:
      throw Error("Unsupported command");
  }
  return output(await doc.save());
}

/** Execute in the editor process. No file paths or server URLs cross the adapter. */
export async function processLocal(payload: Payload): Promise<Result> {
  try {
    return await run(payload);
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Local PDF processing failed",
    };
  }
}
