export const packaged = Object.freeze([
  "index.html","README.en.md","docs/studio.png","docs/mobile.png","docs/read.png",
  "docs/review.png","docs/missing-photo.png","docs/lost-quote.png","docs/duplicate.png","docs/decline.png",
  "docs/marketing-creator-en.png","docs/marketing-creator-zh.png",
  "README.md","LICENSE","SECURITY.md","ASSETS.md","CHANGELOG.md","package.json","preview.html",
  "scripts/allowed.mjs","scripts/entry.mjs","scripts/app.mjs","scripts/creator.mjs","scripts/demo.mjs","scripts/guards.mjs","scripts/files.mjs",
  "scripts/markdown.mjs","scripts/quote.mjs","scripts/pins.mjs","scripts/review.mjs","scripts/render.mjs","scripts/styles.mjs","scripts/check.mjs",
  "skills/wechat-official-account-creator/scripts/content-quality.mjs",
  ...["article.md","brief.json","cover.png","notes.json","photo.png"].map(name=>"examples/life-story/"+name)
]);
export const allowed = Object.freeze([...packaged,
  "studio/core.mjs","studio/media.mjs","studio/ui.js","studio/transfer.js","studio/ui.css","studio/page.html",
  "skills/wechat-official-account-creator/SKILL.md","skills/wechat-official-account-creator/agents/openai.yaml",
  "config/profile.example.json","config/publish.example.json"]);
