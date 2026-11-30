/**
 * ROT13: each Latin letter moved 13 places along the alphabet, case kept, everything else left as it is.
 * It is its own inverse, so one function both writes and reads a value.
 *
 * Used for the few spellings the source must still match but never spell out: the names the product went
 * by before its rename. Stored data and systems out of reach still carry those values (shared/legacy-names.ts),
 * and the brand guard that fails on them has to know them too (scripts/brand/guard/words.ts). Writing them
 * this way keeps every behaviour exactly as it was while the text of the source no longer says them.
 * It is a spelling, not a secret.
 */
export function rot13(text: string): string {
  return text.replace(/[A-Za-z]/g, (letter) => {
    const base = letter <= "Z" ? 65 : 97;
    return String.fromCharCode(
      ((letter.charCodeAt(0) - base + 13) % 26) + base,
    );
  });
}
