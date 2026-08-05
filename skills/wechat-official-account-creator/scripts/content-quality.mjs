#!/usr/bin/env node

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { parseFrontmatter } from "./wechat-pipeline.mjs";

const GENERIC_PATTERNS = [
  { label: "空泛时代开场", pattern: /在这个.{0,12}时代/g },
  { label: "模板化总结", pattern: /总而言之|综上所述/g },
  { label: "机械升华", pattern: /这不仅.{0,40}更是/g },
  { label: "模糊归因", pattern: /有人说|有研究表明|业内人士认为/g },
  { label: "营销套话", pattern: /颠覆性|赋能|引领潮流|重塑未来/g },
];

function countMatches(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

function includesNormalized(text, expected) {
  return text.replace(/\s+/g, "").includes(String(expected).replace(/\s+/g, ""));
}

export function evaluateContent({ markdown, brief }) {
  const { data: frontmatter, body } = parseFrontmatter(markdown);
  const errors = [];
  const warnings = [];
  const checks = [];

  const check = (name, passed, detail = "") => {
    checks.push({ name, passed, detail: passed ? "" : detail });
    if (!passed) errors.push({ name, detail });
  };

  check("brief.thesis", typeof brief?.thesis === "string" && brief.thesis.trim().length > 0, "brief.json 必须记录文章核心观点");
  check("brief.audience", typeof brief?.audience === "string" && brief.audience.trim().length > 0, "brief.json 必须记录目标读者");
  check("article.title", Boolean(frontmatter.title || body.match(/^#\s+.+$/m)), "文章必须有标题");
  const summary = String(frontmatter.summary || frontmatter.digest || frontmatter.description || "");
  check("article.summary", summary.length > 0 && summary.length <= 120, "摘要必须存在且不超过 120 个中文字符");
  check("article.body", body.replace(/[#*_>\s-]/g, "").length >= 80, "正文内容过短，无法形成完整公众号文章");

  for (const phrase of brief?.mustKeepVerbatim || []) {
    check(`mustKeep:${phrase}`, includesNormalized(body, phrase), `必须原样保留：${phrase}`);
  }

  const viewpointKeywords = brief?.viewpointKeywords || [];
  if (viewpointKeywords.length) {
    const matched = viewpointKeywords.filter((keyword) => includesNormalized(body, keyword));
    check(
      "viewpoint.keywords",
      matched.length === viewpointKeywords.length,
      `缺少观点关键词：${viewpointKeywords.filter((keyword) => !matched.includes(keyword)).join("、")}`,
    );
  }

  for (const claim of brief?.forbiddenClaims || []) {
    check(`forbidden:${claim}`, !includesNormalized(body, claim), `出现了用户禁止表达的内容：${claim}`);
  }

  for (const pattern of GENERIC_PATTERNS) {
    const count = countMatches(body, pattern.pattern);
    if (count > 0) warnings.push({ name: `style:${pattern.label}`, detail: `发现 ${count} 处，需人工判断是否删除` });
  }

  if ((brief?.privacyExclusions || []).length === 0) {
    warnings.push({ name: "privacy.unconfirmed", detail: "尚未记录隐私排除项；含人物、地点或儿童素材时必须主动确认" });
  }
  if (!brief?.voiceStyle) warnings.push({ name: "style.voice", detail: "尚未选择或确认文风" });
  if (!brief?.layoutStyle) warnings.push({ name: "style.layout", detail: "尚未选择或确认排版样式" });

  return {
    success: errors.length === 0,
    status: errors.length === 0 ? "passed" : "needs_revision",
    checks,
    errors,
    warnings,
    metadata: {
      title: frontmatter.title || body.match(/^#\s+(.+)$/m)?.[1] || "",
      summaryLength: summary.length,
      voiceStyle: brief?.voiceStyle || null,
      layoutStyle: brief?.layoutStyle || null,
    },
  };
}

function parseCli(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--")) throw new Error(`Unexpected argument: ${key}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${key}`);
    args[key.slice(2)] = value;
    index += 1;
  }
  return args;
}

async function main() {
  const args = parseCli(process.argv.slice(2));
  if (!args.file || !args.brief) {
    throw new Error("Usage: node content-quality.mjs --file ARTICLE.md --brief brief.json");
  }
  const articlePath = path.resolve(args.file);
  const briefPath = path.resolve(args.brief);
  const [markdown, briefText] = await Promise.all([
    fs.readFile(articlePath, "utf8"),
    fs.readFile(briefPath, "utf8"),
  ]);
  const result = evaluateContent({ markdown, brief: JSON.parse(briefText) });
  process.stdout.write(`${JSON.stringify({ ...result, articlePath, briefPath }, null, 2)}\n`);
  if (!result.success) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${JSON.stringify({ success: false, code: "QUALITY_CHECK_ERROR", message: error.message }, null, 2)}\n`);
    process.exitCode = 1;
  });
}
