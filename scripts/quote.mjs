// A required substring can be present only inside a different number.
// Keep raw Unicode text and offsets. Never infer values or rewrite a draft.
export function inspectQuote(text, phrase) {
  const start = /^(?:\p{Sc})?\p{Nd}/u.test(phrase);
  const end = /\p{Nd}$/u.test(phrase);
  let exact = -1, partial = -1;
  if (!phrase) return {exact, partial};
  for (let i = text.indexOf(phrase); i !== -1; i = text.indexOf(phrase, i + 1)) {
    const j = i + phrase.length;
    // Each slice covers two Unicode code points even with supplementary digits.
    const left = start && /(?:[\p{Nd}+＋−－.．\u066b-]|\p{Nd}[,，\u066c])$/u.test(text.slice(Math.max(0, i - 4), i));
    const right = end && /^(?:\p{Nd}|[.,，．\u066b\u066c]\p{Nd})/u.test(text.slice(j, j + 4));
    if (left || right) {
      if (partial < 0) partial = i;
    } else if (exact < 0) exact = i;
    if ((!start && !end) || (exact >= 0 && partial >= 0)) break;
  }
  return {exact, partial};
}
