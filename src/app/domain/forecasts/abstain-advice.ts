import { ProjectRole } from '../auth/role';
import { AbstainReason } from './forecast';

export interface AdviceContext {
  readonly role: ProjectRole;
}

/** Translation key of the sentence that says why there is no forecast. */
export function reasonKey(reason: AbstainReason): string {
  return `forecast.abstain.reason.${reason}`;
}

/** Translation keys of what the user can do about a refusal, most useful first. */
export function adviceFor(reason: AbstainReason, context: AdviceContext): readonly string[] {
  switch (reason) {
    case 'noHistory':
      return [
        context.role === 'teamLead'
          ? 'forecast.abstain.advice.checkImportAndMapping'
          : 'forecast.abstain.advice.askTeamLead',
      ];
    case 'tooFewIssues':
      // Adding an analog by hand is not advised: a forced issue is part of the history already
      // counted, so it does not raise the number of usable issues (forecasting.md, step 3).
      return ['forecast.abstain.advice.fillFields'];
    case 'spreadTooLarge':
      return ['forecast.abstain.advice.refineDescription'];
  }
}
