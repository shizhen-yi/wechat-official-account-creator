# Voice and layout presets

Treat writing voice and visual layout as independent choices. Recommend defaults, but allow free-form instructions.

## Voice presets

| ID | Best for | Guidance |
|---|---|---|
| `natural-story` | Daily life and photos | First person, concrete scenes, restrained ending, preserve spoken phrases. |
| `sharp-opinion` | Commentary | State the judgment early, separate evidence from opinion, avoid fake balance. |
| `calm-analysis` | Technology, work, and society | Clear claims, primary sources, measured language, explicit uncertainty. |
| `practical-guide` | Tutorials and methods | Reader problem first, executable steps, limitations and failure cases. |
| `warm-letter` | Family and personal reflection | Direct address, emotional specificity, no forced sentimentality. |
| `light-humor` | Everyday observations | Natural humor from details, no meme pile or exaggerated punchlines. |

## Layout presets

| ID | Visual character | Suggested theme |
|---|---|---|
| `clean` | Minimal decoration and high readability | `simple` |
| `modern` | Clear hierarchy and restrained color | `modern` |
| `editorial` | Magazine-like image rhythm and quotations | `grace` |
| `warm` | Soft accent color for life stories | `modern` with orange/rose |
| `professional` | Dense but structured information | `default` with blue/black |

The renderer's installed themes remain the source of truth. If a requested visual preset is unavailable, explain the closest supported mapping instead of inventing a rendered result.
