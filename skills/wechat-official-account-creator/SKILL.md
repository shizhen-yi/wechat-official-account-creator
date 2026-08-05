---
name: wechat-official-account-creator
description: End-to-end WeChat Official Account creation, draft-inbox management, and publishing workflow for ideas, links, drafts, photos, or users with no topic. Use when an Agent should connect an account once, list/search/read/update existing drafts, learn an author's style from selected history, propose five topic candidates, interview the author, preserve their viewpoint, write or edit a Chinese public-account article, select voice and layout, plan images, create a mobile preview, save a draft, publish only, or publish and mass-send. Trigger on 公众号选题、写公众号、接管草稿箱、继续修改草稿、公众号配图、公众号排版、手机预览、放入草稿箱、发表公众号、群发粉丝, or equivalent requests.
---

# WeChat Official Account Creator

Turn the author's ideas and materials into a polished article that sounds like the author, then deliver it through a controlled WeChat workflow. Treat publication as an operational action, not merely text generation.

## Load the relevant guidance

- Read [references/content-workflow.md](references/content-workflow.md) for topic selection, writing, images, editing, and preview.
- Read [references/quality-gate.md](references/quality-gate.md) before drafting or final content review.
- Read [references/style-presets.md](references/style-presets.md) when choosing writing voice or visual layout.
- Read [references/author-profile.md](references/author-profile.md) when a local author profile exists or must be created.
- Read [references/publishing-workflow.md](references/publishing-workflow.md) before preparing a draft or publication.
- Read [references/safety.md](references/safety.md) before any local write or external action.
- Read [references/api-contracts.md](references/api-contracts.md) before changing API routes, state transitions, retries, or browser fallback behavior.

## Discover capabilities

Determine whether the current Agent can browse current sources, inspect user images, generate images, render local HTML, and control the user's existing browser. Use available capabilities; degrade explicitly when one is missing. Never invent current facts, image contents, follower counts, or publication results.

Resolve `<skill-dir>` as the directory containing this `SKILL.md`. The deterministic controller is:

```text
<skill-dir>/scripts/wechat-pipeline.mjs
```

## Run the workflow

1. Load `<project>/.wechat-creator/profile.json` when present. Otherwise use stated preferences. When requested, learn from user-selected local articles or remote drafts, show the proposed profile, and obtain write authorization before saving it.
2. Classify the input:
   - Topic, opinion, story, link, draft, or photos: proceed directly.
   - No topic: use current, relevant sources when browsing is available and present exactly five cross-domain candidates tailored to the author profile. Let the user choose or regenerate them.
3. Reflect the intended angle in plain language. Ask proactively only when the answer changes the thesis, evidence, audience, privacy, or ending; do not turn the process into a form.
4. Lock the author's thesis, required phrases, rejected conclusions, privacy exclusions, voice, and layout. After the host authorizes local writes, save this as `brief.json`. Never silently strengthen or replace the author's viewpoint.
5. Create the complete package: title options, recommended title, summary, article, source notes, cover plan, body-image plan, and a mobile preview. Prefer user photos. Generate images only when the Agent has an image tool and the images add value.
6. Run the deterministic and qualitative gates in [references/quality-gate.md](references/quality-gate.md). Apply focused edits conversationally and rerun both gates.
7. Follow the host environment's authorization policy before creating or changing local files. Store finished work under `post-to-wechat/YYYY-MM-DD/<slug>/` unless the user chooses another location.
8. Connect an account once with `connect`. Reuse its alias, credential source, and non-secret fingerprint; request reconnection only if the session, credentials, permission, or account identity changes. Use `drafts` and `draft-get` to match existing drafts instead of asking the user for technical IDs.
9. Before creating or updating a draft, run `prepare --render --intent <action>` with the exact target fields, inspect the manifest and preview, and retain the returned `confirmation.token` internally. The token binds action, account, bundle, target draft/index, and audience; never reuse it for another action or require the user to type it.
10. Create a new draft with `draft`, or update a matched existing draft with `draft-update`, only after explicit confirmation of that named action and target. A complete article defaults to Drafts; it never defaults to public publication.
11. After Drafts succeeds, obtain the current audience when possible and present three choices:
   - `OK，发表并群发`: publish and mass-send to all followers through the single mass-send path.
   - `OK，仅发表`: publish without mass-send.
   - `暂不发布`: keep the draft and stop.
12. After the user chooses, run `prepare --intent publish-only|publish-and-mass --media-id <saved-draft>` and use only that action-scoped token. Poll the corresponding final status. Report the real external state, identifiers safe to disclose, audience, and article URL when returned. Never claim success from a submit response alone.
13. Localize every body image before preparation. Reject active HTML, `javascript:` URLs, remote mutable images, and unsupported WeChat image formats.

## Controller commands

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs doctor --project-root <project>
node <skill-dir>/scripts/wechat-pipeline.mjs connect --project-root <project> [--account <alias>]
node <skill-dir>/scripts/wechat-pipeline.mjs drafts --project-root <project> [--query <text>]
node <skill-dir>/scripts/wechat-pipeline.mjs draft-get --project-root <project> --media-id <mediaId>
node <skill-dir>/scripts/wechat-pipeline.mjs prepare --project-root <project> --file <article.md> --render --intent <action> [--media-id <mediaId>] [--index 0]
node <skill-dir>/scripts/wechat-pipeline.mjs draft --project-root <project> --file <article.md> --confirm <actionToken>
node <skill-dir>/scripts/wechat-pipeline.mjs draft-update --project-root <project> --file <article.md> --media-id <mediaId> --index 0 --confirm <actionToken>
node <skill-dir>/scripts/wechat-pipeline.mjs audience --project-root <project>
node <skill-dir>/scripts/wechat-pipeline.mjs publish-only --project-root <project> --file <article.md> --confirm <actionToken>
node <skill-dir>/scripts/wechat-pipeline.mjs publish-and-mass --project-root <project> --file <article.md> --confirm <actionToken>
```

Use `resume-publish` or `resume-mass` only when a corresponding server job ID exists. Use `reconcile-mass` only for an ambiguous mass-send result, after a fresh confirmation and the configured delay. Never automatically resubmit an ambiguous publish-only request.

## Browser fallback

Use the official API as the primary delivery path. If the same confirmed action requires administrator or QR confirmation, use only the user's currently signed-in browser when the Agent supports it. Do not silently change the requested audience or downgrade mass-send to publish-only. If no safe browser capability is available, preserve state and stop with a clear handoff.
