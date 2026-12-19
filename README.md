# 公众号 Creator

**只删两个字，这篇稿子还能导出吗？**　[Try the English quote checker](https://shizhen-yi.github.io/shizhen-yi/creator/en.html) · [English guide](README.en.md)

在《等一块石头过河》里，删掉“我想等他的石头过完河。”中的“他的”，再点 **导出**。看它标出了哪一句，恢复原话后再试一次。

**[用虚构样稿试一次 →](https://shizhen-yi.github.io/shizhen-yi/creator/)**

**试试带负号的数字。** 把必留原话设为 `5 元`，正文只写 `余额为 −5 元`。编辑器会拦下导出，请核对原文。如果另一句也单独写了 `5 元`，编辑器会提示确认位置，允许导出。工具不会改写金额。

![受保护的引语、缺失词提示和本地核对边界](docs/marketing-creator-zh.png)

[下载离线 ZIP](https://github.com/shizhen-yi/wechat-official-account-creator/archive/refs/heads/main.zip) · [16 秒双语演示](https://shizhen-yi.github.io/shizhen-yi/creator/demo.mp4) · [英文对照工具](https://shizhen-yi.github.io/shizhen-yi/creator/en.html) · [双语审稿练习](docs/quote-review.md)

你可以逐字核对指定原话、检查配图、预览手机稿，最后导出独立 HTML。它只匹配写下的要求，事实和语境仍由你判断。无需登录，不连接微信或 AI 服务。

**处理私人稿件**　请下载后解压，双击 `index.html`。这一个文件就能离线使用。[查看源码](index.html) · [静态演示](preview.html)

![桌面编辑器，左边写作与核对，右边为实时排版](docs/studio.png)

> **从旧版升级**　本版专注离线审稿，已停用微信草稿写入、发表、群发和自动安装。请解压到新目录，保留原工作区与配置。[旧版代码](https://github.com/shizhen-yi/wechat-official-account-creator/tree/851dfbc471e9ec1e64efb1b9750691327e56f7d4) · [变更及兼容说明](CHANGELOG.md)

## 第一次打开，试这三步

1. **从自己的稿子开始。** 点“新建”选空白，粘贴正文并填写标题。也可用“导入文稿”选择 UTF-8 的 `.txt`、`.md`、`.markdown`。示例可直接改写，选择新建或导入会清除示例配图和要求。已有修改时会先确认。
2. **留下不能丢的东西。** 选中正文点“保留原话”，或在“审稿要求”里逐行填写原句、关键词和不能出现的结论。点“插图”添加本地图片，在“图片”页设置封面。删掉一句原话后，点击“核对原位恢复”；只有检测到唯一的连续缺口时，工具才会展示前后差异，等待确认后插回原位置。发现歧义会停止，不会猜测或追加到文末。恢复后仍可立即撤销。

   **试试英文原话。** 在完整编辑器里保留 `The light returns before dawn.`，再把正文改为 `The light returns dawn.`。点“核对原位恢复”逐字比较，确认后补回 `before `，取消则保留原稿。如果两处都缺这个词，请手动核对。

3. **看完再带走。** 点审稿结果里的词定位到手机稿，确认图片、个人信息和观点。点“导出成品”并人工勾选本次确认，可复制文字或下载 HTML。每次重新打开导出窗口都需重新确认。

| 手机端编辑 | 手机端阅读 |
| --- | --- |
| ![移动端编辑页](docs/mobile.png) | ![移动端预览页](docs/read.png) |

桌面可选 360、390 像素和三种主题。手机从底栏切换编辑、审稿、预览。颜色变化主要体现在署名、引用、小标题和强调文字。此为本地排版，不保证和微信客户端完全一致。

## 两种文件，各有用途

| 入口 | 带走的内容 | 适合谁 |
| --- | --- | --- |
| 导出成品 → 下载 HTML | 标题、署名、正文及使用的内嵌图片。无脚本、无审稿规则、无编辑器 | 读者，断网即可看 |
| 存副本 → 下载工作副本 | 全部文字、要求、主题、图片（包括未使用的图）组成明文 `.creator.json` | 仅作者。下次用“导入文稿”继续编辑 |

本工具不自动保存。关闭或刷新前，确认文件已在下载列表出现。工作副本含私人材料，请自行保管。复制文字会保留图注，不带图片。剪贴板受限时改为手动复制。如无法下载，可在确认后点“手动保存 HTML 源码”，将全部源码保存为 UTF-8 的 `article.html`。

## 支持范围与排错

- 支持一行一段、`# 标题`、`## 小标题`、`**加粗**`、`> 引用`、简单列表和 `![图注](images/图名.png)`。可识别简单头部字段 `title`、`author`、`coverImage`。网页标签作为文字，普通链接保留可见文字。表格、嵌套语法、脚注等完整 Markdown 特性未实现。
- 只读取主动选择的文件。不会按路径访问文件或远端网址。图片标记缺图时点“补图”选择文件。远程地址、绝对路径和上级目录引用需改成本地图名。最多 10 张静态 PNG、JPEG、WebP，单图 ≤ 8 MiB，≤ 2400 万像素、单边 ≤ 10000 像素。插图和封面合计 ≤ 16 处。选图时本机重新编码为白底 JPEG，最长边 ≤ 1800 像素，透明度与画质会改变。请另存原图。
- 正文上限 40000 字符，标题 120，署名 60。每组规则最多 24 行、2000 字符，全部可选。原话按单段可见正文逐字匹配，标题和图注不算。细节忽略空白。禁写检查覆盖标题、署名、正文和图注。改写、语义、图片隐私和事实仍需人工判断。
- “核对原位恢复”仅对长度为 5 至 240 个 UTF-16 代码单元的原话查找候选。原句两端必须保留，正文内只能有一处能通过连续插字恢复的缺口。标题、图片和带链接的段落跳过。过多重复、跨行或无法定位时请手动核对。
- 拒绝异常文件时会保留原稿。删除已用正文图后会保留图片标记，可补图或删去标记。工作副本限 48 MiB，重新打开会再次编码图片。大型图片处理耗时取决于设备。
- 浏览器需支持本地 JavaScript、Canvas 和文件选择。系统文件预览器可能限制脚本或下载，建议用浏览器打开。项目不含微信账号读取、发布、上传或群发功能，详见 [安全说明](SECURITY.md)。

## 开发与复验

完整源码目录内可用 Node.js 20+。编辑器本身无需 Node。运行前无需安装依赖。

```sh
node --test
node scripts/check.mjs
node scripts/validate-skill.mjs
node scripts/demo.mjs
node scripts/bundle.mjs
```

- `studio/` 是浏览器源码。`node scripts/studio.mjs > rebuilt.html` 可重建单文件入口。`cmp index.html rebuilt.html` 可核对一致性。不要用个人稿件替换项目示例。
- `node --test test/recovery.test.mjs` 仅测试内存里的身份、许可和恢复状态。`test-doubles/` 不进离线包，未实现任何线上动作。
- 首轮原话示例与四个演练保留在 `preview.html`。`node scripts/demo.mjs` 仍只处理固定虚构故事，成功后生成新目录。可带 `--case missing-photo` 或 `--case lost-quote`，预期退出 2。`--case duplicate` 或 `--case decline` 为模拟演练，退出 0。
- 打包命令创建独立的 `release-…`，按允许清单和摘要打包，清单内变更需重新审阅后更新 `scripts/snapshot.mjs`。精简包只运行 `node scripts/check.mjs`，不含开发测试或打包器。也可用 `shasum -a 256 -c SHA256SUMS` 检查包内文件。

[变更记录](CHANGELOG.md) · [素材说明](ASSETS.md) · [MIT 许可](LICENSE)
