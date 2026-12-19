# WeChat Official Account Creator

**Delete “his” from a quote. Would the editor notice?**　[简体中文](README.md)

The sample has one protected sentence. Choose **Remove “his”**, then **Compare texts**. Restore the word and compare again. The check catches missing text. A reviewer still has to judge the meaning in context.

**[Try the quote check →](https://shizhen-yi.github.io/shizhen-yi/creator/en.html)**

![A protected quote with the missing word highlighted and the local-review boundary](docs/marketing-creator-en.png)

Paste your own two versions for a local comparison. The browser makes no model calls and never uploads the text. [Download the offline checker](https://github.com/shizhen-yi/shizhen-yi/blob/main/docs/offline/quote-check.html) · [Read the counterexample](docs/quote-review.md)

## Full editor in Chinese

**[Watch the 16-second bilingual walkthrough](https://shizhen-yi.github.io/shizhen-yi/creator/demo.mp4)** · [Try the editable sample](https://shizhen-yi.github.io/shizhen-yi/creator/) · [简体中文](README.md) · [Editor source](index.html) · [Static walkthrough](preview.html)

“I want to wait for **his** stone to cross the river.” In the fictional Chinese sample, delete 他的 (“his”) from this quote and select 导出 (Export). Restore the original words to continue. No login is needed.

Require `safe` and try `unsafe` or `not safe`. The full editor flags the paragraph for review. Use **定位** to read it in context. This local check looks for Latin word fragments and a short list of English and Chinese negatives directly before a quote. It can miss a reversal or flag a harmless phrase. You decide whether to export. The evaluator reports `needs_review` with a `QUOTE_CONTEXT` warning when the literal checks still pass (`success: true`).

Try a number in the full editor. Require `5 dollars` in a draft that says `−5 dollars` or `15 dollars`. Export stops until you review the full amount. If another sentence contains `5 dollars` on its own, the editor flags the ambiguity and allows export. It never rewrites the amount.

**Keep the sentence that matters.** Review a local draft against the author's exact words, required details, and unwanted claims. Edit with a live phone preview, then export a standalone HTML article.

[Download the ZIP](https://github.com/shizhen-yi/wechat-official-account-creator/archive/refs/heads/main.zip) and extract it to a new directory, then open **`index.html`** in a modern browser. The file works on its own. No server, account, package installation, model, or network connection is required. The interface and sample story are in Simplified Chinese.

![Authoring and review on the left, phone preview on the right](docs/studio.png)

> **Upgrading from the previous version?** Live draft management, publishing, mass messaging and automatic installation are disabled. Keep your existing workspace separate. [Earlier source](https://github.com/shizhen-yi/wechat-official-account-creator/tree/851dfbc471e9ec1e64efb1b9750691327e56f7d4) · [Change log](CHANGELOG.md)

## A one-minute tour

1. Try the sample or click **新建** for a blank page. **导入文稿** imports UTF-8 text, Markdown, or a private Creator working copy. Use **插图** for inline images and **图片** for the cover.
2. Select a sentence and choose **保留原话**. In **审稿要求**, add one phrase per line for exact quotes, details, and forbidden claims. Delete a required sentence to see what blocks export. Click **核对原位恢复** to review a unique in-place gap, compare the before/after text, and confirm the insertion. Ambiguous or repeated evidence stops without guessing or appending to the end; the confirmed repair can be undone immediately.

   **Try an English quote in the full editor.** Protect `The light returns before dawn.` and change the draft to `The light returns dawn.`. Choose **核对原位恢复** to compare the two sentences. Confirm to insert `before ` or cancel to leave the draft untouched. If the same gap appears twice, review it by hand.

3. Use **预览** on a small screen or the 360/390 px desktop simulator. Click **导出成品**, review privacy and rights, then check the box for this revision. Copy visible text with captions or download a script-free HTML file with embedded images. When clipboard access is blocked, select and copy the text manually. A source view offers a manual HTML save option.

**Save before closing.** Nothing is auto-saved. **存副本** downloads a plaintext `.creator.json` file containing the rules and all selected images. Keep it private. Reopen it with **导入文稿**. The reader file omits rules and unused images. Only the user decides what to share.

## Limits

- Supports simple headings, bold text, quotes, lists, and Markdown images. A leading `# Title` or a small metadata header can supply a title. Ordinary links become text. HTML is escaped. File references never trigger disk or network access. Choose missing images explicitly.
- Up to 40,000 body characters, 120 for the title, 60 for the byline. Each optional rule group accepts up to 24 lines and 2,000 characters. A quote must appear within one visible body block. Literal checks cannot establish factual accuracy, consent, or semantic equivalence.
- A repair needs both ends of the original quote and one unambiguous gap within a prose block. Quotes must span 5 to 240 UTF-16 code units. Headings, images and lines with Markdown links are skipped. Repair complex or repetitive passages by hand.
- Up to 10 static JPEG, PNG, or WebP images, 8 MiB and 24 MP per file, 10,000 pixels per side, 16 placements total. Selected images are re-encoded to JPEG with white backgrounds and a maximum long edge of 1,800 px. Keep originals.
- There are no account operations or live delivery adapters. The preview approximates mobile reading. Actual client layout may vary.

## Verify locally

Run `node scripts/check.mjs` in the extracted package or verify its `SHA256SUMS`. The source edition additionally supports `node --test` and `node scripts/bundle.mjs` with Node 20+. The separate recovery test double has no external transport and is excluded from the downloadable package. See [release notes](CHANGELOG.md), [safety](SECURITY.md), [asset provenance](ASSETS.md), and [MIT license](LICENSE).
