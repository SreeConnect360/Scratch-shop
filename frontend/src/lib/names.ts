/** Drops digits and symbols while a name is typed. Letters of every language and marks like in "O'Neil-Rao Jr." stay. */
export const onlyLetters = (typed: string): string => typed.replace(/[^\p{L}\p{M}\s.'’-]/gu, "").replace(/^\s+/, "");
