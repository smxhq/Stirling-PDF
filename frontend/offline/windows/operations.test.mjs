import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "@cantoo/pdf-lib";
import JSZip from "jszip";
// oxlint-disable-next-line no-restricted-imports -- Run from Node without Vite.
import { processLocal } from "./operations.ts";

const source = await PDFDocument.create();
for (const width of [200, 300, 400]) source.addPage([width, 500]);
const input = await source.saveAsBase64();

function run(op, options = {}, files = [input]) {
  return processLocal({
    path: "/api/v1/" + op,
    fields: Object.entries(options),
    files,
  });
}

async function pdf(op, options, files) {
  const result = await run(op, options, files);
  assert.equal(result.error, undefined);
  return PDFDocument.load(result.bytes);
}

test("preserves order and dimensions across operations", async () => {
  const merged = await pdf("general/merge-pdfs", {}, [input, input]);
  assert.equal(merged.getPageCount(), 6);
  const selected = await pdf("general/rearrange-pages", {
    pageNumbers: "3-2,3",
  });
  assert.deepEqual(
    selected.getPages().map((p) => p.getWidth()),
    [400, 300, 400],
  );
  const remaining = await pdf("general/remove-pages", { pageNumbers: "1,3" });
  assert.deepEqual(
    remaining.getPages().map((p) => p.getWidth()),
    [300],
  );
  const rotated = await pdf("general/rotate-pdf", { angle: "90" });
  assert.deepEqual(
    rotated.getPages().map((p) => p.getRotation().angle),
    [90, 90, 90],
  );
  const cropped = await pdf("general/crop", {
    x: "10",
    y: "2",
    width: "80",
    height: "60",
    pageNumbers: "1",
  });
  assert.equal(cropped.getPage(0).getCropBox().width, 80);
  assert.equal(cropped.getPage(1).getCropBox().width, 300);
  const marked = await pdf("security/add-watermark", {
    watermarkText: "DRAFT",
  });
  assert.ok(marked.getPage(0).node.Contents());
});

test("split archives contain valid PDF parts", async () => {
  for (const [op, opts] of [
    ["general/split-pages", { pageNumbers: "2" }],
    ["general/split-by-size-or-count", { splitType: "1", splitValue: "2" }],
    ["general/split-by-size-or-count", { splitType: "2", splitValue: "2" }],
    ["general/rearrange-pages", { customMode: "ODD_EVEN_SPLIT" }],
  ]) {
    const result = await run(op, opts);
    const zip = await JSZip.loadAsync(result.bytes, {
      base64: true,
      checkCRC32: true,
    });
    const counts = [];
    for (const part of Object.values(zip.files))
      counts.push(
        (await PDFDocument.load(await part.async("uint8array"))).getPageCount(),
      );
    assert.deepEqual(counts, [2, 1]);
  }
});

test("rejects unsupported operations, malformed ranges and remote URLs", async () => {
  for (const [op, options] of [
    ["general/remove-pages", { pageNumbers: "all" }],
    ["general/rearrange-pages", { pageNumbers: "1-9" }],
    ["general/rotate-pdf", { angle: "42" }],
    ["misc/ocr-pdf", {}],
    ["convert/url/pdf", {}],
    ["config/login", {}],
  ])
    assert.ok((await run(op, options)).error);
  assert.ok(
    (
      await processLocal({
        path: "https://example.invalid/api/v1/config/app-config",
        fields: [],
        files: [],
      })
    ).error,
  );
  assert.equal(
    (await run("config/endpoint-enabled?endpoint=ocr-pdf")).data,
    false,
  );
});
