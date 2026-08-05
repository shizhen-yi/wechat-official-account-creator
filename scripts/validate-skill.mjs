#!/usr/bin/env node

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SKILL_NAME = "wechat-official-account-creator";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(scriptDir);
const skillDir = path.join(projectRoot, "skills", SKILL_NAME);

function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) throw new Error("SKILL.md must start with YAML frontmatter");
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator < 1) continue;
    data[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return data;
}

export async function validateSkill() {
  const skillPath = path.join(skillDir, "SKILL.md");
  const metadataPath = path.join(skillDir, "agents", "openai.yaml");
  const skillText = await fs.readFile(skillPath, "utf8");
  const metadataText = await fs.readFile(metadataPath, "utf8");
  const frontmatter = parseFrontmatter(skillText);
  const errors = [];

  if (frontmatter.name !== SKILL_NAME) errors.push(`frontmatter name must be ${SKILL_NAME}`);
  if (!frontmatter.description || frontmatter.description.includes("TODO")) errors.push("description is missing or unfinished");
  if (!/^[a-z0-9-]{1,64}$/.test(frontmatter.name || "")) errors.push("name must use lowercase letters, digits, and hyphens only");
  if (!metadataText.includes(`$${SKILL_NAME}`)) errors.push("default_prompt must mention the skill with $skill-name");
  if (skillText.includes("TODO")) errors.push("SKILL.md still contains TODO markers");
  if (skillText.split(/\r?\n/).length > 500) errors.push("SKILL.md must stay below 500 lines");

  const required = [
    "references/content-workflow.md",
    "references/quality-gate.md",
    "references/style-presets.md",
    "references/author-profile.md",
    "references/publishing-workflow.md",
    "references/safety.md",
    "references/api-contracts.md",
    "scripts/wechat-pipeline.mjs",
    "scripts/content-quality.mjs",
  ];
  for (const relativePath of required) {
    try {
      await fs.access(path.join(skillDir, relativePath));
    } catch {
      errors.push(`missing required resource: ${relativePath}`);
    }
  }

  if (errors.length) throw new Error(errors.join("; "));
  return {
    success: true,
    skill: SKILL_NAME,
    skillPath,
    lineCount: skillText.split(/\r?\n/).length,
    requiredResources: required.length,
  };
}

try {
  process.stdout.write(`${JSON.stringify(await validateSkill(), null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({ success: false, message: error.message }, null, 2)}\n`);
  process.exitCode = 1;
}
