#!/usr/bin/env node

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SKILL_NAME = "wechat-official-account-creator";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(scriptDir);
const sourceDir = path.join(projectRoot, "skills", SKILL_NAME);

export function parseInstallArgs(argv) {
  const args = { force: false, dryRun: false, home: os.homedir() };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--force") args.force = true;
    else if (value === "--dry-run") args.dryRun = true;
    else if (value === "--agent") args.agent = argv[++index];
    else if (value === "--home") args.home = path.resolve(argv[++index]);
    else if (value === "--help" || value === "-h") args.help = true;
    else throw new Error(`Unknown argument: ${value}`);
  }
  return args;
}

export function installTargets(agent, home) {
  if (!agent) throw new Error("--agent is required: codex, claude-code, or all");
  const known = {
    codex: path.join(home, ".codex", "skills", SKILL_NAME),
    "claude-code": path.join(home, ".claude", "skills", SKILL_NAME),
  };
  if (agent === "all") return Object.entries(known).map(([name, target]) => ({ agent: name, target }));
  if (!known[agent]) throw new Error(`Unsupported agent: ${agent}`);
  return [{ agent, target: known[agent] }];
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function installSkill(options) {
  if (!(await exists(path.join(sourceDir, "SKILL.md")))) {
    throw new Error(`Source skill is missing: ${sourceDir}`);
  }
  const targets = installTargets(options.agent, options.home);
  const result = [];
  for (const item of targets) {
    const targetExists = await exists(item.target);
    if (targetExists && !options.force) {
      throw new Error(`Target already exists: ${item.target}. Re-run with --force only after reviewing it.`);
    }
    if (!options.dryRun) {
      if (targetExists) await fs.rm(item.target, { recursive: true, force: true });
      await fs.mkdir(path.dirname(item.target), { recursive: true });
      await fs.cp(sourceDir, item.target, { recursive: true, errorOnExist: true });
    }
    result.push({ ...item, action: options.dryRun ? "would-install" : targetExists ? "replaced" : "installed" });
  }
  return { skill: SKILL_NAME, source: sourceDir, dryRun: options.dryRun, targets: result };
}

function usage() {
  return `Install the WeChat Official Account Creator Agent Skill

Usage:
  node scripts/install-skill.mjs --agent codex [--dry-run] [--force]
  node scripts/install-skill.mjs --agent claude-code [--dry-run] [--force]
  node scripts/install-skill.mjs --agent all [--dry-run] [--force]

Safety:
  Existing skills are never replaced unless --force is explicit.
`;
}

async function main() {
  try {
    const args = parseInstallArgs(process.argv.slice(2));
    if (args.help) {
      process.stdout.write(usage());
      return;
    }
    process.stdout.write(`${JSON.stringify(await installSkill(args), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ success: false, message: error.message }, null, 2)}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
