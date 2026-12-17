// Prepares Cloudflare Pages output directory (dist/) without an index.html collision

import { access, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROUTES_MANIFEST = {
  version: 1,
  include: ["/*"],
  exclude: [],
};

/**
 * Generates dist/_routes.json and dist/.keep while guaranteeing no dist/index.html
 * exists to shadow GET / redirects or stealth 404 handling in functions/[[path]].ts.
 */
export async function buildPagesOutput(options = {}) {
  const outDir = options.outDir ?? "dist";
  const distDir = path.resolve(process.cwd(), outDir);
  const indexHtmlPath = path.join(distDir, "index.html");
  const routesFile = path.join(distDir, "_routes.json");
  const keepFile = path.join(distDir, ".keep");

  await mkdir(distDir, { recursive: true });
  await rm(indexHtmlPath, { force: true });

  await writeFile(
    routesFile,
    `${JSON.stringify(ROUTES_MANIFEST, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    keepFile,
    "mcp-nexus cloudflare pages static output (all routes handled by functions/[[path]].ts; index.html intentionally omitted)\n",
    "utf8",
  );

  let indexStillExists = false;
  try {
    await access(indexHtmlPath);
    indexStillExists = true;
  } catch {
    indexStillExists = false;
  }

  if (indexStillExists) {
    throw new Error(
      `Refusing Pages build: '${indexHtmlPath}' must not exist because it bypasses functions/[[path]].ts root routing.`,
    );
  }

  return { distDir, routesFile, keepFile };
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  buildPagesOutput()
    .then(({ distDir }) => {
      console.log(
        `[cf-build-pages] Prepared Pages output at ${distDir} (_routes.json ready, index.html absent).`,
      );
    })
    .catch((err) => {
      console.error(
        `[cf-build-pages] Failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exitCode = 1;
    });
}
