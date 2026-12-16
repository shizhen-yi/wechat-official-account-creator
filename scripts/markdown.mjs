import {OfflineError} from "./guards.mjs";

// A deliberately small syntax. No general Markdown-to-HTML or arbitrary resource loader.
export function parseFrontmatter(markdown) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown);
  if (!m) return {data:{},body:markdown};
  const data = Object.create(null);
  for (const line of m[1].split(/\r?\n/)) {
    const pair = /^([a-zA-Z]+):\s*(.+)$/.exec(line);
    if (!pair || Object.hasOwn(data,pair[1])) throw new OfflineError("BAD_HEADER","请恢复示例的文章头部。");
    data[pair[1]] = pair[2].trim().replace(/^(['"])(.*)\1$/, "$2");
  }
  return {data,body:markdown.slice(m[0].length)};
}

export function paragraphs(markdown) {
  const {data,body}=parseFrontmatter(markdown);
  const reject=()=>{throw new OfflineError("UNSAFE_INPUT","仅接受示例的纯文本段落、标题和两张指定的本地 PNG。");};
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]|javascript:|data:|https?:|file:/i.test(markdown)) reject();
  const lines=body.trim().split(/\r?\n\s*\r?\n/);
  if (lines.shift() !== "# "+data.title || data.coverImage !== "./cover.png" || !data.description || !data.author) reject();
  let images=0;
  const blocks=lines.map(line=>{
    const image=/^!\[([^\[\]\n]+)\]\(\.\/photo\.png\)$/.exec(line);
    if (image) { images++; return {alt:image[1]}; }
    if (/[\[\]#\r\n]/.test(line)) reject();
    return {text:line};
  });
  if (images!==1) reject();
  return {data, blocks};
}
