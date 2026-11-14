import { AppError, CLIENT_UNEXPECTED } from '../../../domain/common/app-error';
import { ExclusionReason, WeightHint } from '../../../domain/forecasts/forecast';
import { RecalcState } from '../../../domain/forecasts/recalc-state';
import { RecalculateForecastRequest } from '../generated/api';

/** The spellings the API accepts: camelCase, as for every enumeration (snake_case is rejected). */
const EXCLUSION_REASONS: readonly ExclusionReason[] = [
  'otherTechnology',
  'anomaly',
  'tooOld',
  'other',
];
const WEIGHT_HINTS: readonly WeightHint[] = ['less', 'more'];

function checked<T extends string>(value: string, allowed: readonly T[]): T {
  const found = allowed.find((item) => item === value);
  if (found === undefined) {
    // A value outside the contract is a defect of this client: better not to send it.
    throw new AppError({ status: 0, code: CLIENT_UNEXPECTED });
  }
  return found;
}

/**
 * The body of a recalculation, built from the user's actions and nothing else. `normal` is the
 * absence of a hint, so it is never sent. The contract requires `note`; there is no field for it
 * in the UI, hence `null`. An absent estimate is `null` too.
 */
export function toRecalculateRequest(state: RecalcState): RecalculateForecastRequest {
  return RecalculateForecastRequest.fromJS({
    excluded: state.excluded.map((entry) => ({
      issueId: entry.issueId,
      reason: checked(entry.reason, EXCLUSION_REASONS),
      note: null,
    })),
    weightHints: Object.entries(state.weightHints)
      .filter(([, hint]) => hint !== 'normal')
      .map(([issueId, hint]) => ({ issueId, hint: checked(hint, WEIGHT_HINTS) })),
    forced: [...state.forced],
    userEstimateMinutes: state.userEstimateMinutes,
  });
}
