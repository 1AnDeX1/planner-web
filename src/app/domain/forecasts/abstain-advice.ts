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
    case 'noSimilar':
      return ['forecast.abstain.advice.fillFields'];
    case 'tooFewIssues':
      // Adding an analog by hand is not advised: an added issue must be of the same type and is
      // taken from the history already counted, so it does not lift the number needed.
      return ['forecast.abstain.advice.otherType'];
    case 'spreadTooLarge':
      return ['forecast.abstain.advice.refineDescription'];
  }
}
