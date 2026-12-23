import { createContext, useContext } from 'react';
import { readWords, type WordNumbers } from '../sheets/wordFormulas';

/**
 * What the {formula}s in words come to on the character shown (2026-12-22, sheets/wordFormulas.ts), given by the sheet and the windows
 * about a character to everything in them that shows words. None given, words show as typed.
 */
export const WordNumbersContext = createContext<WordNumbers>({});

/** Reads words as the character shown reads them. */
export function useReadWords(): <T extends string | undefined>(text: T) => T {
  const numbers = useContext(WordNumbersContext);
  return <T extends string | undefined>(text: T) => (text === undefined ? text : readWords(text, numbers)) as T;
}
