export const CASES = Object.freeze(["preview", "lost-quote", "missing-photo", "duplicate", "decline"]);
export const HELP = `公众号 Creator · 打开 index.html 编辑自带文稿，以下命令仅供样例使用
  node scripts/demo.mjs
  node scripts/demo.mjs --case lost-quote|missing-photo|duplicate|decline
  node scripts/creator.mjs doctor
  node scripts/creator.mjs quality
  node scripts/check.mjs
演示只读取随包样例。成功会在项目内创建独立预览目录。
本版本不连接账号、不写入草稿、不发表或群发。`;

export class OfflineError extends Error {
  constructor(code, message, exit = 2) {
    super(message);
    this.code = code;
    this.exit = exit;
  }
}
export function closed() {
  throw new OfflineError("OFFLINE_ONLY", "此入口已关闭。仅可使用随包离线样例，不会连接账号或提交内容。", 3);
}
export function invalid() {
  throw new OfflineError("INVALID_ARGUMENT", "不支持该参数。请运行 node scripts/demo.mjs --help。", 3);
}
export function parse(argv) {
  if (!Array.isArray(argv) || !argv.every(x => typeof x === "string")) invalid();
  const [action, ...rest] = argv;
  if (argv.length === 0 || (argv.length === 1 && ["help", "--help", "-h"].includes(action))) return {action:"help"};
  if (action === "demo") {
    if (!rest.length) return {action, scenario:"preview"};
    if (rest.length === 1 && ["--help", "-h"].includes(rest[0])) return {action:"help"};
    if (rest.length !== 2 || rest[0] !== "--case" || !CASES.includes(rest[1])) invalid();
    return {action, scenario:rest[1]};
  }
  if (action === "doctor" || action === "quality") {
    if (rest.length) invalid();
    return {action};
  }
  closed();
}
export function fail(error) {
  const safe = error instanceof OfflineError ? error :
    new OfflineError("LOCAL_ERROR", "无法完成本地检查或写入。请使用全新解压且可写的目录。", 1);
  console.error(JSON.stringify({ok:false, code:safe.code, message:safe.message, externalRequests:0,
    next:"本次未生成有效预览。此前的成功版本保持不变。"}));
  process.exitCode = safe.exit;
}
export async function cli(fn) {
  try { await fn(); } catch (e) { fail(e); }
}
