import "server-only";
import DATA from "./ipa.json";
import { ipaOf as look, tidy } from "./ipa-core";
import { MATHS_IPA } from "./ipa-maths";

/** Pronunciation of a term; "" when a word is unknown, because a guess would teach a mistake. */
export const ipaOf = (term: string) => look(term, (w) => MATHS_IPA[w] ?? (Object.hasOwn(DATA, w) ? tidy((DATA as Record<string, string>)[w]) : undefined));
