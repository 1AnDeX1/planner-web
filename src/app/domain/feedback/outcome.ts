import { ForecastRange, ForecastStatus } from '../forecasts/forecast';
import { ForecastLink } from './forecast-link';

/** How the actual time relates to the range of the forecast. */
export type Outcome = 'pending' | 'below' | 'within' | 'above';

/**
 * What the "result" column of the list shows. Besides the four outcomes there are three states with
 * no outcome: the linked issue gives no actual time (`noFact`), a forecast that is not linked to
 * anything, and a refusal (nothing to compare with).
 */
export type ResultKind = Outcome | 'noFact' | 'unlinked' | 'noForecast';

/**
 * The relation of the actual time to the range. `withinRange` is the API's verdict and is used as
 * it is; the only thing worked out here is the direction of a miss ("below" or "above"), by
 * comparing the actual time with the P15 and P85 the API returned. When the API gave no verdict
 * at all, the same comparison decides (P15 and P85 themselves count as inside).
 */
export function resolveOutcome(
  link: Pick<ForecastLink, 'actualMinutes' | 'withinRange'>,
  range: ForecastRange | null,
): Outcome {
  const actual = link.actualMinutes;
  if (actual === null) {
    return 'pending';
  }
  if (link.withinRange === true) {
    return 'within';
  }
  if (range === null) {
    // No range to compare with (a refusal): nothing can be said about the direction.
    return 'pending';
  }
  if (actual < range.p15Minutes) {
    return 'below';
  }
  if (actual > range.p85Minutes) {
    return 'above';
  }
  // The comparison says "inside". The API's "outside" is believed only as far as the direction
  // it implies can be read: with nothing else to go by that is the upper edge.
  return link.withinRange === false ? 'above' : 'within';
}

/** The result of one row of the list. */
export function resultKindOf(
  status: ForecastStatus,
  link: ForecastLink | null,
  range: ForecastRange | null,
): ResultKind {
  if (status === 'abstained') {
    return 'noForecast';
  }
  if (link === null) {
    return 'unlinked';
  }
  if (link.actualStatus === 'unavailable') {
    return 'noFact';
  }
  return resolveOutcome(link, range);
}

/** Translation key of the text of an outcome (the chip always carries text, never colour alone). */
export function outcomeLabelKey(kind: ResultKind): string {
  return `outcome.${kind}`;
}

/** The icon of the chip; the colour only supports it. */
export function outcomeIcon(kind: ResultKind): string {
  switch (kind) {
    case 'pending':
      return 'hourglass_empty';
    case 'within':
      return 'check_circle';
    case 'below':
      return 'arrow_downward';
    case 'above':
      return 'arrow_upward';
    case 'noForecast':
      return 'block';
    case 'noFact':
      return 'help';
    case 'unlinked':
      return 'link_off';
  }
}
