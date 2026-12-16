import { readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

// Resolve the platform seams before vite-tsconfig-paths falls back to core.
const excluded = new Set([
  "components/startup/StartupPrompts",
  "components/onboarding/Onboarding",
  "components/shared/UpdateStartupPopup",
  "components/shared/config/configSections/preferences/SoftwareUpdatesCard",
  "pages/MobileScannerPage",
  "pages/MobileSignPage",
  "api/toolRecommendations",
  "hooks/useBaseUrl",
  "components/docs/DocsPage",
  "services/analytics",
  "utils/scarfTracking",
  "platform/openExternal",
  "utils/externalUrl",
  "hooks/useFeedback",
  "hooks/useCloudFilePickers",
  "hooks/useOneDriveSave",
  "services/oneDriveSave",
  "services/oneDrivePickerService",
]);

export function localEdition(): Plugin {
  const windows = process.env.STIRLING_OFFLINE_TARGET === "windows";
  return {
    name: "local-edition",
    enforce: "pre",
    transform(code, id) {
      if (windows && id === resolve("src/index.tsx"))
        return 'import "/offline/windows/entry.ts";\n' + code;
    },
    transformIndexHtml(html) {
      return html.replace(
        "<head>",
        "<head><script>" +
          readFileSync(resolve(import.meta.dirname, "policy.js"), "utf8") +
          "</script>",
      );
    },
    configResolved(config) {
      if (config.command !== "build")
        throw Error("Offline uses the packaged UI, never a Vite server");
    },
    resolveId(id) {
      if (!id.startsWith("@editor/")) return;
      const key = id.slice(8);
      if (excluded.has(key)) return resolve(import.meta.dirname, "disabled.ts");
      if (
        key === "services/apiClientConfig" ||
        key === "services/apiClientSetup"
      )
        return resolve(import.meta.dirname, "transport.ts");
    },
    writeBundle({ dir }) {
      if (!dir) return;
      for (const name of [
        "mockServiceWorker.js",
        "js/thirdParty/cookieconsent.umd.js",
        "og-metadata.saas.json",
        "og-metadata.json",
        "robots.txt",
      ]) {
        rmSync(resolve(dir, name), { force: true });
      }
    },
    generateBundle(_, files) {
      const forbidden =
        /\/(?:src\/(?:processor|editor\/(?:desktop|cloud|proprietary|saas))|node_modules\/(?:posthog-js|@posthog|@azure|@supabase|@stripe)|services\/(?:updateService|googleDrivePickerService)\.ts)(?:\/|$)/;
      const modules = Object.values(files).flatMap((file) =>
        file.type === "chunk" ? Object.keys(file.modules) : [],
      );
      const hasWindowsAdapter = modules.some((id) =>
        id.endsWith("/offline/windows/entry.ts"),
      );
      if (windows !== hasWindowsAdapter)
        this.error("Incorrect offline command adapter");
      for (const id of modules)
        if (forbidden.test(id)) this.error("Unexpected offline module: " + id);
    },
  };
}
