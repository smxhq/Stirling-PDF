import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdir, stat, copyFile, mkdtemp } from "node:fs/promises";
import { constants } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { homedir, tmpdir } from "node:os";

const test =
  process.argv[2] === "--smoke" &&
  (await stat("smoke.mjs").catch(() => null))?.isFile();
const windows = test && process.env.STIRLING_OFFLINE_TARGET === "windows";
const origin = windows ? "http://127.0.0.1:49152" : "https://127.0.0.1";
const root = resolve(windows ? "../dist-windows-offline" : "../dist-offline");
const profile = test
  ? process.env.TEST_PROFILE ||
    (await mkdtemp(join(tmpdir(), "stirling-test-")))
  : join(homedir(), ".local/share/stirling-offline");
const denied = [];
const errors = [];
const context = await chromium.launchPersistentContext(profile, {
  executablePath: "/usr/lib/chromium/chromium",
  headless: test,
  chromiumSandbox: !test,
  serviceWorkers: "block",
  viewport: null,
  args: [
    "--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-component-update",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-extensions",
    "--disable-breakpad",
    "--no-first-run",
    "--disable-default-apps",
    "--no-default-browser-check",
    "--disable-domain-reliability",
    "--disable-client-side-phishing-detection",
    ...(test ? [] : ["--app=about:blank"]),
  ],
});
const csp =
  "default-src 'none'; connect-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; media-src blob:; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'; frame-ancestors 'none'";
await context.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    route.request().method() !== "GET"
  ) {
    denied.push(url.origin);
    return route.abort("blockedbyclient");
  }
  const file = resolve(root, "." + decodeURIComponent(url.pathname));
  if (
    file.startsWith(root + sep) &&
    (await stat(file).catch(() => null))?.isFile()
  ) {
    return route.fulfill({
      path: file,
      headers: { "Content-Security-Policy": csp },
    });
  }
  if (
    route.request().isNavigationRequest() &&
    !url.pathname.startsWith("/api/")
  )
    return route.fulfill({
      path: join(root, "index.html"),
      headers: { "Content-Security-Policy": csp },
    });
  if (test) errors.push("Missing local resource " + url.pathname);
  return route.fulfill({ status: 404, body: "Missing offline resource" });
});
if (!windows)
  await context.exposeBinding("localPdf", async ({ frame }, payload) => {
    if (frame.parentFrame() || new URL(frame.url()).origin !== origin)
      throw Error("Invalid caller");
    if (test) {
      console.log("IPC", payload.path);
      if (
        /proprietary|recommendations|analytics|updates|login/.test(payload.path)
      )
        errors.push(payload.path);
    }
    return new Promise((done, fail) => {
      const child = spawn("/usr/bin/python3", ["-I", "worker.py"], {
        stdio: ["pipe", "pipe", "inherit"],
        timeout: 300000,
      });
      const chunks = [];
      child.stdout.on("data", (b) => chunks.push(b));
      child.on("error", fail);
      child.stdin.on("error", fail);
      child.on("close", (code) => {
        try {
          if (code) throw Error("Local worker failed");
          done(JSON.parse(Buffer.concat(chunks).toString()));
        } catch (e) {
          fail(e);
        }
      });
      child.stdin.end(JSON.stringify(payload));
    });
  });
const page = context.pages()[0];
if (test) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 250));
  });
}
if (!test)
  page.on("download", async (d) => {
    const dir = join(homedir(), "Downloads");
    await mkdir(dir, { recursive: true });
    const name = basename(d.suggestedFilename());
    for (let i = 0; ; i++) {
      try {
        await copyFile(
          await d.path(),
          join(dir, i ? i + "-" + name : name),
          constants.COPYFILE_EXCL,
        );
        break;
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
      }
    }
  });
await page.goto(origin);
if (test) {
  try {
    // oxlint-disable-next-line no-restricted-imports -- Runs in Node before editor aliases are available.
    await (await import("./smoke.mjs")).smoke(page);
    if (windows) {
      // oxlint-disable-next-line no-restricted-imports -- Runs outside the Vite graph.
      await (await import("./windows/conversion.mjs")).verifyConversions(page);
    }
    if (errors.length) throw Error(errors.join("\n"));
    if (denied.length) throw Error("Unexpected requests: " + denied);
  } finally {
    await context.close();
  }
} else {
  await new Promise((resolve) => {
    page.once("close", resolve);
    context.once("close", resolve);
  });
  await context.close();
}
