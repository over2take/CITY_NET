import { useReadWords } from '../hooks/useReadWords';

/** Words as the character shown reads them, each {formula} its number (2026-12-22, sheets/wordFormulas.ts). */
export function ReadWords({ text }: { text: string }) {
  return <>{useReadWords()(text)}</>;
}
