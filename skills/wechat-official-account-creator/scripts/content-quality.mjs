// Adapted from 851dfbc4 under MIT. The evaluator is pure. The CLI is limited to the pinned example.
import {parseFrontmatter} from "../../../scripts/markdown.mjs";

import {inspectQuote} from "../../../scripts/quote.mjs";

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
  const prose = body.split(/\r?\n/).filter(line => !/^\s*(?:#|!\[)/.test(line)).join("\n");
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
    const {exact, partial, review} = inspectQuote(prose, phrase);
    const name = `mustKeep:${phrase}`;
    check(name, exact >= 0, partial >= 0 ? "请核对完整数字和正负号" : "必须原样保留："+phrase);
    if (review >= 0) {
      warnings.push({ name, code: "QUOTE_CONTEXT", detail: "字面匹配，请检查完整单词或前面的否定词" });
    }
    if (exact >= 0 && partial >= 0) {
      warnings.push({ name, detail: "另有一处只匹配了数字的一部分，请确认引用位置" });
    }
  }

  const viewpointKeywords = brief?.viewpointKeywords || [];
  if (viewpointKeywords.length) {
    const matched = viewpointKeywords.filter((keyword) => includesNormalized(prose, keyword));
    check(
      "viewpoint.keywords",
      matched.length === viewpointKeywords.length,
      `缺少观点关键词：${viewpointKeywords.filter((keyword) => !matched.includes(keyword)).join("、")}`,
    );
  }

  for (const claim of brief?.forbiddenClaims || []) {
    check(`forbidden:${claim}`, !includesNormalized(markdown, claim), `出现了用户禁止表达的内容：${claim}`);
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

  if ((brief?.privacyExclusions || []).some(term => term && includesNormalized(markdown, term))) {
    check("privacy.literal", false, "命中隐私排除词，请人工核对");
  }
  return {
    humanReviewRequired: true,
    success: errors.length === 0,
    status: errors.length ? "needs_revision" :
      warnings.some(item => item.code === "QUOTE_CONTEXT") ? "needs_review" : "passed",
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

import {isMain} from "../../../scripts/entry.mjs";
if (isMain(import.meta.url)) {
  const {cli,invalid}=await import("../../../scripts/guards.mjs");
  await cli(async()=>{
    const args=process.argv.slice(2);
    const sample=["--file","examples/life-story/article.md","--brief","examples/life-story/brief.json"];
    if (args.length && JSON.stringify(args)!==JSON.stringify(sample)) invalid();
    const {loadExample}=await import("../../../scripts/files.mjs");
    const files=await loadExample();
    console.log(JSON.stringify(evaluateContent({markdown:files["article.md"].toString(),brief:JSON.parse(files["brief.json"])})));
  });
}
