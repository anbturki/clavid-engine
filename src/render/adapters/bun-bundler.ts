import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROUTES } from "../../runtime/routes";
import { type Bundle, BundleError, type BundleKind, type Bundler } from "../ports";

export { BundleError };

const RUNTIME = path.resolve(import.meta.dir, "../../runtime");

const MOUNTS: Record<BundleKind, { file: string; fn: string; base: string }> = {
  capture: { file: "mount.tsx", fn: "mountEngine", base: ROUTES.bundle },
  preview: {
    file: "player.tsx",
    fn: "mountPlayer",
    base: `${ROUTES.preview}${ROUTES.bundle}`,
  },
};

const entrySource = (kind: BundleKind) => {
  const mount = MOUNTS[kind];
  const from = JSON.stringify(path.join(RUNTIME, mount.file));
  return [
    `import { ${mount.fn} } from ${from};`,
    `const root = document.getElementById("root");`,
    `if (root) ${mount.fn}(root);`,
    "",
  ].join("\n");
};

const html = (kind: BundleKind) => `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; height: 100%; } #root { position: relative; height: 100%; }</style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="${MOUNTS[kind].base}/entry.js"></script>
  </body>
</html>
`;

/** Builds the engine runtime into one browser bundle: the frame-exact capture page or the live preview player. */
export const createBunBundler = (): Bundler => ({
  build: async (kind) => {
    const work = mkdtempSync(path.join(tmpdir(), "clavid-engine-"));
    const cleanup = () => rmSync(work, { recursive: true, force: true });
    const entry = path.join(work, "entry.tsx");
    writeFileSync(entry, entrySource(kind));
    const outdir = path.join(work, "out");
    mkdirSync(outdir);
    const result = await Bun.build({
      throw: false,
      entrypoints: [entry],
      outdir,
      target: "browser",
      minify: true,
      naming: "[name].[ext]",
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
    });
    if (!result.success) {
      cleanup();
      throw new BundleError(result.logs.map((log) => String(log.message ?? log)));
    }
    writeFileSync(path.join(outdir, "index.html"), html(kind));
    return { dir: outdir, cleanup } satisfies Bundle;
  },
});
