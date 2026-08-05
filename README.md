# WeChat Official Account Creator

[![CI](https://github.com/shizhen-yi/wechat-official-account-creator/actions/workflows/ci.yml/badge.svg)](https://github.com/shizhen-yi/wechat-official-account-creator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**公众号 Creator** 是一个面向 Codex、Claude Code 等 Agent 的开源微信公众号创作与发布项目。把想法、参考链接、初稿或照片交给 Agent，它会主动补齐关键信息、保留你的观点、选择文风与排版、完成文章和配图、生成手机预览，接管公众号草稿箱，并在确认后自动发表或群发。

> Agent 是项目的使用界面。Node.js、配置文件和命令由 Agent 阅读、解释和执行，用户只需要用自然语言创作与确认。

## 一句话体验

把仓库地址交给 Agent，然后说：

> 安装这个项目并接管我的公众号草稿箱。以后我给你想法、链接、初稿或照片，你先主动问清关键问题，保留我的观点，生成完整文章和手机预览，再放进草稿箱。

后续可以直接说：

- “我想写昨天带孩子去公园的经历，这些是照片。”
- “根据这个链接写一篇，但不要替我改变观点。”
- “今天没想好写什么，给我 5 个跨领域候选。”
- “继续修改草稿箱里标题带‘公园’的那篇。”
- “换成自然叙事文风，排版温暖一点。”
- “可以，更新原草稿。”
- “确认仅发表”或“确认发表并群发”。

## 为什么它不只是提示词

项目把创造性工作和不可逆操作分开：

- Agent 负责选题、访谈、观点锁定、研究、写作、编辑和配图。
- 质量门检查必须保留的原话、观点关键词、禁止结论、摘要、隐私和 AI 套话。
- 发布控制器负责账号绑定、草稿索引、内容指纹、确认、幂等、状态恢复和审计。
- 用户审阅的文章、图片、封面、作者、账号和排版共同生成 `bundleHash`；控制器再把执行动作、目标草稿和受众绑定为一次性语义明确的确认令牌。任何一项变化都会使旧确认失效。

## P0 能力

### 创作与质量

- 有题直接创作；没题生成恰好 5 个候选，不局限于 AI。
- 接受想法、链接、初稿、照片和已有微信草稿。
- 主动询问真正影响观点、证据、受众、隐私和结尾的问题。
- 用 `brief.json` 锁定用户观点、必须保留的原话和禁止表达。
- 文风与排版分别选择，也可以自由描述自定义风格。
- 从用户选择的历史文章或草稿中学习作者风格，不静默读取整个账号。
- 完成标题、摘要、正文、来源、封面、正文配图和手机预览。
- 在进入草稿箱前运行确定性检查与 Agent 质量复核。

### 草稿箱接管

- 第一次连接公众号后复用账号别名、权限和非秘密身份指纹。
- 不在项目状态中保存 AppSecret、access token 或浏览器 cookie。
- 读取、搜索和获取已有草稿，按标题、作者或摘要快速匹配。
- 继续编辑并原位更新已有草稿，不额外创建或自动删除草稿。
- 新草稿和已有草稿都与本地文章版本建立可恢复映射。

### 自动发布

- 完整文章默认进入草稿箱，不默认正式发表。
- 支持“仅发表”和“发表并群发全部粉丝”两条互斥路径。
- 提交后查询微信最终状态，不把“请求已受理”误报成成功。
- 处理重复操作、超时、结果未知、管理员确认和群发幂等。
- API 为主要确定性路径；需要管理员或扫码确认时复用当前已登录浏览器完成同一项操作。

P0 不包含定时无人值守发布、自动删除草稿、托管模型 API、独立聊天界面或多用户 SaaS。

## 安装要求

- Node.js 20 或更高版本。
- [Bun](https://bun.sh/)；或者由用户明确选择项目测试过的固定版本 `npx-bun` 回退。项目不会在 `auto` 模式下静默下载运行时。
- Codex、Claude Code 或另一个能够读取 Skill 并运行本地命令的 Agent。
- [`baoyu-post-to-wechat`](https://github.com/JimLiu/baoyu-skills/tree/main/skills/baoyu-post-to-wechat)，用于微信 Markdown 渲染、图片上传和新草稿创建。
- 使用官方 API 时，公众号账号需要相应权限和安全的本机凭据；浏览器能力用于平台保护或同一操作的登录确认。

## Agent 安装流程

Agent 先检查目标位置：

```bash
node scripts/install-skill.mjs --agent codex --dry-run
node scripts/install-skill.mjs --agent claude-code --dry-run
```

经用户授权后安装：

```bash
node scripts/install-skill.mjs --agent codex
node scripts/install-skill.mjs --agent claude-code
```

已存在同名 Skill 时安装器会停止，只有明确更新时才使用 `--force`。

## 初始化公众号工作区

先预览将创建的文件：

```bash
node scripts/bootstrap.mjs \
  --project-root /path/to/content-project \
  --account-label "我的公众号" \
  --account main \
  --author "作者名" \
  --dry-run
```

获得写入授权后移除 `--dry-run`。脚本只创建：

```text
.wechat-creator/profile.json
.wechat-publish/config.json
```

它不会写入密钥。推荐把凭据放在用户目录的 `~/.baoyu-skills/.env`，限制文件权限，并且不要粘贴到聊天、截图或 Git 仓库。

## 第一次接管草稿箱

`<skill-dir>` 是安装后的 Skill 目录。

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs doctor \
  --project-root /path/to/content-project

node <skill-dir>/scripts/wechat-pipeline.mjs connect \
  --project-root /path/to/content-project \
  --account main
```

连接成功后，搜索和读取草稿：

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs drafts \
  --project-root /path/to/content-project \
  --query "公园"

node <skill-dir>/scripts/wechat-pipeline.mjs draft-get \
  --project-root /path/to/content-project \
  --media-id MATCHED_MEDIA_ID
```

用户不需要看到或输入 `media_id`，Agent 在后台匹配并解释结果。
第一次显式连接的账号会成为默认账号；后续命令自动复用。连接其他账号不会改变默认值，除非显式使用 `connect --set-default`。

## 内容质量门

每篇文章目录包含文章、素材和观点简报：

```text
post-to-wechat/YYYY-MM-DD/slug/
  article.md
  brief.json
  cover.png
  images/
```

确定性检查：

```bash
node <skill-dir>/scripts/content-quality.mjs \
  --file /path/to/article.md \
  --brief /path/to/brief.json
```

检查通过后，Agent 还会复核观点忠实度、原创性、事实证据、手机阅读、图片隐私和完整交付包。示例见 [`examples/life-story`](examples/life-story/)。

## 草稿与发布命令

准备并渲染最终内容，同时为即将执行的动作生成内部确认令牌：

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --render \
  --intent draft
```

用户确认文章、账号、预览和动作后，Agent 在内部使用返回的 `confirmation.token`。令牌不能跨动作、账号、目标草稿或受众复用：

```bash
# 新建草稿
node <skill-dir>/scripts/wechat-pipeline.mjs draft \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --confirm EXACT_ACTION_TOKEN

# 原位更新已有草稿
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --render \
  --intent draft-update \
  --media-id MATCHED_MEDIA_ID \
  --index 0

node <skill-dir>/scripts/wechat-pipeline.mjs draft-update \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --media-id MATCHED_MEDIA_ID \
  --index 0 \
  --confirm EXACT_ACTION_TOKEN
```

草稿成功后只能选择一条发布路线：

```bash
# 仅公开发表，不通知粉丝
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --intent publish-only \
  --media-id SAVED_DRAFT_MEDIA_ID

node <skill-dir>/scripts/wechat-pipeline.mjs publish-only \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --confirm EXACT_ACTION_TOKEN

# 用草稿直接发表并群发全部粉丝；不要先执行 publish-only
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --intent publish-and-mass \
  --media-id SAVED_DRAFT_MEDIA_ID

node <skill-dir>/scripts/wechat-pipeline.mjs publish-and-mass \
  --project-root /path/to/content-project \
  --file /path/to/article.md \
  --confirm EXACT_ACTION_TOKEN
```

## 安全边界

- 技术账号验证可以复用，正式发表和群发仍需内容级确认。
- 内容、图片、封面、作者、账号、摘要、来源、评论设置或主题变化后必须重新准备。
- 确认令牌同时绑定动作、账号、目标草稿、文章索引和受众；保存草稿的确认不能用于发表或群发。
- 默认配置要求同一 `bundleHash` 已成功生成渲染预览；没有预览记录的草稿写入或发表会被控制器拒绝。
- 正文图片必须本地化并纳入哈希；活动 HTML、`javascript:` URL、远程可变图片和不受支持的图片格式会在准备阶段被阻止。
- 结果未知时先查询，不能盲目重试不可逆操作。
- 群发使用草稿 `media_id` 直接走 `message/mass/sendall`，不得先走仅发表链路。
- 不自动删除草稿，不通过更换账号、受众或模式绕过错误。
- `.wechat-creator/`、`.wechat-publish/`、文章素材和凭据默认不进入仓库。

## 开发与验证

```bash
npm test
npm run validate:skill
npm run quality:example
npm run doctor
```

自动化测试只连接本机模拟微信服务，不创建真实草稿、发表或群发。

## 项目结构

```text
config/                              脱敏配置样例
examples/                            可公开的完整文章包
scripts/                             Skill 安装、工作区初始化与校验
skills/wechat-official-account-creator/
  SKILL.md                           跨 Agent 工作流入口
  agents/openai.yaml                 Codex 展示信息
  references/                        内容质量、样式与发布契约
  scripts/content-quality.mjs        确定性内容质量门
  scripts/wechat-pipeline.mjs        草稿箱和发布状态机
test/                                安装、质量、草稿与发布回归测试
```

## License

MIT
