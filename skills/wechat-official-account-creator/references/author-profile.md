# Author profile

Use `<project>/.wechat-creator/profile.json` as optional local memory for the author's public-account identity. Start from `config/profile.example.json` in the open-source project.

## Precedence

Apply preferences in this order:

1. The current user request.
2. Explicit corrections in the current conversation.
3. The local author profile.
4. Skill defaults.

Never let a profile override a current privacy or safety instruction.

## Useful fields

- Account positioning and target readers.
- Long-term topic interests and excluded topics.
- Tone, first-person preference, and phrases to avoid.
- Whether to retain spoken language.
- Article length and title count.
- Preference for user photos versus generated images.
- Default theme, color, author, and comment settings.

## Profile updates

Treat profile creation or modification as a local write. Describe the fields and path, then follow the host authorization policy before saving. Do not infer a durable preference from one article unless the user asks to remember it.

Keep the profile local by default. Do not commit it, upload it, or include personal article history in the open-source repository.

## Learn from selected history

When the user asks the Agent to learn their style:

1. Ask them to select representative local articles or remote drafts; do not ingest the entire account silently.
2. For remote drafts, use `drafts --query` to match candidates and `draft-get` for the selected `media_id` values.
3. Extract recurring traits: point of view, opening pattern, paragraph rhythm, evidence density, humor, endings, title habits, and disliked expressions.
4. Show the proposed additions and the source articles used.
5. Follow the host authorization policy before updating `profile.json`.

Article-level voice and layout choices override the learned profile. Record `accepted`, `lightly_edited`, `rewritten`, or `rejected` feedback only when the user asks the project to remember it, together with the reason rather than the private conversation transcript.
