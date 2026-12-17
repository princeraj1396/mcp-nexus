// Safe Cloudflare Pages deployer resolving project name without passing forbidden --config flags

import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { resolvePagesProjectName } from "./cf-auto-setup.mjs";

export function buildPagesDeployArgs(options = {}) {
  const outDir = options.outDir?.trim() || "dist";
  const projectName = options.projectName?.trim() || "mcp-nexus";
  const branch = options.branch?.trim() || "";

  const args = [
    "pages",
    "deploy",
    outDir,
    "--project-name",
    projectName,
  ];

  if (branch) {
    args.push("--branch", branch);
  }

  return args;
}

async function resolveWranglerCommand(cwd) {
  const binName = process.platform === "win32" ? "wrangler.cmd" : "wrangler";
  const localBin = path.resolve(cwd, "node_modules", ".bin", binName);
  try {
    await access(localBin);
    return { command: localBin, prefixArgs: [] };
  } catch {
    const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
    return { command: npxCmd, prefixArgs: ["--no-install", "wrangler"] };
  }
}

export async function runPagesDeploy(options = {}) {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const outDir = options.outDir?.trim() || "dist";

  const projectName = await resolvePagesProjectName({ env, cwd });
  const branch = env.CF_PAGES_BRANCH?.trim() || "";
  const deployArgs = buildPagesDeployArgs({ projectName, outDir, branch });
  const { command, prefixArgs } = await resolveWranglerCommand(cwd);
  const fullArgs = [...prefixArgs, ...deployArgs];

  console.log(
    `[cf-deploy-pages] Deploying '${outDir}' to Cloudflare Pages project '${projectName}'${branch ? ` (branch: ${branch})` : ""}...`,
  );

  return new Promise((resolve, reject) => {
    const child = spawn(command, fullArgs, {
      cwd,
      env,
      stdio: "inherit",
      shell: false,
    });

    child.on("error", (err) => {
      reject(err);
    });

    child.on("close", (code) => {
      if (code === 0) {
        resolve({ exitCode: 0, projectName, args: deployArgs });
      } else {
        reject(
          new Error(
            `wrangler ${deployArgs.join(" ")} exited with status ${code ?? 1}`,
          ),
        );
      }
    });
  });
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  runPagesDeploy().catch((error) => {
    console.error(
      `[cf-deploy-pages] Failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
