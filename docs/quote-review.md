# How a quote check can pass a reversed claim

Try finding **safe after rain** in these two sentences.

> The lantern is safe after rain.<br>
> The lantern is **not** safe after rain.

Both contain the phrase. They give opposite advice. The same thing happens in Chinese. Search for **安全使用这盏灯** in “雨后可以安全使用这盏灯” and “雨后不能安全使用这盏灯”.

These are fictional examples. A copy editor reviewing an AI rewrite has two separate questions to answer. Did the passage change? Does a particular quote still appear in the new draft?

## Reproduce it in the browser

Open [Quote Check](https://shizhen-yi.github.io/shizhen-yi/creator/en.html), choose **Use my own text**, then paste the first sentence into Original and the second into Draft. Enter `safe after rain` as the must-keep quote. Choose **Compare texts**.

The draft needs review. The required phrase is present. The first difference points you to the added word. The editor still has to decide what it means.

## What each check catches

Here the original is `The harbor clock rings at dawn.` The required phrase ends at `dawn`, before the period. These are the results from [the small test script](check.mjs).

| Edit | Same full text? | Phrase still present? | Same after folding whitespace? |
| --- | --- | --- | --- |
| No changes | Yes | Yes | Yes |
| Delete “clock” | No | No | No |
| Replace the period with a question mark | No | Yes | No |
| Append a line break after the period | No | Yes | No |
| Replace the space after “clock” with a line break | No | No | Yes |

Folding whitespace turns a run of spaces, tabs or line breaks into a single space. It preserves a trailing space. That explains why the last two rows differ. The middle column always uses strict matching. Switching on the browser’s optional whitespace rule also applies it to the quote.

Run `node docs/check.mjs` from the repository root. It checks the table and both languages using fixed strings. No model or external service is involved.

For a real edit, keep the complete attributed sentence alongside the draft. Inspect the words just before and after any protected phrase. Check who is speaking, whether the sentence is a question and whether a tiny word flipped the claim.

[Share a synthetic example that fooled the check](https://shizhen-yi.github.io/shizhen-yi/feedback/?project=P03&lang=en). Please omit private material.

Written and tested with Codex assistance.
