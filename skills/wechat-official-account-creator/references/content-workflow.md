# Content workflow

## Input routing

Accept five practical starting points:

1. A topic or opinion.
2. A personal story or fragmented notes.
3. A reference URL or research bundle.
4. An existing draft.
5. Photos with little or no written context.

When the user has no topic, read the author profile and current public sources, then provide exactly five candidates. Do not restrict candidates to AI. Mix only categories that plausibly fit the profile, such as daily life, work, learning, technology, business, travel, relationships, books, or current affairs.

When current browsing is unavailable, say so briefly and use evergreen, seasonal, or author-timeline ideas instead. Do not present them as verified real-time hotspots. Keep the five candidates meaningfully varied rather than producing five versions of the same category.

Each candidate must include:

- What happened or what the subject is.
- Why it is worth writing now.
- The author's likely angle.
- What personal material could make it original.
- Evidence availability and material risks.
- A provisional headline, not a finished article.

## Minimal interview

Reflect the intended thesis before drafting. Ask no more than the smallest useful set of questions. Typical high-value questions are:

- Who should read this?
- Is the piece mainly a record, an opinion, or a practical guide?
- Which names, places, faces, or private details must stay hidden?
- Which sentence or viewpoint must remain in the author's own words?

Skip questions already answered by the request, profile, images, or prior messages.

## Article package

Produce:

- Three to five title options and one recommendation.
- A summary of at most 120 Chinese characters.
- A complete article with a strong first screen and mobile-friendly paragraphs.
- Source notes for researched facts.
- A cover concept and body-image plan.
- Suggested image positions and captions.

Separate fact from opinion. Do not copy the structure or distinctive phrasing of a reference article. Verify unstable claims with current primary sources when browsing is available; otherwise disclose the limitation.

## Voice and editing

Preserve the author's stance and recognizable phrasing. Remove generic AI patterns: inflated meaning, forced three-part lists, vague attribution, repetitive transitions, promotional language, fake quotes, and a mandatory uplifting ending.

Let the user edit conversationally: “use title two,” “make it less literary,” “remove photo three,” “keep my original sentence,” or “do not elevate the ending.” Apply the request to the complete package and regenerate the preview.

## Images

Prefer the user's own photos for personal stories. Inspect them before describing or selecting them. Ask before exposing faces, precise locations, children, license plates, documents, or private screens.

Copy every approved image into the article package before final preparation. Do not keep hot-linked remote images in Markdown because their bytes can change after review.

If the user describes photos but has not attached the actual files, complete the text draft and label all image choices, crops, and captions as provisional. Ask for the originals before final image selection or visual preview, and never invent visible details.

When an image-generation tool exists, generate only assets that improve click-through or comprehension. Record the prompt and intended placement. Without image generation, continue with user photos or a text-first article.

## Preview gate

Check at a phone width before requesting draft approval:

- Title wrapping and first-screen density.
- Paragraph rhythm and font size.
- Cover and body-image loading.
- Image proportions, captions, and privacy.
- Horizontal overflow.
- Citation and link presentation.
- Summary, author, theme, and comment settings.

The preview must represent the same bytes and assets later hashed by `prepare`.

Before local file-write authorization, provide a text-only first-screen preview in the conversation. Generate the rendered mobile preview only after the host environment allows the required files to be created; that rendered version must be the one passed to `prepare`.
