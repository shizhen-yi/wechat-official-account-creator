# Publishing workflow

## Connect and take over Drafts

Connect each account once:

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs connect \
  --project-root <project> \
  --account <alias>
```

The local binding stores only an account alias, display label, non-secret credential fingerprint, credential source, capabilities, and last verification time. It never stores the AppSecret, access token, or browser cookie. The first explicitly connected account becomes the reusable default; use `connect --set-default` to change it deliberately. Later commands reuse the binding and stop only when account identity, credentials, permissions, or session state changes.

Match existing drafts without asking the user for technical IDs:

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs drafts --project-root <project> --query <title-or-keyword>
node <skill-dir>/scripts/wechat-pipeline.mjs draft-get --project-root <project> --media-id <matched-media-id>
```

`drafts` maintains a private local index for fast title, author, and digest matching. `draft-get` returns full remote content for Agent-assisted continuation. Do not implement or invoke automatic draft deletion.

## Prepare

Run:

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root <project> \
  --file <article.md> \
  --render \
  --intent draft
```

Verify `title`, `accountLabel`, `assetCount`, theme, render result, `bundleHash`, and the named action. Retain the returned `confirmation.token` internally. If any bundle input, action, target draft/index, account, or audience changes, run preparation again.

Protected projects keep a successful render record for the exact `bundleHash`. Draft writes and publication stop with `RENDERED_PREVIEW_REQUIRED` when that record is absent; do not disable the gate to bypass a rendering problem.

If the article exists only in the conversation, first follow the host authorization policy to create its source file and assets. The controller requires a concrete article file and must not publish directly from an unrecorded chat draft.

## Draft

Name the account, title, and exact action. After explicit confirmation, run:

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs draft \
  --project-root <project> \
  --file <article.md> \
  --confirm <action-token>
```

The token binds `draft`, the account, and the exact `bundleHash`; the user does not need to retype it. A generic “OK” from before preparation, from another account, another action, or another bundle is not valid.

An identical saved bundle returns the existing draft instead of creating a duplicate. An unknown draft result requires manual inspection of Drafts; do not blindly retry.

To replace an article inside a matched existing draft, prepare with the exact target, render, review, then run after explicit confirmation:

```bash
node <skill-dir>/scripts/wechat-pipeline.mjs prepare \
  --project-root <project> \
  --file <article.md> \
  --render \
  --intent draft-update \
  --media-id <matched-media-id> \
  --index 0

node <skill-dir>/scripts/wechat-pipeline.mjs draft-update \
  --project-root <project> \
  --file <article.md> \
  --media-id <matched-media-id> \
  --index 0 \
  --confirm <action-token>
```

This token binds the selected `media_id` and `index`. The command updates that remote draft in place and does not create or delete another draft. If the network result is ambiguous, stop and inspect that `media_id`; do not retry blindly.

## Publication choice

After a draft is saved, query the audience when possible and offer:

- `OK，发表并群发`: direct mass-send from the draft to all followers.
- `OK，仅发表`: public publication without follower notification.
- `暂不发布`: no external call.

If the follower count cannot be read, disclose the audience as “全部当前粉丝（人数未知）” before confirmation. Never invent a count or change the audience to avoid the missing number.

Do not interpret a generic acknowledgement outside this explicit choice as publication approval.

After the choice, run `prepare --intent publish-only --media-id <saved-draft>` or `prepare --intent publish-and-mass --media-id <saved-draft>`. Use only the returned token for the corresponding command. A draft-save token can never authorize publication, and a publish-only token can never authorize mass-send.

## Publish only

Use exactly one route:

```text
draft media_id -> freepublish/submit -> freepublish/get
```

Only the final success status is completion. An ambiguous submit without a `publish_id` must stop for manual inspection.

## Publish and mass-send

Use exactly one route:

```text
draft media_id -> message/mass/sendall -> message/mass/get
```

Do not call `freepublish/submit` first. Reuse the deterministic `clientmsgid` only through the guarded reconciliation command after an ambiguous result.

## Recovery

- `resume-publish`: poll a known `publish_id`; do not submit again.
- `resume-mass`: poll a known `msg_id`; do not submit again.
- `reconcile-mass`: require state `unknown`, a fresh `reconcile-mass` action token scoped to the same bundle, target draft, and all-followers audience, plus the delay and same `clientmsgid`.
- Administrator protection: finish the same confirmed action in the user's existing signed-in browser when available.

Report the final external state and permanent URL when verified.
