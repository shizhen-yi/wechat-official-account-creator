#!/usr/bin/env node

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.dirname(scriptDir);

function parseArgs(argv) {
  const args = {};
  const booleans = new Set(["dry-run", "force"]);
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index];
    if (!raw.startsWith("--")) throw new Error(`Unexpected argument: ${raw}`);
    const key = raw.slice(2);
    if (booleans.has(key)) {
      args[key] = true;
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${key}`);
    args[key] = value;
    index += 1;
  }
  return args;
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function bootstrap(options) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const publishPath = path.join(projectRoot, ".wechat-publish", "config.json");
  const profilePath = path.join(projectRoot, ".wechat-creator", "profile.json");
  const existing = [];
  for (const filePath of [publishPath, profilePath]) if (await exists(filePath)) existing.push(filePath);
  if (existing.length && !options.force) {
    const error = new Error(`Refusing to overwrite existing configuration: ${existing.join(", ")}`);
    error.code = "CONFIG_EXISTS";
    throw error;
  }

  const [publishTemplate, profileTemplate] = await Promise.all([
    fs.readFile(path.join(repositoryRoot, "config", "publish.example.json"), "utf8").then(JSON.parse),
    fs.readFile(path.join(repositoryRoot, "config", "profile.example.json"), "utf8").then(JSON.parse),
  ]);
  if (options.accountLabel) publishTemplate.accountLabel = options.accountLabel;
  if (options.account) publishTemplate.defaultAccount = options.account;
  if (options.author) {
    publishTemplate.defaultAuthor = options.author;
    profileTemplate.displayName = options.author;
  }

  const result = {
    success: true,
    action: "bootstrap",
    dryRun: Boolean(options.dryRun),
    projectRoot,
    files: [publishPath, profilePath],
    accountLabel: publishTemplate.accountLabel,
    account: publishTemplate.defaultAccount || "default",
    secretsWritten: false,
  };
  if (options.dryRun) return result;

  await Promise.all([
    fs.mkdir(path.dirname(publishPath), { recursive: true }),
    fs.mkdir(path.dirname(profilePath), { recursive: true }),
  ]);
  await Promise.all([
    fs.writeFile(publishPath, `${JSON.stringify(publishTemplate, null, 2)}\n`, { mode: 0o600 }),
    fs.writeFile(profilePath, `${JSON.stringify(profileTemplate, null, 2)}\n`, { mode: 0o600 }),
  ]);
  return result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await bootstrap({
    projectRoot: args["project-root"],
    accountLabel: args["account-label"],
    account: args.account,
    author: args.author,
    dryRun: args["dry-run"],
    force: args.force,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${JSON.stringify({ success: false, code: error.code || "BOOTSTRAP_ERROR", message: error.message }, null, 2)}\n`);
    process.exitCode = 1;
  });
}
