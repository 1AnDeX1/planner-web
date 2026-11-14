import { KnownSimilarityReasonCode, WhySimilar } from './forecast';

/** The codes of `contract/docs/forecasting.md`, "Why similar". */
export const KNOWN_SIMILARITY_CODES: readonly KnownSimilarityReasonCode[] = [
  'sameType',
  'sharedComponent',
  'sharedLabel',
  'similarComplexity',
  'sharedTerms',
];

export function isKnownSimilarityCode(code: string): code is KnownSimilarityReasonCode {
  return (KNOWN_SIMILARITY_CODES as readonly string[]).includes(code);
}

/** Translation key of a chip; a code the client does not know falls back to `whySimilar.unknown`. */
export function whySimilarKey(code: string): string {
  return `whySimilar.${isKnownSimilarityCode(code) ? code : 'unknown'}`;
}

/** The value of a chip as text: shared terms arrive joined with a comma. */
export function whySimilarValue(reason: WhySimilar): string {
  if (reason.value === null) {
    return '';
  }
  return reason.code === 'sharedTerms'
    ? reason.value
        .split(',')
        .map((term) => term.trim())
        .filter((term) => term.length > 0)
        .join(', ')
    : reason.value;
}
