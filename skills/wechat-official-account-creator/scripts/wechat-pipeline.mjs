#!/usr/bin/env node

import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";

const execFileAsync = promisify(execFile);
const LIVE_API_BASE = "https://api.weixin.qq.com";
const SCHEMA_VERSION = 1;
const TESTED_BAOYU_VERSION = "1.118.2";
const TESTED_BUN_VERSION = "1.3.14";
const ACTIVE_HTML_PATTERN = /<\s*(?:script|iframe|object|embed|form|base|meta|link)\b|\son[a-z]+\s*=|(?:href|src)\s*=\s*["']?\s*javascript:|\]\(\s*javascript:/i;
const BODY_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif"]);
const COVER_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);

class PipelineError extends Error {
  constructor(message, code = "PIPELINE_ERROR", details = undefined) {
    super(message);
    this.name = "PipelineError";
    this.code = code;
    this.details = details;
  }
}

class WechatApiError extends PipelineError {
  constructor(endpoint, data) {
    super(
      `WeChat API ${endpoint} failed (${data?.errcode ?? "unknown"}): ${data?.errmsg ?? "unknown error"}`,
      "WECHAT_API_ERROR",
      { endpoint, errcode: data?.errcode, errmsg: data?.errmsg, msgId: data?.msg_id },
    );
    this.errcode = data?.errcode;
    this.data = data;
  }
}

function usage() {
  return `Usage:
  node wechat-pipeline.mjs prepare --file ARTICLE.md [--render]
  node wechat-pipeline.mjs doctor
  node wechat-pipeline.mjs connect [--account ALIAS]
  node wechat-pipeline.mjs drafts [--query TEXT] [--offset N] [--count N]
  node wechat-pipeline.mjs draft-get --media-id MEDIA_ID
  node wechat-pipeline.mjs draft --file ARTICLE.md --confirm BUNDLE_HASH
  node wechat-pipeline.mjs draft-update --file ARTICLE.md --media-id MEDIA_ID --confirm BUNDLE_HASH
  node wechat-pipeline.mjs adopt-draft --file ARTICLE.md --media-id MEDIA_ID --confirm BUNDLE_HASH
  node wechat-pipeline.mjs publish-only --file ARTICLE.md --confirm BUNDLE_HASH
  node wechat-pipeline.mjs publish-and-mass --file ARTICLE.md --confirm BUNDLE_HASH
  node wechat-pipeline.mjs reconcile-mass --file ARTICLE.md --confirm BUNDLE_HASH
  node wechat-pipeline.mjs resume-publish --file ARTICLE.md
  node wechat-pipeline.mjs resume-mass --file ARTICLE.md
  node wechat-pipeline.mjs audience
  node wechat-pipeline.mjs status [--file ARTICLE.md]

Common flags:
  --project-root PATH       Project containing .wechat-publish/config.json
  --config PATH             Override the project config path
  --account ALIAS           WeChat account alias from EXTEND.md
  --set-default             Make the connected account the reusable default
  --theme NAME              Override configured Markdown theme
  --color COLOR             Override configured primary color
  --cover PATH              Override frontmatter cover
  --query TEXT              Search cached/fetched draft title, author, or digest
  --offset N                Draft list offset (default: 0)
  --count N                 Draft page size, 1-20 (default: 20)
  --scan-limit N            Maximum remote drafts scanned for a search
  --index N                 Article index inside a multi-article draft (default: 0)
  --intent ACTION           Build an action-scoped confirmation during prepare
  --poll-interval-ms N      Status polling interval
  --timeout-ms N            Status polling timeout
  --test-mode               Permit a local mock API base; never use for live publishing
  --api-base-url URL        Mock API base, valid only with --test-mode
`;
}

export function parseArgs(argv) {
  const action = argv[0];
  if (!action || action === "--help" || action === "-h") {
    return { action: "help" };
  }

  const args = { action };
  const booleans = new Set(["render", "test-mode", "include-content", "set-default"]);
  for (let index = 1; index < argv.length; index += 1) {
    const raw = argv[index];
    if (!raw.startsWith("--")) {
      throw new PipelineError(`Unexpected positional argument: ${raw}`, "INVALID_ARGUMENT");
    }
    const key = raw.slice(2);
    if (booleans.has(key)) {
      args[toCamel(key)] = true;
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new PipelineError(`Missing value for --${key}`, "INVALID_ARGUMENT");
    }
    args[toCamel(key)] = value;
    index += 1;
  }
  return args;
}

function toCamel(value) {
  return value.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function now() {
  return new Date().toISOString();
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readJson(filePath, fallback) {
  if (!(await exists(filePath))) return structuredClone(fallback);
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    throw new PipelineError(`Invalid JSON file: ${filePath}: ${error.message}`, "INVALID_JSON");
  }
}

async function writeJsonAtomic(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await fs.rename(tempPath, filePath);
}

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (/token|secret|credential/i.test(key)) return [key, "[REDACTED]"];
    return [key, redact(item)];
  }));
}

async function appendAudit(auditPath, event, details = {}) {
  await fs.mkdir(path.dirname(auditPath), { recursive: true });
  const record = redact({ timestamp: now(), event, ...details });
  await fs.appendFile(auditPath, `${JSON.stringify(record)}\n`, { mode: 0o600 });
}

function stripQuotes(value) {
  const text = String(value ?? "").trim();
  if (
    text.length >= 2
    && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
  ) {
    return text.slice(1, -1);
  }
  return text;
}

export function parseFrontmatter(markdown) {
  if (!markdown.startsWith("---")) return { data: {}, body: markdown };
  const match = markdown.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/);
  if (!match) return { data: {}, body: markdown };
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const separator = line.indexOf(":");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const value = stripQuotes(line.slice(separator + 1));
    data[key] = value;
  }
  return { data, body: markdown.slice(match[0].length) };
}

function isRemoteRef(value) {
  return /^(?:https?:|data:|blob:|wxfile:|#)/i.test(value);
}

function normalizeMarkdownRef(value) {
  let ref = stripQuotes(value).trim();
  if (ref.startsWith("<") && ref.endsWith(">")) ref = ref.slice(1, -1);
  const titleMatch = ref.match(/^(.*?)\s+["'][^"']*["']$/);
  if (titleMatch) ref = titleMatch[1].trim();
  try {
    return decodeURIComponent(ref);
  } catch {
    return ref;
  }
}

function extractImageRefs(markdown) {
  const refs = new Set();
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const ref = normalizeMarkdownRef(match[1]);
    if (ref) refs.add(ref);
  }
  for (const match of markdown.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    const ref = normalizeMarkdownRef(match[1]);
    if (ref) refs.add(ref);
  }
  return [...refs];
}

function assertSafeArticleInputs(markdown, coverPath) {
  if (ACTIVE_HTML_PATTERN.test(markdown)) {
    throw new PipelineError(
      "Article contains active HTML or a javascript: URL; remove it before preparing",
      "UNSAFE_ARTICLE_HTML",
    );
  }
  const imageRefs = extractImageRefs(markdown);
  const nonLocal = imageRefs.filter((ref) => isRemoteRef(ref));
  if (nonLocal.length) {
    throw new PipelineError(
      "Body images must be local files so the reviewed bytes cannot change before publication",
      "NON_LOCAL_ARTICLE_IMAGE",
      { refs: nonLocal },
    );
  }
  const unsupportedBody = imageRefs.filter((ref) => !BODY_IMAGE_EXTENSIONS.has(path.extname(ref).toLowerCase()));
  if (unsupportedBody.length) {
    throw new PipelineError(
      "Body images must use JPG, PNG, or GIF",
      "UNSUPPORTED_ARTICLE_IMAGE",
      { refs: unsupportedBody },
    );
  }
  if (!COVER_IMAGE_EXTENSIONS.has(path.extname(coverPath).toLowerCase())) {
    throw new PipelineError("Cover image must use JPG or PNG", "UNSUPPORTED_COVER_IMAGE", { coverPath });
  }
}

function resolveProjectPath(value, baseDir) {
  if (!value) return undefined;
  return path.resolve(baseDir, value);
}

async function resolveBaoyuWechatApiScript(projectRoot, configuredPath) {
  if (configuredPath) {
    return path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(projectRoot, configuredPath);
  }

  const candidates = [
    process.env.BAOYU_WECHAT_API_SCRIPT,
    path.join(projectRoot, "vendor", "baoyu-post-to-wechat", "scripts", "wechat-api.ts"),
    path.join(os.homedir(), ".codex", "skills", "baoyu-post-to-wechat", "scripts", "wechat-api.ts"),
    path.join(os.homedir(), ".claude", "skills", "baoyu-post-to-wechat", "scripts", "wechat-api.ts"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (await exists(resolved)) return resolved;
  }
  return path.resolve(candidates[0]);
}

export async function resolveConfig(args) {
  const projectRoot = path.resolve(args.projectRoot || process.cwd());
  const configPath = path.resolve(args.config || path.join(projectRoot, ".wechat-publish", "config.json"));
  const defaults = {
    schemaVersion: SCHEMA_VERSION,
    accountLabel: "默认公众号",
    defaultAccount: "",
    defaultTheme: "default",
    defaultColor: "",
    defaultAuthor: "",
    needOpenComment: 1,
    onlyFansCanComment: 0,
    requireQualityGate: false,
    requireRenderedPreview: true,
    baoyuWechatApiScript: "",
    baoyuRuntime: "auto",
    themeSource: "",
    themeInstallTarget: "",
    stateFile: ".wechat-publish/state.json",
    auditFile: ".wechat-publish/audit.jsonl",
    pollIntervalMs: 5000,
    timeoutMs: 600000,
    massReconcileDelayMs: 65000,
    draftScanLimit: 200,
  };
  const stored = await readJson(configPath, {});
  const config = { ...defaults, ...stored };
  config.projectRoot = projectRoot;
  config.configPath = configPath;
  config.stateFile = path.resolve(projectRoot, args.stateFile || config.stateFile);
  config.auditFile = path.resolve(projectRoot, args.auditFile || config.auditFile);
  config.baoyuWechatApiScript = await resolveBaoyuWechatApiScript(
    projectRoot,
    args.baoyuWechatApiScript || config.baoyuWechatApiScript,
  );
  config.themeSource = config.themeSource ? path.resolve(projectRoot, config.themeSource) : "";
  config.themeInstallTarget = config.themeInstallTarget ? path.resolve(projectRoot, config.themeInstallTarget) : "";
  config.defaultTheme = args.theme || config.defaultTheme;
  config.defaultColor = args.color ?? config.defaultColor;
  config.defaultAccount = args.account ?? config.defaultAccount;
  config.baoyuRuntime = args.baoyuRuntime || config.baoyuRuntime;
  if (args.account === undefined && !config.defaultAccount && await exists(config.stateFile)) {
    const priorState = await readJson(config.stateFile, {});
    const connectedAccounts = Object.keys(priorState.accounts || {});
    config.defaultAccount = priorState.defaultAccount
      || (connectedAccounts.length === 1 ? connectedAccounts[0] : "");
  }
  config.pollIntervalMs = toPositiveInteger(args.pollIntervalMs, config.pollIntervalMs, "poll interval");
  config.timeoutMs = toPositiveInteger(args.timeoutMs, config.timeoutMs, "timeout");
  config.draftScanLimit = toPositiveInteger(args.scanLimit, config.draftScanLimit, "draft scan limit");
  return config;
}

function toPositiveInteger(value, fallback, label) {
  if (value === undefined || value === "") return Number(fallback);
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new PipelineError(`${label} must be a positive integer`, "INVALID_ARGUMENT");
  }
  return parsed;
}

export async function prepareManifest(fileArg, config, overrides = {}) {
  if (!fileArg) throw new PipelineError("--file is required", "MISSING_FILE");
  const articlePath = path.resolve(config.projectRoot, fileArg);
  if (!(await exists(articlePath))) {
    throw new PipelineError(`Article not found: ${articlePath}`, "MISSING_FILE");
  }
  const articleBytes = await fs.readFile(articlePath);
  const markdown = articleBytes.toString("utf8");
  const { data: frontmatter, body } = parseFrontmatter(markdown);
  const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = overrides.title || frontmatter.title || heading;
  if (!title) throw new PipelineError("Article title is missing", "MISSING_TITLE");

  const articleDir = path.dirname(articlePath);
  const configuredBrief = overrides.brief || frontmatter.brief || path.join(articleDir, "brief.json");
  const briefPath = configuredBrief
    ? (path.isAbsolute(configuredBrief) ? configuredBrief : path.resolve(articleDir, configuredBrief))
    : "";
  const briefBytes = briefPath && await exists(briefPath) ? await fs.readFile(briefPath) : null;
  const rawCover = overrides.cover
    || frontmatter.coverImage
    || frontmatter.featureImage
    || frontmatter.cover
    || frontmatter.image;
  const coverPath = rawCover && !isRemoteRef(rawCover) ? resolveProjectPath(rawCover, articleDir) : rawCover || "";
  if (!coverPath || isRemoteRef(coverPath)) {
    throw new PipelineError("A local cover image is required", "MISSING_COVER");
  }
  assertSafeArticleInputs(markdown, coverPath);

  const localRefs = new Set(extractImageRefs(body).map((ref) => resolveProjectPath(ref, articleDir)));
  localRefs.add(coverPath);
  const assetPaths = [...localRefs].sort();
  const missing = [];
  const assets = [];
  for (const assetPath of assetPaths) {
    if (!(await exists(assetPath))) {
      missing.push(assetPath);
      continue;
    }
    const bytes = await fs.readFile(assetPath);
    assets.push({
      path: assetPath,
      relativePath: path.relative(config.projectRoot, assetPath),
      size: bytes.length,
      sha256: sha256(bytes),
    });
  }
  if (missing.length) {
    throw new PipelineError(`Missing local article assets: ${missing.join(", ")}`, "MISSING_ASSET", { missing });
  }

  let themeSource = null;
  if (config.themeSource) {
    if (!(await exists(config.themeSource))) {
      throw new PipelineError(`Theme source not found: ${config.themeSource}`, "MISSING_THEME");
    }
    const themeBytes = await fs.readFile(config.themeSource);
    themeSource = {
      path: config.themeSource,
      size: themeBytes.length,
      sha256: sha256(themeBytes),
    };
  }

  const digest = overrides.summary || frontmatter.digest || frontmatter.summary || frontmatter.description || "";
  const sourceUrl = overrides.sourceUrl
    || frontmatter.sourceUrl
    || frontmatter.contentSourceUrl
    || frontmatter.content_source_url
    || "";
  const account = String(overrides.account ?? config.defaultAccount ?? "") || "default";
  const needOpenComment = Number(config.needOpenComment ?? 1);
  const onlyFansCanComment = Number(config.onlyFansCanComment ?? 0);
  const hashInput = {
    article: { path: articlePath, sha256: sha256(articleBytes) },
    brief: briefBytes ? { sha256: sha256(briefBytes) } : null,
    assets: assets.map(({ relativePath, size, sha256: digest }) => ({ relativePath, size, sha256: digest })),
    theme: config.defaultTheme,
    color: config.defaultColor,
    themeSource: themeSource ? { size: themeSource.size, sha256: themeSource.sha256 } : null,
    account,
    title,
    author: overrides.author || frontmatter.author || config.defaultAuthor || "",
    digest,
    sourceUrl,
    needOpenComment,
    onlyFansCanComment,
  };

  return {
    schemaVersion: SCHEMA_VERSION,
    preparedAt: now(),
    projectRoot: config.projectRoot,
    articlePath,
    briefPath: briefBytes ? briefPath : "",
    title,
    author: overrides.author || frontmatter.author || config.defaultAuthor || "",
    digest,
    sourceUrl,
    coverPath,
    theme: config.defaultTheme,
    color: config.defaultColor,
    account,
    accountLabel: config.accountLabel,
    needOpenComment,
    onlyFansCanComment,
    assets,
    themeSource,
    bundleHash: sha256(JSON.stringify(hashInput)),
  };
}

async function syncTheme(config) {
  if (!config.themeSource || !config.themeInstallTarget) return { configured: false, changed: false };
  const sourceBytes = await fs.readFile(config.themeSource);
  const targetBytes = (await exists(config.themeInstallTarget)) ? await fs.readFile(config.themeInstallTarget) : null;
  if (targetBytes && sha256(sourceBytes) === sha256(targetBytes)) {
    return { configured: true, changed: false, target: config.themeInstallTarget };
  }
  await fs.mkdir(path.dirname(config.themeInstallTarget), { recursive: true });
  await fs.copyFile(config.themeSource, config.themeInstallTarget);
  return { configured: true, changed: true, target: config.themeInstallTarget };
}

async function hasCommand(command) {
  try {
    await execFileAsync(command, ["--version"], { maxBuffer: 1024 * 1024 });
    return true;
  } catch {
    return false;
  }
}

async function resolveBaoyuInvocation(config, scriptPath, scriptArgs) {
  const runtime = String(config.baoyuRuntime || process.env.BAOYU_RUNTIME || "auto").toLowerCase();
  if (runtime === "node") return { command: process.execPath, args: [scriptPath, ...scriptArgs], runtime: "node" };
  if (runtime === "bun") return { command: "bun", args: [scriptPath, ...scriptArgs], runtime: "bun" };
  if (runtime === "npx-bun") {
    return {
      command: "npx",
      args: ["-y", `bun@${TESTED_BUN_VERSION}`, scriptPath, ...scriptArgs],
      runtime: "npx-bun",
      runtimeVersion: TESTED_BUN_VERSION,
    };
  }
  if (runtime !== "auto") {
    throw new PipelineError(`Unsupported baoyuRuntime: ${runtime}`, "INVALID_CONFIG");
  }
  if (await hasCommand("bun")) return { command: "bun", args: [scriptPath, ...scriptArgs], runtime: "bun" };
  throw new PipelineError(
    "Bun is required for the baoyu TypeScript runtime. Install Bun, or explicitly set baoyuRuntime to npx-bun to use the pinned fallback",
    "MISSING_BAOYU_RUNTIME",
    { testedBunVersion: TESTED_BUN_VERSION },
  );
}

async function runBaoyuScript(config, scriptPath, scriptArgs) {
  const invocation = await resolveBaoyuInvocation(config, scriptPath, scriptArgs);
  const { stdout, stderr } = await execFileAsync(invocation.command, invocation.args, {
    cwd: config.projectRoot,
    env: process.env,
    maxBuffer: 16 * 1024 * 1024,
  });
  return { stdout, stderr, runtime: invocation.runtime };
}

async function runBaoyu(config, manifest, { dryRun = false } = {}) {
  if (!(await exists(config.baoyuWechatApiScript))) {
    throw new PipelineError(`baoyu WeChat API script not found: ${config.baoyuWechatApiScript}`, "MISSING_DEPENDENCY");
  }
  const commandArgs = [config.baoyuWechatApiScript, manifest.articlePath, "--theme", manifest.theme];
  if (manifest.color) commandArgs.push("--color", manifest.color);
  if (manifest.coverPath) commandArgs.push("--cover", manifest.coverPath);
  if (manifest.account) commandArgs.push("--account", manifest.account);
  if (dryRun) commandArgs.push("--dry-run");

  try {
    const { stdout, stderr, runtime } = await runBaoyuScript(config, commandArgs[0], commandArgs.slice(1));
    const output = JSON.parse(stdout.trim());
    return { output, runtime, diagnostics: stderr.trim().split(/\r?\n/).filter(Boolean).slice(-12) };
  } catch (error) {
    const details = {
      exitCode: error.code,
      stderr: String(error.stderr || "").trim().split(/\r?\n/).filter(Boolean).slice(-20),
    };
    throw new PipelineError(`baoyu draft command failed: ${details.stderr.at(-1) || error.message}`, "DRAFT_COMMAND_FAILED", details);
  }
}

export function isValidPreviewRender(output) {
  return Boolean(
    output
    && typeof output.htmlPath === "string"
    && output.htmlPath.length > 0
    && Number.isFinite(Number(output.contentLength))
    && Number(output.contentLength) > 0
    && typeof output.title === "string"
    && output.title.trim().length > 0,
  );
}

async function loadState(config) {
  const state = await readJson(config.stateFile, { schemaVersion: SCHEMA_VERSION, articles: {}, files: {} });
  if (state.schemaVersion !== SCHEMA_VERSION) {
    throw new PipelineError(`Unsupported state schema: ${state.schemaVersion}`, "STATE_SCHEMA_MISMATCH");
  }
  state.articles ||= {};
  state.files ||= {};
  state.accounts ||= {};
  state.drafts ||= {};
  state.preparations ||= {};
  return state;
}

function ensureArticleRecord(state, manifest) {
  const record = state.articles[manifest.bundleHash] || {
    bundleHash: manifest.bundleHash,
    articlePath: manifest.articlePath,
    title: manifest.title,
    author: manifest.author,
    coverPath: manifest.coverPath,
    theme: manifest.theme,
    color: manifest.color,
    account: manifest.account,
    accountLabel: manifest.accountLabel,
    createdAt: now(),
  };
  record.updatedAt = now();
  state.articles[manifest.bundleHash] = record;
  state.files[manifest.articlePath] = manifest.bundleHash;
  return record;
}

async function saveState(config, state) {
  await writeJsonAtomic(config.stateFile, state);
}

function confirmationContext(action, manifest, context = {}) {
  const value = {
    action,
    account: manifest.account || "default",
    bundleHash: manifest.bundleHash,
  };
  if (context.mediaId) value.mediaId = String(context.mediaId);
  if (context.index !== undefined) value.index = Number(context.index);
  if (context.audience) value.audience = String(context.audience);
  return value;
}

export function buildConfirmationToken(action, manifest, context = {}) {
  const scope = confirmationContext(action, manifest, context);
  return `${action}:${sha256(JSON.stringify(scope))}`;
}

function assertConfirmation(manifest, confirmation, action, context = {}) {
  const expected = buildConfirmationToken(action, manifest, context);
  if (!confirmation || confirmation !== expected) {
    throw new PipelineError(
      `${action} confirmation is missing, stale, or scoped to a different action or target; prepare and reconfirm`,
      "CONFIRMATION_REQUIRED",
      { action, scope: confirmationContext(action, manifest, context) },
    );
  }
}

function assertRenderedPreparation(config, state, manifest) {
  if (!config.requireRenderedPreview) return;
  if (!state.preparations?.[manifest.bundleHash]?.renderedAt) {
    throw new PipelineError(
      "The exact bundle has no successful rendered preview; run prepare --render and review it first",
      "RENDERED_PREVIEW_REQUIRED",
      { bundleHash: manifest.bundleHash },
    );
  }
}

async function loadCredentials(config, account, testMode) {
  if (testMode) return { appId: "mock-app-id", appSecret: "mock-app-secret", source: "test-mode" };
  const modulePath = path.join(path.dirname(config.baoyuWechatApiScript), "wechat-extend-config.ts");
  if (!(await exists(modulePath))) {
    throw new PipelineError(`Credential helper not found: ${modulePath}`, "MISSING_DEPENDENCY");
  }
  const module = await import(pathToFileURL(modulePath).href);
  const previousCwd = process.cwd();
  try {
    process.chdir(config.projectRoot);
    const extendConfig = module.loadWechatExtendConfig();
    const resolvedAccount = module.resolveAccount(extendConfig, account || undefined);
    const credentials = module.loadCredentials(resolvedAccount);
    return { appId: credentials.appId, appSecret: credentials.appSecret, source: credentials.source };
  } finally {
    process.chdir(previousCwd);
  }
}

function apiUrl(baseUrl, endpoint, accessToken) {
  const url = new URL(endpoint, `${baseUrl}/`);
  if (accessToken) url.searchParams.set("access_token", accessToken);
  return url;
}

async function fetchJson(url, options, endpoint) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new PipelineError(`Network result is ambiguous for ${endpoint}: ${error.message}`, "AMBIGUOUS_NETWORK_RESULT", { endpoint });
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new PipelineError(`Non-JSON response from ${endpoint} (${response.status})`, "INVALID_API_RESPONSE", { endpoint, status: response.status });
  }
  if (!response.ok) {
    throw new PipelineError(`HTTP ${response.status} from ${endpoint}`, "WECHAT_HTTP_ERROR", { endpoint, status: response.status });
  }
  return data;
}

export async function createWechatApi(config, args) {
  const testMode = Boolean(args.testMode);
  if (args.apiBaseUrl && !testMode) {
    throw new PipelineError("--api-base-url is permitted only with --test-mode", "UNSAFE_API_BASE");
  }
  if (testMode && !args.apiBaseUrl) {
    throw new PipelineError(
      "--test-mode requires an explicit loopback --api-base-url",
      "MISSING_TEST_API_BASE",
    );
  }
  if (testMode) {
    const testUrl = new URL(args.apiBaseUrl);
    const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
    if (!loopbackHosts.has(testUrl.hostname)) {
      throw new PipelineError(
        "Test mode may connect only to a loopback mock API",
        "UNSAFE_TEST_API_BASE",
      );
    }
  }
  const baseUrl = args.apiBaseUrl || LIVE_API_BASE;
  if (!testMode && baseUrl !== LIVE_API_BASE) {
    throw new PipelineError("Live mode must use the official WeChat API base", "UNSAFE_API_BASE");
  }
  const credentials = await loadCredentials(config, args.account, testMode);
  const tokenData = await fetchJson(apiUrl(baseUrl, "/cgi-bin/stable_token"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      grant_type: "client_credential",
      appid: credentials.appId,
      secret: credentials.appSecret,
      force_refresh: false,
    }),
  }, "/cgi-bin/stable_token");
  if (tokenData.errcode) throw new WechatApiError("/cgi-bin/stable_token", tokenData);
  if (!tokenData.access_token) {
    throw new PipelineError("No access_token in WeChat response", "INVALID_API_RESPONSE");
  }
  const accessToken = tokenData.access_token;
  const accountFingerprint = sha256(credentials.appId).slice(0, 16);

  return {
    credentialSource: credentials.source,
    accountFingerprint,
    async post(endpoint, body, { allowErrCodes = [] } = {}) {
      const data = await fetchJson(apiUrl(baseUrl, endpoint, accessToken), {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(body),
      }, endpoint);
      if (data.errcode && !allowErrCodes.includes(data.errcode)) throw new WechatApiError(endpoint, data);
      return data;
    },
    async get(endpoint, query = {}) {
      const url = apiUrl(baseUrl, endpoint, accessToken);
      for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
      const data = await fetchJson(url, { method: "GET" }, endpoint);
      if (data.errcode) throw new WechatApiError(endpoint, data);
      return data;
    },
    async upload(endpoint, filePath, query = {}) {
      const bytes = await fs.readFile(filePath);
      const extension = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
      };
      if (!mimeTypes[extension]) {
        throw new PipelineError(`Unsupported WeChat upload image: ${filePath}`, "UNSUPPORTED_UPLOAD_IMAGE");
      }
      const form = new FormData();
      form.append("media", new Blob([bytes], { type: mimeTypes[extension] }), path.basename(filePath));
      const url = apiUrl(baseUrl, endpoint, accessToken);
      for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
      const data = await fetchJson(url, { method: "POST", body: form }, endpoint);
      if (data.errcode) throw new WechatApiError(endpoint, data);
      return data;
    },
  };
}

function accountKey(config, args) {
  return String(args.account ?? config.defaultAccount ?? "default") || "default";
}

function normalizedAccountLabel(config, args) {
  return String(args.accountLabel || config.accountLabel || accountKey(config, args));
}

function assertAccountFingerprint(state, key, api) {
  const existing = state.accounts[key];
  if (existing?.fingerprint && existing.fingerprint !== api.accountFingerprint) {
    throw new PipelineError(
      `The credentials for account ${key} do not match the previously connected Official Account`,
      "ACCOUNT_BINDING_MISMATCH",
      { account: key },
    );
  }
}

function rememberAccount(state, config, args, api, extra = {}) {
  const key = accountKey(config, args);
  assertAccountFingerprint(state, key, api);
  const previous = state.accounts[key] || {};
  state.accounts[key] = {
    ...previous,
    key,
    label: normalizedAccountLabel(config, args),
    fingerprint: api.accountFingerprint,
    credentialSource: api.credentialSource,
    connectedAt: previous.connectedAt || now(),
    lastVerifiedAt: now(),
    ...extra,
  };
  return state.accounts[key];
}

function toNonNegativeInteger(value, fallback, label) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new PipelineError(`${label} must be a non-negative integer`, "INVALID_ARGUMENT");
  }
  return parsed;
}

function toDraftPageSize(value, fallback = 20) {
  const parsed = toPositiveInteger(value, fallback, "draft count");
  if (parsed > 20) throw new PipelineError("draft count must be between 1 and 20", "INVALID_ARGUMENT");
  return parsed;
}

function normalizeRemoteDraft(item, { includeContent = false } = {}) {
  const articles = (item?.content?.news_item || []).map((article, index) => ({
    index,
    articleType: article.article_type || "news",
    title: article.title || "",
    author: article.author || "",
    digest: article.digest || "",
    ...(includeContent ? { content: article.content || "" } : {}),
    contentSourceUrl: article.content_source_url || "",
    thumbMediaId: article.thumb_media_id || "",
    needOpenComment: article.need_open_comment ?? 0,
    onlyFansCanComment: article.only_fans_can_comment ?? 0,
    url: article.url || "",
  }));
  return {
    mediaId: item?.media_id || "",
    updateTime: item?.update_time || null,
    updatedAt: item?.update_time ? new Date(Number(item.update_time) * 1000).toISOString() : null,
    articleCount: articles.length,
    articles,
  };
}

function draftMatches(draft, query) {
  const needle = String(query || "").trim().toLocaleLowerCase();
  if (!needle) return true;
  return draft.articles.some((article) => [article.title, article.author, article.digest]
    .some((value) => String(value || "").toLocaleLowerCase().includes(needle)));
}

function cacheDraft(state, config, args, draft) {
  if (!draft.mediaId) return;
  state.drafts[draft.mediaId] = {
    ...draft,
    account: accountKey(config, args),
    cachedAt: now(),
  };
}

async function doConnect(args) {
  const config = await resolveConfig(args);
  const state = await loadState(config);
  const api = await createWechatApi(config, args);
  const count = await api.get("/cgi-bin/draft/count");
  const binding = rememberAccount(state, config, args, api, {
    capabilities: { draftsApi: true },
    remoteDraftCount: count.total_count ?? null,
  });
  if (!state.defaultAccount || args.setDefault) state.defaultAccount = binding.key;
  await saveState(config, state);
  await appendAudit(config.auditFile, "account_connected", {
    account: binding.key,
    accountLabel: binding.label,
    remoteDraftCount: binding.remoteDraftCount,
  });
  return {
    success: true,
    action: "connect",
    account: binding.key,
    accountLabel: binding.label,
    connected: true,
    defaultAccount: state.defaultAccount,
    isDefault: state.defaultAccount === binding.key,
    remoteDraftCount: binding.remoteDraftCount,
    credentialSource: binding.credentialSource,
    note: "Credentials and access tokens are not stored in project state",
  };
}

async function doDrafts(args) {
  const config = await resolveConfig(args);
  const state = await loadState(config);
  const api = await createWechatApi(config, args);
  const offset = toNonNegativeInteger(args.offset, 0, "draft offset");
  const pageSize = toDraftPageSize(args.count, 20);
  const includeContent = Boolean(args.includeContent);
  const search = String(args.query || "").trim();
  const scanLimit = toPositiveInteger(args.scanLimit, config.draftScanLimit, "draft scan limit");
  const collected = [];
  let cursor = search ? 0 : offset;
  let totalCount = null;

  do {
    const remaining = search ? Math.min(20, scanLimit - collected.length) : pageSize;
    if (remaining <= 0) break;
    const page = await api.post("/cgi-bin/draft/batchget", {
      offset: cursor,
      count: remaining,
      no_content: includeContent ? 0 : 1,
    });
    totalCount = page.total_count ?? totalCount;
    const normalized = (page.item || []).map((item) => normalizeRemoteDraft(item, { includeContent }));
    collected.push(...normalized);
    cursor += normalized.length;
    if (!search || normalized.length === 0 || cursor >= Number(totalCount || 0)) break;
  } while (collected.length < scanLimit);

  const drafts = collected.filter((draft) => draftMatches(draft, search));
  const binding = rememberAccount(state, config, args, api, {
    capabilities: { draftsApi: true },
    remoteDraftCount: totalCount,
  });
  for (const draft of collected) cacheDraft(state, config, args, draft);
  await saveState(config, state);
  await appendAudit(config.auditFile, "drafts_indexed", {
    account: binding.key,
    fetched: collected.length,
    matched: drafts.length,
    query: search || undefined,
  });
  return {
    success: true,
    action: "drafts",
    account: binding.key,
    accountLabel: binding.label,
    totalCount,
    fetched: collected.length,
    matched: drafts.length,
    query: search || null,
    drafts,
  };
}

async function doDraftGet(args) {
  if (!args.mediaId) throw new PipelineError("--media-id is required", "INVALID_ARGUMENT");
  const config = await resolveConfig(args);
  const state = await loadState(config);
  const api = await createWechatApi(config, args);
  const response = await api.post("/cgi-bin/draft/get", { media_id: args.mediaId });
  const draft = normalizeRemoteDraft({
    media_id: args.mediaId,
    update_time: response.update_time,
    content: { news_item: response.news_item || response.content?.news_item || [] },
  }, { includeContent: true });
  const binding = rememberAccount(state, config, args, api, { capabilities: { draftsApi: true } });
  cacheDraft(state, config, args, draft);
  await saveState(config, state);
  await appendAudit(config.auditFile, "draft_fetched", { account: binding.key, mediaId: args.mediaId, articleCount: draft.articleCount });
  return { success: true, action: "draft-get", account: binding.key, accountLabel: binding.label, draft };
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function pollPublish(api, publishId, config) {
  const deadline = Date.now() + config.timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await api.post("/cgi-bin/freepublish/get", { publish_id: publishId });
    if (last.publish_status === 0) {
      return { status: "published", response: last };
    }
    if (last.publish_status !== 1) {
      return { status: "failed", response: last };
    }
    await sleep(config.pollIntervalMs);
  }
  return { status: "publishing", response: last, timedOut: true };
}

async function pollMass(api, msgId, config) {
  const deadline = Date.now() + config.timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await api.post("/cgi-bin/message/mass/get", { msg_id: String(msgId) });
    if (last.msg_status === "SEND_SUCCESS") return { status: "sent", response: last };
    if (last.msg_status && last.msg_status !== "SENDING") return { status: "failed", response: last };
    await sleep(config.pollIntervalMs);
  }
  return { status: "sending", response: last, timedOut: true };
}

function publicManifest(manifest) {
  return {
    articlePath: manifest.articlePath,
    briefPath: manifest.briefPath,
    title: manifest.title,
    author: manifest.author,
    digest: manifest.digest,
    sourceUrl: manifest.sourceUrl,
    coverPath: manifest.coverPath,
    theme: manifest.theme,
    color: manifest.color,
    account: manifest.account,
    accountLabel: manifest.accountLabel,
    needOpenComment: manifest.needOpenComment,
    onlyFansCanComment: manifest.onlyFansCanComment,
    assetCount: manifest.assets.length,
    bundleHash: manifest.bundleHash,
  };
}

async function prepareContext(args) {
  const config = await resolveConfig(args);
  const manifest = await prepareManifest(args.file, config, args);
  return { config, manifest };
}

function preparedConfirmation(args, manifest) {
  if (!args.intent) return null;
  const intent = String(args.intent);
  const supported = new Set([
    "draft",
    "draft-update",
    "adopt-draft",
    "publish-only",
    "publish-and-mass",
    "reconcile-mass",
  ]);
  if (!supported.has(intent)) {
    throw new PipelineError(`Unsupported confirmation intent: ${intent}`, "INVALID_CONFIRMATION_INTENT");
  }
  const needsMediaId = intent !== "draft";
  if (needsMediaId && !args.mediaId) {
    throw new PipelineError(`--media-id is required for ${intent} confirmation`, "MISSING_CONFIRMATION_TARGET");
  }
  const context = {
    ...(args.mediaId ? { mediaId: args.mediaId } : {}),
    ...(intent === "draft-update" ? { index: toNonNegativeInteger(args.index, 0, "draft article index") } : {}),
    ...(["publish-and-mass", "reconcile-mass"].includes(intent) ? { audience: "all_followers" } : {}),
  };
  return {
    action: intent,
    account: manifest.account || "default",
    bundleHash: manifest.bundleHash,
    ...context,
    token: buildConfirmationToken(intent, manifest, context),
  };
}

async function doPrepare(args) {
  const { config, manifest } = await prepareContext(args);
  const quality = await runContentQuality(config, manifest);
  let render;
  let themeSync;
  if (args.render) {
    themeSync = await syncTheme(config);
    render = await runBaoyu(config, manifest, { dryRun: true });
    if (!isValidPreviewRender(render.output) || !(await exists(render.output.htmlPath))) {
      throw new PipelineError("Rendered preview did not produce a readable non-empty HTML result", "RENDER_PREVIEW_FAILED");
    }
    const state = await loadState(config);
    state.preparations[manifest.bundleHash] = {
      renderedAt: now(),
      articlePath: manifest.articlePath,
      title: manifest.title,
      account: manifest.account,
      assetCount: manifest.assets.length,
    };
    await saveState(config, state);
  }
  const confirmation = preparedConfirmation(args, manifest);
  await appendAudit(config.auditFile, "prepare", {
    bundleHash: manifest.bundleHash,
    articlePath: manifest.articlePath,
    title: manifest.title,
    renderChecked: Boolean(args.render),
    confirmationIntent: confirmation?.action,
  });
  return { success: true, action: "prepare", manifest: publicManifest(manifest), quality, themeSync, render, confirmation };
}

async function runContentQuality(config, manifest) {
  if (!manifest.briefPath) {
    if (config.requireQualityGate) {
      throw new PipelineError("A brief.json quality brief is required before preparing this article", "MISSING_QUALITY_BRIEF");
    }
    return { required: false, skipped: true, reason: "brief.json not found" };
  }
  const qualityScript = path.join(path.dirname(fileURLToPath(import.meta.url)), "content-quality.mjs");
  try {
    const { stdout } = await execFileAsync(process.execPath, [
      qualityScript,
      "--file", manifest.articlePath,
      "--brief", manifest.briefPath,
    ], { cwd: config.projectRoot, maxBuffer: 8 * 1024 * 1024 });
    return JSON.parse(stdout.trim());
  } catch (error) {
    let result;
    try {
      result = JSON.parse(String(error.stdout || "").trim());
    } catch {
      result = null;
    }
    if (result?.status === "needs_revision") {
      throw new PipelineError("Content quality gate requires revision", "QUALITY_GATE_FAILED", {
        errors: result.errors,
        warnings: result.warnings,
      });
    }
    throw new PipelineError(`Content quality check failed: ${error.message}`, "QUALITY_GATE_ERROR");
  }
}

function extractRenderedBody(html) {
  const output = html.match(/<div\s+id=["']output["'][^>]*>([\s\S]*?)<\/div>\s*<\/body>/i);
  if (output) return output[1].trim();
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return body ? body[1].trim() : html;
}

function replaceLiteral(value, needle, replacement) {
  return value.split(needle).join(replacement);
}

function normalizedDigest(value) {
  const digest = String(value || "").trim();
  if (digest.length <= 120) return digest;
  return `${digest.slice(0, 117)}...`;
}

async function renderDraftArticle(config, manifest, api, args) {
  if (args.testMode && args.articlePayload) return structuredClone(args.articlePayload);
  const renderer = path.join(path.dirname(config.baoyuWechatApiScript), "md-to-wechat.ts");
  if (!(await exists(renderer))) {
    throw new PipelineError(`baoyu Markdown renderer not found: ${renderer}`, "MISSING_DEPENDENCY");
  }
  const renderArgs = [manifest.articlePath, "--theme", manifest.theme];
  if (manifest.color) renderArgs.push("--color", manifest.color);
  const renderedProcess = await runBaoyuScript(config, renderer, renderArgs);
  let rendered;
  try {
    rendered = JSON.parse(renderedProcess.stdout.trim());
  } catch (error) {
    throw new PipelineError(`Invalid baoyu render response: ${error.message}`, "INVALID_RENDER_RESPONSE");
  }
  if (!rendered.htmlPath || !(await exists(rendered.htmlPath))) {
    throw new PipelineError("baoyu renderer did not return a readable htmlPath", "INVALID_RENDER_RESPONSE");
  }

  let content = extractRenderedBody(await fs.readFile(rendered.htmlPath, "utf8"));
  const uploaded = new Map();
  for (const image of rendered.contentImages || []) {
    const imagePath = path.resolve(image.localPath || image.originalPath || "");
    if (!imagePath || !(await exists(imagePath))) {
      throw new PipelineError(`Rendered image is missing: ${imagePath}`, "MISSING_ASSET");
    }
    let url = uploaded.get(imagePath);
    if (!url) {
      const result = await api.upload("/cgi-bin/media/uploadimg", imagePath);
      if (!result.url) throw new PipelineError("Body image upload returned no URL", "INVALID_API_RESPONSE");
      url = result.url.replace(/^http:\/\//i, "https://");
      uploaded.set(imagePath, url);
    }
    const tag = `<img src="${url}" style="display: block; width: 100%; margin: 1.5em auto;">`;
    content = replaceLiteral(content, image.placeholder, tag);
  }

  const cover = await api.upload("/cgi-bin/material/add_material", manifest.coverPath, { type: "image" });
  if (!cover.media_id) throw new PipelineError("Cover upload returned no media_id", "INVALID_API_RESPONSE");
  return {
    article_type: "news",
    title: manifest.title,
    author: manifest.author || undefined,
    digest: normalizedDigest(manifest.digest) || undefined,
    content,
    content_source_url: manifest.sourceUrl || undefined,
    thumb_media_id: cover.media_id,
    need_open_comment: manifest.needOpenComment,
    only_fans_can_comment: manifest.onlyFansCanComment,
  };
}

function cleanUndefined(value) {
  if (Array.isArray(value)) return value.map(cleanUndefined);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([, item]) => item !== undefined && item !== "")
    .map(([key, item]) => [key, cleanUndefined(item)]));
}

async function doDraftUpdate(args) {
  if (!args.mediaId) throw new PipelineError("--media-id is required", "INVALID_ARGUMENT");
  const index = toNonNegativeInteger(args.index, 0, "draft article index");
  const { config, manifest } = await prepareContext(args);
  assertConfirmation(manifest, args.confirm, "draft-update", { mediaId: args.mediaId, index });
  await runContentQuality(config, manifest);
  const state = await loadState(config);
  assertRenderedPreparation(config, state, manifest);
  const api = await createWechatApi(config, args);
  const binding = rememberAccount(state, config, args, api, { capabilities: { draftsApi: true, draftUpdateApi: true } });
  const record = ensureArticleRecord(state, manifest);
  record.draftUpdate = { status: "preparing", mediaId: args.mediaId, index, startedAt: now() };
  await saveState(config, state);
  await appendAudit(config.auditFile, "draft_update_intent", {
    account: binding.key,
    bundleHash: manifest.bundleHash,
    mediaId: args.mediaId,
    index,
  });

  let submitStarted = false;
  try {
    const article = cleanUndefined(await renderDraftArticle(config, manifest, api, args));
    record.draftUpdate = { ...record.draftUpdate, status: "updating", preparedAt: now() };
    await saveState(config, state);
    submitStarted = true;
    await api.post("/cgi-bin/draft/update", { media_id: args.mediaId, index, articles: article });
    record.draft = { status: "saved", mediaId: args.mediaId, savedAt: now(), adopted: false, updatedExisting: true };
    record.draftUpdate = { ...record.draftUpdate, status: "updated", updatedAt: now() };
    const previousDraft = state.drafts[args.mediaId];
    const updatedArticle = {
      index,
      articleType: "news",
      title: manifest.title,
      author: manifest.author,
      digest: manifest.digest,
      contentSourceUrl: manifest.sourceUrl,
      thumbMediaId: article.thumb_media_id,
      needOpenComment: manifest.needOpenComment,
      onlyFansCanComment: manifest.onlyFansCanComment,
    };
    const mergedArticles = [...(previousDraft?.articles || [])];
    mergedArticles[index] = updatedArticle;
    cacheDraft(state, config, args, {
      mediaId: args.mediaId,
      updateTime: null,
      updatedAt: now(),
      articleCount: Math.max(index + 1, previousDraft?.articleCount || 1),
      articles: mergedArticles.filter(Boolean),
    });
    await saveState(config, state);
    await appendAudit(config.auditFile, "draft_updated", {
      account: binding.key,
      bundleHash: manifest.bundleHash,
      mediaId: args.mediaId,
      index,
    });
    return {
      success: true,
      action: "draft-update",
      account: binding.key,
      accountLabel: binding.label,
      manifest: publicManifest(manifest),
      draft: record.draft,
      draftUpdate: record.draftUpdate,
    };
  } catch (error) {
    const ambiguous = submitStarted && error.code === "AMBIGUOUS_NETWORK_RESULT";
    record.draftUpdate = {
      ...record.draftUpdate,
      status: ambiguous ? "unknown" : "failed",
      failedAt: now(),
      errorCode: error.code || "UNKNOWN",
    };
    await saveState(config, state);
    await appendAudit(config.auditFile, ambiguous ? "draft_update_unknown" : "draft_update_failed", {
      account: binding.key,
      bundleHash: manifest.bundleHash,
      mediaId: args.mediaId,
      errorCode: error.code,
      message: error.message,
    });
    throw error;
  }
}

async function doDraft(args) {
  const { config, manifest } = await prepareContext(args);
  assertConfirmation(manifest, args.confirm, "draft");
  await runContentQuality(config, manifest);
  const state = await loadState(config);
  assertRenderedPreparation(config, state, manifest);
  const record = ensureArticleRecord(state, manifest);
  if (record.draft?.status === "saved" && record.draft.mediaId) {
    return { success: true, action: "draft", idempotent: true, manifest: publicManifest(manifest), draft: record.draft };
  }
  if (record.draft?.status === "unknown") {
    throw new PipelineError("Previous draft result is unknown; inspect the WeChat draft box before retrying", "DRAFT_STATE_UNKNOWN");
  }
  record.draft = { status: "submitting", submittedAt: now() };
  await saveState(config, state);
  await appendAudit(config.auditFile, "draft_submit_intent", { bundleHash: manifest.bundleHash, title: manifest.title });

  try {
    const themeSync = await syncTheme(config);
    const result = await runBaoyu(config, manifest, { dryRun: false });
    const mediaId = result.output?.media_id;
    if (!result.output?.success || !mediaId) {
      throw new PipelineError("Draft command did not return media_id", "INVALID_DRAFT_RESPONSE");
    }
    record.draft = { status: "saved", mediaId, savedAt: now(), adopted: false };
    cacheDraft(state, config, args, {
      mediaId,
      updateTime: null,
      updatedAt: record.draft.savedAt,
      articleCount: 1,
      articles: [{
        index: 0,
        articleType: "news",
        title: manifest.title,
        author: manifest.author,
        digest: manifest.digest,
        contentSourceUrl: manifest.sourceUrl,
        thumbMediaId: "",
        needOpenComment: manifest.needOpenComment,
        onlyFansCanComment: manifest.onlyFansCanComment,
      }],
    });
    await saveState(config, state);
    await appendAudit(config.auditFile, "draft_saved", { bundleHash: manifest.bundleHash, mediaId, title: manifest.title });
    return {
      success: true,
      action: "draft",
      manifest: publicManifest(manifest),
      draft: record.draft,
      themeSync,
      diagnostics: result.diagnostics,
    };
  } catch (error) {
    record.draft = { status: "unknown", submittedAt: record.draft.submittedAt, failedAt: now(), errorCode: error.code || "UNKNOWN" };
    await saveState(config, state);
    await appendAudit(config.auditFile, "draft_result_unknown", { bundleHash: manifest.bundleHash, errorCode: error.code, message: error.message });
    throw error;
  }
}

async function doAdoptDraft(args) {
  const { config, manifest } = await prepareContext(args);
  assertConfirmation(manifest, args.confirm, "adopt-draft", { mediaId: args.mediaId });
  if (!args.mediaId || args.mediaId.length < 8) {
    throw new PipelineError("--media-id is required", "INVALID_ARGUMENT");
  }
  const state = await loadState(config);
  const record = ensureArticleRecord(state, manifest);
  if (record.publish?.status === "published" || record.mass?.status === "sent") {
    throw new PipelineError("Cannot adopt a draft over a completed publication", "TERMINAL_STATE");
  }
  record.draft = { status: "saved", mediaId: args.mediaId, savedAt: now(), adopted: true };
  cacheDraft(state, config, args, {
    mediaId: args.mediaId,
    updateTime: null,
    updatedAt: record.draft.savedAt,
    articleCount: 1,
    articles: [{
      index: 0,
      articleType: "news",
      title: manifest.title,
      author: manifest.author,
      digest: manifest.digest,
      contentSourceUrl: manifest.sourceUrl,
      thumbMediaId: "",
      needOpenComment: manifest.needOpenComment,
      onlyFansCanComment: manifest.onlyFansCanComment,
    }],
  });
  await saveState(config, state);
  await appendAudit(config.auditFile, "draft_adopted", { bundleHash: manifest.bundleHash, mediaId: args.mediaId, title: manifest.title });
  return { success: true, action: "adopt-draft", manifest: publicManifest(manifest), draft: record.draft };
}

async function loadPublishable(args, { allowConsumed = false } = {}) {
  const { config, manifest } = await prepareContext(args);
  const state = await loadState(config);
  assertRenderedPreparation(config, state, manifest);
  const record = state.articles[manifest.bundleHash];
  const draftStateAllowed = record?.draft?.status === "saved"
    || (allowConsumed && record?.draft?.status === "consumed_by_mass_send");
  if (!record?.draft?.mediaId || !draftStateAllowed) {
    throw new PipelineError("The exact article bundle is not in a confirmed draft state", "DRAFT_REQUIRED", { bundleHash: manifest.bundleHash });
  }
  return { config, manifest, state, record };
}

async function doPublishOnly(args) {
  const { config, manifest, state, record } = await loadPublishable(args, { allowConsumed: true });
  assertConfirmation(manifest, args.confirm, "publish-only", { mediaId: record.draft.mediaId });
  if (record.mass?.status === "sent") {
    return { success: true, action: "publish-only", idempotent: true, outcome: "already_published_and_mass_sent", mass: record.mass };
  }
  if (record.publish?.status === "published") {
    return { success: true, action: "publish-only", idempotent: true, publish: record.publish };
  }
  if (record.publish?.status === "unknown") {
    throw new PipelineError("Previous publish submission is ambiguous; do not resubmit automatically", "PUBLISH_STATE_UNKNOWN");
  }
  const api = await createWechatApi(config, args);
  rememberAccount(state, config, args, api, { capabilities: { publishApi: true } });
  record.publish = { status: "submitting", submittedAt: now() };
  await saveState(config, state);
  await appendAudit(config.auditFile, "publish_submit_intent", { bundleHash: manifest.bundleHash, mediaId: record.draft.mediaId });
  let submitted;
  try {
    submitted = await api.post("/cgi-bin/freepublish/submit", { media_id: record.draft.mediaId });
    if (!submitted.publish_id) {
      throw new PipelineError("freepublish/submit returned no publish_id", "INVALID_API_RESPONSE");
    }
  } catch (error) {
    record.publish = { status: "unknown", submittedAt: record.publish.submittedAt, errorCode: error.code || "UNKNOWN", failedAt: now() };
    await saveState(config, state);
    await appendAudit(config.auditFile, "publish_result_unknown", { bundleHash: manifest.bundleHash, errorCode: error.code, message: error.message });
    throw error;
  }
  record.publish = { status: "publishing", publishId: submitted.publish_id, submittedAt: record.publish.submittedAt };
  await saveState(config, state);
  const polled = await pollPublish(api, submitted.publish_id, config);
  record.publish = {
    ...record.publish,
    status: polled.status,
    articleId: polled.response?.article_id,
    articleUrls: polled.response?.article_detail?.item?.map((item) => item.article_url).filter(Boolean) || [],
    publishStatus: polled.response?.publish_status,
    updatedAt: now(),
  };
  await saveState(config, state);
  await appendAudit(config.auditFile, `publish_${polled.status}`, { bundleHash: manifest.bundleHash, publishId: submitted.publish_id, articleId: record.publish.articleId });
  return { success: polled.status !== "failed", action: "publish-only", manifest: publicManifest(manifest), publish: record.publish, timedOut: polled.timedOut || false };
}

async function doResumePublish(args) {
  const { config, manifest, state, record } = await loadPublishable(args, { allowConsumed: true });
  if (!record.publish?.publishId || record.publish.status === "unknown") {
    throw new PipelineError("No resumable publish_id is available", "NO_RESUMABLE_OPERATION");
  }
  if (record.publish.status === "published") {
    return { success: true, action: "resume-publish", idempotent: true, publish: record.publish };
  }
  const api = await createWechatApi(config, args);
  rememberAccount(state, config, args, api, { capabilities: { publishApi: true } });
  const polled = await pollPublish(api, record.publish.publishId, config);
  record.publish = {
    ...record.publish,
    status: polled.status,
    articleId: polled.response?.article_id,
    articleUrls: polled.response?.article_detail?.item?.map((item) => item.article_url).filter(Boolean) || [],
    publishStatus: polled.response?.publish_status,
    updatedAt: now(),
  };
  await saveState(config, state);
  await appendAudit(config.auditFile, `publish_${polled.status}`, { bundleHash: manifest.bundleHash, publishId: record.publish.publishId });
  return { success: polled.status !== "failed", action: "resume-publish", publish: record.publish, timedOut: polled.timedOut || false };
}

function stableClientMsgId(bundleHash) {
  return sha256(`wechat-official-account-creator:${bundleHash}`).slice(0, 32);
}

async function submitMass(args, reconcile = false) {
  const { config, manifest, state, record } = await loadPublishable(args, { allowConsumed: true });
  const action = reconcile ? "reconcile-mass" : "publish-and-mass";
  assertConfirmation(manifest, args.confirm, action, {
    mediaId: record.draft.mediaId,
    audience: "all_followers",
  });
  if (record.publish?.status === "published") {
    throw new PipelineError("This bundle was already published without mass send; refusing a second publication", "DUPLICATE_PUBLICATION_RISK");
  }
  if (record.mass?.status === "sent") {
    return { success: true, action: reconcile ? "reconcile-mass" : "publish-and-mass", idempotent: true, mass: record.mass };
  }
  if (record.draft.status === "consumed_by_mass_send") {
    throw new PipelineError("The draft media_id was already consumed by a mass-send operation", "DRAFT_ALREADY_CONSUMED");
  }
  if (record.mass?.status === "sending" || record.mass?.status === "awaiting_admin_confirmation") {
    throw new PipelineError("Mass-send is already in progress; use resume-mass or finish administrator confirmation", "MASS_SEND_IN_PROGRESS");
  }
  if (record.mass?.status === "unknown" && !reconcile) {
    throw new PipelineError("Previous mass-send result is ambiguous; use a freshly confirmed reconcile-mass", "MASS_STATE_UNKNOWN");
  }
  if (reconcile && record.mass?.status !== "unknown") {
    throw new PipelineError("reconcile-mass is allowed only for an unknown result", "INVALID_RECONCILE_STATE");
  }
  if (reconcile && !args.testMode) {
    const elapsed = Date.now() - Date.parse(record.mass.submittedAt || 0);
    if (elapsed < config.massReconcileDelayMs) {
      throw new PipelineError(`Wait ${Math.ceil((config.massReconcileDelayMs - elapsed) / 1000)}s before reconciling`, "RECONCILE_TOO_SOON");
    }
  }

  const api = await createWechatApi(config, args);
  rememberAccount(state, config, args, api, { capabilities: { massSendApi: true } });
  const clientMsgId = record.mass?.clientMsgId || stableClientMsgId(manifest.bundleHash);
  const submittedAt = now();
  record.mass = { status: reconcile ? "reconciling" : "submitting", submittedAt, clientMsgId };
  await saveState(config, state);
  await appendAudit(config.auditFile, reconcile ? "mass_reconcile_intent" : "mass_submit_intent", {
    bundleHash: manifest.bundleHash,
    mediaId: record.draft.mediaId,
    clientMsgId,
    audience: "all_followers",
  });

  let submitted;
  try {
    submitted = await api.post("/cgi-bin/message/mass/sendall", {
      filter: { is_to_all: true },
      mpnews: { media_id: record.draft.mediaId },
      msgtype: "mpnews",
      send_ignore_reprint: 0,
      clientmsgid: clientMsgId,
    }, { allowErrCodes: [45065, 89504, 89505] });
  } catch (error) {
    record.mass = { status: "unknown", submittedAt, clientMsgId, errorCode: error.code || "UNKNOWN", failedAt: now() };
    await saveState(config, state);
    await appendAudit(config.auditFile, "mass_result_unknown", { bundleHash: manifest.bundleHash, clientMsgId, errorCode: error.code, message: error.message });
    throw error;
  }

  if (submitted.errcode === 89504 || submitted.errcode === 89505) {
    record.mass = {
      status: "awaiting_admin_confirmation",
      submittedAt,
      clientMsgId,
      msgId: submitted.msg_id ? String(submitted.msg_id) : undefined,
      errcode: submitted.errcode,
      updatedAt: now(),
    };
    await saveState(config, state);
    await appendAudit(config.auditFile, "mass_admin_confirmation_required", { bundleHash: manifest.bundleHash, clientMsgId, errcode: submitted.errcode, msgId: record.mass.msgId });
    return {
      success: false,
      action: reconcile ? "reconcile-mass" : "publish-and-mass",
      status: "awaiting_admin_confirmation",
      requiresExistingChrome: true,
      mass: record.mass,
    };
  }

  const msgId = submitted.msg_id;
  if (!msgId) {
    record.mass = { status: "unknown", submittedAt, clientMsgId, errorCode: "MISSING_MSG_ID", failedAt: now() };
    await saveState(config, state);
    throw new PipelineError("message/mass/sendall returned no msg_id", "INVALID_API_RESPONSE");
  }
  record.mass = {
    status: "sending",
    submittedAt,
    clientMsgId,
    msgId: String(msgId),
    msgDataId: submitted.msg_data_id ? String(submitted.msg_data_id) : undefined,
    duplicateDetected: submitted.errcode === 45065,
  };
  await saveState(config, state);
  const polled = await pollMass(api, msgId, config);
  record.mass = { ...record.mass, status: polled.status, msgStatus: polled.response?.msg_status, updatedAt: now() };
  if (polled.status === "sent") record.draft = { ...record.draft, status: "consumed_by_mass_send", consumedAt: now() };
  await saveState(config, state);
  await appendAudit(config.auditFile, `mass_${polled.status}`, { bundleHash: manifest.bundleHash, msgId: String(msgId), clientMsgId });
  return {
    success: polled.status !== "failed",
    action: reconcile ? "reconcile-mass" : "publish-and-mass",
    manifest: publicManifest(manifest),
    mass: record.mass,
    timedOut: polled.timedOut || false,
  };
}

async function doResumeMass(args) {
  const { config, manifest, state, record } = await loadPublishable(args, { allowConsumed: true });
  if (!record.mass?.msgId) {
    throw new PipelineError("No resumable mass-send msg_id is available", "NO_RESUMABLE_OPERATION");
  }
  if (record.mass.status === "sent") return { success: true, action: "resume-mass", idempotent: true, mass: record.mass };
  const api = await createWechatApi(config, args);
  rememberAccount(state, config, args, api, { capabilities: { massSendApi: true } });
  const polled = await pollMass(api, record.mass.msgId, config);
  record.mass = { ...record.mass, status: polled.status, msgStatus: polled.response?.msg_status, updatedAt: now() };
  if (polled.status === "sent") record.draft = { ...record.draft, status: "consumed_by_mass_send", consumedAt: now() };
  await saveState(config, state);
  await appendAudit(config.auditFile, `mass_${polled.status}`, { bundleHash: manifest.bundleHash, msgId: record.mass.msgId });
  return { success: polled.status !== "failed", action: "resume-mass", mass: record.mass, timedOut: polled.timedOut || false };
}

async function doAudience(args) {
  const config = await resolveConfig(args);
  const state = await loadState(config);
  const api = await createWechatApi(config, args);
  const response = await api.get("/cgi-bin/user/get", { next_openid: "" });
  const binding = rememberAccount(state, config, args, api, { capabilities: { audienceApi: true } });
  await saveState(config, state);
  const result = {
    success: true,
    action: "audience",
    account: binding.key,
    accountLabel: binding.label,
    totalFollowers: response.total ?? response.count ?? null,
    pageCount: response.count ?? null,
    hasMore: Boolean(response.next_openid),
  };
  await appendAudit(config.auditFile, "audience_checked", { totalFollowers: result.totalFollowers, pageCount: result.pageCount });
  return result;
}

async function doStatus(args) {
  const config = await resolveConfig(args);
  const state = await loadState(config);
  if (!args.file) return { success: true, action: "status", stateFile: config.stateFile, state };
  const manifest = await prepareManifest(args.file, config, args);
  return {
    success: true,
    action: "status",
    manifest: publicManifest(manifest),
    record: state.articles[manifest.bundleHash] || null,
    latestBundleForFile: state.files[manifest.articlePath] || null,
  };
}

async function doDoctor(args) {
  const config = await resolveConfig(args);
  const state = await loadState(config);
  let runtime = null;
  let runtimeError = null;
  try {
    runtime = await resolveBaoyuInvocation(config, config.baoyuWechatApiScript, []);
  } catch (error) {
    runtimeError = { code: error.code || "RUNTIME_ERROR", message: error.message };
  }
  const baoyuSkillPath = path.join(path.dirname(path.dirname(config.baoyuWechatApiScript)), "SKILL.md");
  let baoyuVersion = null;
  if (await exists(baoyuSkillPath)) {
    const skillText = await fs.readFile(baoyuSkillPath, "utf8");
    baoyuVersion = skillText.match(/^version:\s*["']?([^\s"']+)/m)?.[1] || null;
  }
  return {
    success: true,
    action: "doctor",
    projectRoot: config.projectRoot,
    nodeVersion: process.version,
    configPath: config.configPath,
    configExists: await exists(config.configPath),
    baoyuWechatApiScript: config.baoyuWechatApiScript,
    baoyuInstalled: await exists(config.baoyuWechatApiScript),
    baoyuVersion,
    testedBaoyuVersion: TESTED_BAOYU_VERSION,
    baoyuVersionMatchesTested: baoyuVersion === TESTED_BAOYU_VERSION,
    baoyuRuntime: runtime?.runtime || null,
    baoyuRuntimeReady: Boolean(runtime),
    baoyuRuntimeVersion: runtime?.runtimeVersion || null,
    testedBunVersion: TESTED_BUN_VERSION,
    runtimeError,
    defaultAccount: config.defaultAccount || state.defaultAccount || null,
    connectedAccounts: Object.values(state.accounts).map((account) => ({
      key: account.key,
      label: account.label,
      lastVerifiedAt: account.lastVerifiedAt,
      remoteDraftCount: account.remoteDraftCount ?? null,
    })),
    cachedDraftCount: Object.keys(state.drafts).length,
    stateFile: config.stateFile,
    auditFile: config.auditFile,
    liveApiBase: LIVE_API_BASE,
    note: "doctor performs local checks only; it does not request a token or call WeChat",
  };
}

export async function execute(args) {
  switch (args.action) {
    case "help": return { help: usage() };
    case "doctor": return doDoctor(args);
    case "connect": return doConnect(args);
    case "drafts": return doDrafts(args);
    case "draft-get": return doDraftGet(args);
    case "prepare": return doPrepare(args);
    case "draft": return doDraft(args);
    case "draft-update": return doDraftUpdate(args);
    case "adopt-draft": return doAdoptDraft(args);
    case "publish-only": return doPublishOnly(args);
    case "publish-and-mass": return submitMass(args, false);
    case "reconcile-mass": return submitMass(args, true);
    case "resume-publish": return doResumePublish(args);
    case "resume-mass": return doResumeMass(args);
    case "audience": return doAudience(args);
    case "status": return doStatus(args);
    default: throw new PipelineError(`Unknown action: ${args.action}`, "INVALID_ACTION");
  }
}

async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = await execute(args);
    if (result.help) {
      process.stdout.write(result.help);
      return;
    }
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.success === false) process.exitCode = 2;
  } catch (error) {
    const safe = {
      success: false,
      code: error.code || "UNEXPECTED_ERROR",
      message: error.message,
      details: redact(error.details),
    };
    process.stderr.write(`${JSON.stringify(safe, null, 2)}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
