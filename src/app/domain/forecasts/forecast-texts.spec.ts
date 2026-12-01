import { abstainedForecast, analog, okForecast } from '../../../testing/fixtures/forecast';
import { DurationFormat } from '../common/duration';
import { adviceFor, reasonKey } from './abstain-advice';
import { formatEstimateHours, parseEstimateHours } from './estimate-input';
import { AbstainReason, isSimpleModel, usedAnalogCount } from './forecast';
import { buildSummary } from './summary';

const FORMAT: DurationFormat = {
  unit: 'hours',
  labels: { hour: 'год', minute: 'хв', day: ['день', 'дні', 'днів'], dayFraction: 'дня' },
};

describe('[UC-02] buildSummary', () => {
  it('takes the coverage from the API, never a constant', () => {
    const summary = buildSummary({ p15Minutes: 90, p50Minutes: 240, p85Minutes: 600 }, 0.7, FORMAT);

    expect(summary).toEqual({
      coverage: `70${String.fromCharCode(0xa0)}%`,
      from: '1 год 30 хв',
      to: '10 год',
      likely: '4 год',
    });
  });
});

describe('[UC-02] refusal texts', () => {
  const REASONS: AbstainReason[] = ['noHistory', 'noSimilar', 'tooFewIssues', 'spreadTooLarge'];

  it.each(REASONS)('has a reason key for %s', (reason) => {
    expect(reasonKey(reason)).toBe(`forecast.abstain.reason.${reason}`);
  });

  it('sends a team lead without history to the import', () => {
    expect(adviceFor('noHistory', { role: 'teamLead' })).toEqual([
      'forecast.abstain.advice.checkImportAndMapping',
    ]);
  });

  it('tells a developer without history to ask the team lead', () => {
    expect(adviceFor('noHistory', { role: 'developer' })).toEqual([
      'forecast.abstain.advice.askTeamLead',
    ]);
  });

  it.each([
    ['noSimilar', 'forecast.abstain.advice.fillFields'],
    ['tooFewIssues', 'forecast.abstain.advice.otherType'],
    ['spreadTooLarge', 'forecast.abstain.advice.refineDescription'],
  ] as const)('advises about %s regardless of the role', (reason, key) => {
    expect(adviceFor(reason, { role: 'developer' })).toEqual([key]);
    expect(adviceFor(reason, { role: 'teamLead' })).toEqual([key]);
  });

  it('never advises adding an analog by hand', () => {
    const all = REASONS.flatMap((reason) => adviceFor(reason, { role: 'teamLead' }));

    expect(all.join()).not.toContain('addAnalog');
  });
});

describe('[UC-02] parseEstimateHours', () => {
  it.each([
    ['8', 480],
    ['1,5', 90],
    ['1.5', 90],
    [' 2 ', 120],
    ['.25', 15],
    ['3,', 180],
  ])('reads "%s" as %i minutes', (text, minutes) => {
    expect(parseEstimateHours(text)).toEqual({ kind: 'ok', minutes });
  });

  it('treats an empty text as "no estimate"', () => {
    expect(parseEstimateHours('   ')).toEqual({ kind: 'empty' });
  });

  it.each(['abc', '1h', '1,2,3', '1e3'])('rejects the format of "%s"', (text) => {
    expect(parseEstimateHours(text)).toEqual({ kind: 'invalid', code: 'invalid_format' });
  });

  it.each(['-1', '- 2,5', '0', '0,001', '9'.repeat(400)])('rejects the value of "%s"', (text) => {
    expect(parseEstimateHours(text)).toEqual({ kind: 'invalid', code: 'out_of_range' });
  });

  it('writes minutes back as hours with a comma', () => {
    expect(formatEstimateHours(90)).toBe('1,5');
    expect(formatEstimateHours(100)).toBe('1,67');
    expect(formatEstimateHours(null)).toBe('');
  });
});

describe('forecast helpers', () => {
  it('counts the analogs the user did not exclude', () => {
    const forecast = okForecast({
      analogs: [analog({ rank: 1 }), analog({ rank: 2, excluded: true })],
    });

    expect(usedAnalogCount(forecast)).toBe(1);
    expect(usedAnalogCount(abstainedForecast())).toBe(0);
  });

  it('recognises a forecast of the earlier engine', () => {
    expect(isSimpleModel({ engine: 'simple', version: '0.1' })).toBe(true);
    expect(isSimpleModel(okForecast().model)).toBe(false);
  });
});
