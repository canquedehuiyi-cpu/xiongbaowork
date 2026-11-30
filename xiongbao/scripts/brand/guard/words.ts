import { rot13 } from "../../../shared/rot13";

/*
 * The names this product no longer goes by: the upstream project it was first built from, and the
 * third-party library that project was published under. This file is the one place that holds them,
 * and it holds them ROT13-encoded (shared/rot13.ts), so that no file of the source spells them: the brand
 * guard (scan.ts) reads this file, its own code and its word lists like any other file and fails on an
 * old name in any of them. A test that has to say "this output carries none of them", or has to build
 * an input that does, imports them from here instead of writing them out.
 */

/** The upstream product as a lowercase identifier, and the library's name the same way. */
const PRODUCT = rot13("bcraobg");
const LIBRARY_WORD = rot13("pbcvybgxvg");
const [OPEN, BOT] = [PRODUCT.slice(0, 4), PRODUCT.slice(4)];

/** The acceptance search words, case-insensitive: the product with or without `-`, `_` or `.` inside, and the library. */
export const OLD_NAME = new RegExp(
  [
    PRODUCT,
    `${OPEN}-${BOT}`,
    `${OPEN}_${BOT}`,
    `${OPEN}\\.${BOT}`,
    LIBRARY_WORD,
  ].join("|"),
  "i",
);

/** The same, for counting or replacing every occurrence. */
export const OLD_NAMES = new RegExp(OLD_NAME.source, "gi");

/** The upstream product, as it was spelled in prose and as a lowercase identifier. */
export const OLD_PRODUCT = rot13("BcraObg");
export const OLD_PRODUCT_LOWER = PRODUCT;
/** Its environment-variable prefix before v0.2.16. */
export const OLD_ENV_PREFIX = rot13("BCRAOBG_");

/** The third-party library: its name and the scope its npm packages are published under. */
export const LIBRARY = rot13("PbcvybgXvg");
export const LIBRARY_LOWER = LIBRARY_WORD;
export const LIBRARY_SCOPE = `@${LIBRARY_WORD}/`;
