import assert from "node:assert/strict";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

export async function smoke(page) {
  page.setDefaultTimeout(12000);
  await page.getByText("Merge", { exact: true }).first().waitFor();
  const body = () => page.locator("body").innerText();
  assert.doesNotMatch(
    await body(),
    /sign in|upgrade|cloud|register|update available/i,
  );
  assert.equal(
    await page.evaluate(() => window.open("https://example.invalid") === null),
    true,
  );
  assert.equal(
    await page.evaluate(() =>
      navigator.sendBeacon("https://example.invalid", "test"),
    ),
    false,
  );
  const samples = [
    resolve("../../app/common/src/test/resources/example.pdf"),
    resolve("../../app/core/src/test/resources/pdfa/valid-pdfa-1b.pdf"),
  ];
  await page.locator("input[type=file]").first().setInputFiles(samples);
  await page.getByText("Merge", { exact: true }).first().click();
  // The desktop restores the previous result if it was active at shutdown.
  const merge = page.getByRole("button", { name: /^Merge \([23] files\)$/ });
  await page.getByText("example.pdf", { exact: true }).first().waitFor();
  await page.getByText("valid-pdfa-1b.pdf", { exact: true }).first().waitFor();
  const count = (await merge.innerText()).includes("3 files") ? 4 : 2;
  await merge.click();
  await page.getByText("Review", { exact: true }).first().waitFor();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("img.pdf-page-preview")).some(
      (img) => img.naturalWidth > 200,
    ),
  );
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download", exact: true })
    .first()
    .click();
  const file = await (await download).path();
  assert.match(
    execFileSync("/usr/bin/pdfinfo", [file], { encoding: "utf8" }),
    new RegExp("Pages:\\s+" + count + "\\b"),
  );
  console.log("Rendered and downloaded merge, pages:", count);
  const annotation = page.getByTestId("annotations-toggle").first();
  await annotation.click();
  await page
    .getByRole("button", { name: "Highlight", exact: true })
    .first()
    .waitFor();
  await annotation.click();
  console.log("Annotation toolbar opened and closed");
  await page.getByTestId("config-button").first().click();
  await page.getByText("Settings", { exact: true }).last().click();
  await page.waitForTimeout(1200);
  assert.match(await body(), /Appearance/);
  assert.doesNotMatch(
    await body(),
    /sign in|software updates|feedback|connected accounts/i,
  );
  console.log("Settings opened");
  await page.waitForTimeout(Number(process.env.IDLE_MS || 1000));
}
