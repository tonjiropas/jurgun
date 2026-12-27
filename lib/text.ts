/** Normalise an answer so "The Moon Landing!" and "moon landing" compare equal. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    // keep letters/marks/digits from any script (Thai vowels and tone marks are \p{M})
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\b(a|an|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ /g, '');
}

export function cleanInput(text: unknown, max: number): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
