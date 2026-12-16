import assert from "node:assert/strict";
import { PDFDocument } from "@cantoo/pdf-lib";

/** Exercise the actual bundled PDF.js worker and local image conversion code. */
export async function verifyConversions(page) {
  const doc = await PDFDocument.create();
  doc.addPage([200, 100]).drawText("Stirling", { x: 10, y: 50 });
  const results = await page.evaluate(
    async (base64) => {
      const run = async (op, input) => {
        const output = await window.localPdf({
          path: "/api/v1/convert/" + op,
          fields: [],
          files: [input],
        });
        if (output.error) throw Error(output.error);
        return output.bytes;
      };
      const text = atob(await run("pdf/text", base64));
      const png = await run("pdf/img", base64);
      return { text, png: png.slice(0, 8), pdf: await run("img/pdf", png) };
    },
    await doc.saveAsBase64(),
  );
  assert.match(results.text, /Stirling/);
  assert.equal(results.png, "iVBORw0K");
  assert.equal((await PDFDocument.load(results.pdf)).getPageCount(), 1);
  console.log("PDF to text and PNG, PNG back to PDF passed");
}
