# Content quality gate

## Lock the viewpoint before drafting

Create `<article-dir>/brief.json` after the smallest useful interview. Record:

- `thesis`: the author's actual point, in plain language.
- `audience`: who should read it.
- `mustKeepVerbatim`: sentences that must remain exactly the author's.
- `viewpointKeywords`: concepts the final article must still express.
- `forbiddenClaims`: conclusions or positions the author rejects.
- `privacyExclusions`: names, faces, locations, or facts that must not appear.
- `voiceStyle`: the selected writing voice.
- `layoutStyle`: the selected WeChat visual style.

Reflect the thesis and constraints to the user before writing. Do not treat silence as permission to invent a stronger position.

## Ask only material questions

Ask proactively when an answer changes the thesis, evidence, audience, privacy, or ending. Batch a small number of questions and skip anything already known from the request, images, profile, history, or current conversation.

Useful questions include:

- Is this mainly a record, an argument, or a practical guide?
- Which sentence must remain in your own words?
- What conclusion should the article avoid?
- Which people, places, or images must stay private?

## Select voice and layout separately

Read [style-presets.md](style-presets.md). Recommend one voice and one layout with reasons. The current request overrides the profile, and the author can use a custom style description instead of a preset.

## Run two gates

First run the deterministic gate:

```bash
node <skill-dir>/scripts/content-quality.mjs \
  --file <article.md> \
  --brief <brief.json>
```

Fix every error. Treat warnings as review prompts rather than automatic failures.

The controller also requires every body image to be local JPG, PNG, or GIF; the cover must be local JPG or PNG. It rejects active HTML, event-handler attributes, `javascript:` URLs, and remote mutable images before creating a bundle hash.

Then perform a qualitative review:

1. Viewpoint fidelity: does it preserve the author's position without forced elevation?
2. Originality: does it use personal material instead of generic filler?
3. Evidence: are unstable facts verified and opinions labelled?
4. Readability: is the first screen strong and the mobile rhythm natural?
5. Privacy: are the brief and image choices consistent?
6. Completion: are title, summary, article, sources, cover, images, and preview aligned?

Show the user the article and preview, accept conversational edits, rerun both gates, and only then prepare the exact publishing bundle.

## Learn from history and feedback

When the user asks to learn their style, let them select representative local articles or remote drafts. Read only those examples, extract recurring traits and dislikes, show the proposed profile update, and follow the host authorization policy before saving it.

Do not silently learn from one article. Record whether the user accepted, lightly edited, rewrote, or rejected a draft and the reason when they ask the project to remember it.
