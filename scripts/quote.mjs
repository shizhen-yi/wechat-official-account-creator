// A required substring can be present only inside a different number.
// Keep raw Unicode text and offsets. Never infer values or rewrite a draft.
export function inspectQuote(text, phrase) {
  const start = /^(?:\p{Sc})?\p{Nd}/u.test(phrase);
  const end = /\p{Nd}$/u.test(phrase);
  const latinLeft = /^\p{Script=Latin}/u.test(phrase);
  const latinRight = /[\p{Script=Latin}\p{M}]$/u.test(phrase);
  let exact = -1, partial = -1, review = -1;
  if (!phrase) return {exact, partial, review};
  for (let i = text.indexOf(phrase); i !== -1; i = text.indexOf(phrase, i + 1)) {
    const j = i + phrase.length;
    // Each slice covers two Unicode code points even with supplementary digits.
    const left = start && /(?:[\p{Nd}+＋−－.．\u066b-]|\p{Nd}[,，\u066c])$/u.test(text.slice(Math.max(0, i - 4), i));
    const right = end && /^(?:\p{Nd}|[.,，．\u066b\u066c]\p{Nd})/u.test(text.slice(j, j + 4));
    if (left || right) {
      if (partial < 0) partial = i;
      continue;
    }
    if (exact < 0) exact = i;
    // A literal occurrence can still deserve a look. Inspect each occurrence
    // until we have a witness for every possible warning. Bound the lookback
    // and stay on the same line, as the editor checks one block at a time.
    if (review < 0) {
      const before = text.slice(Math.max(0, i - 48), i);
      const joined = (latinLeft && /[\p{Script=Latin}\p{M}\p{Nd}_]$/u.test(before)) ||
        (latinRight && /^[\p{Script=Latin}\p{M}\p{Nd}_]/u.test(text.slice(j, j + 2)));
      const negated = /(?:^|[^\p{L}\p{M}\p{Nd}_])(?:no|not|never|without|cannot|[a-z]+n['’]t)[ \t\u00a0]+$/iu.test(before) ||
        /(?:不|未|无|没|没有|并非|不是|不能|不会|禁止|不可|无法|别|勿)[ \t\u00a0]*$/u.test(before);
      if (joined || negated) review = i;
    }
    if (review >= 0 && (partial >= 0 || (!start && !end))) break;
  }
  return {exact, partial, review};
}
