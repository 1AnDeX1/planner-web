import { forecastInput, okForecast } from '../../../testing/fixtures/forecast';
import { AppError } from '../common/app-error';
import {
  canSendAgain,
  creationFailureKind,
  formatTrackerMessages,
  initialDraft,
  toIssueRequest,
} from './tracker-issue';

describe('[UC-10] draft of a tracker issue', () => {
  const forecast = okForecast();

  it('starts from the forecast with both extra fields unticked', () => {
    expect(initialDraft(forecast)).toEqual({
      summary: 'Add export to CSV',
      description: 'The list needs an export button',
      issueTypeName: 'Story',
      includeEstimate: false,
      includeForecastRange: false,
    });
  });

  it('sends nothing when nothing was changed', () => {
    expect(toIssueRequest(forecast, initialDraft(forecast))).toEqual({});
  });

  it('sends only what differs from the defaults', () => {
    const draft = { ...initialDraft(forecast), summary: '  New title ', issueTypeName: 'Bug' };

    expect(toIssueRequest(forecast, draft)).toEqual({
      summary: 'New title',
      issueTypeName: 'Bug',
    });
  });

  it('sends an emptied description as "no description"', () => {
    const draft = { ...initialDraft(forecast), description: '' };

    expect(toIssueRequest(forecast, draft)).toEqual({ description: '' });
  });

  it('sends the extra fields only when the user ticks them', () => {
    const draft = { ...initialDraft(forecast), includeEstimate: true, includeForecastRange: true };

    expect(toIssueRequest(forecast, draft)).toEqual({
      includeEstimate: true,
      includeForecastRange: true,
    });
  });

  it('writes no estimate for a forecast that has none', () => {
    const without = okForecast({ input: forecastInput({ userEstimateMinutes: null }) });
    const draft = { ...initialDraft(without), includeEstimate: true };

    expect(toIssueRequest(without, draft)).toEqual({});
  });
});

describe('[UC-10] failures of the creation', () => {
  const error = (code: string, status = 400) => new AppError({ status, code });

  it.each([
    ['tracker.request_not_sent', 502, 'notSent'],
    ['forecast.creation_in_progress', 409, 'inProgress'],
    ['tracker.unavailable', 502, 'unknown'],
    ['tracker.bad_response', 502, 'unknown'],
    ['forecast.issue_created_not_linked', 500, 'createdNotLinked'],
    ['forecast.already_linked', 409, 'alreadyLinked'],
    ['tracker.issue_creation_disabled', 403, 'blocked'],
    ['forecast.refused', 409, 'blocked'],
    ['tracker.rate_limited', 502, 'fixable'],
  ] as const)('reads %s as "%s"', (code, status, kind) => {
    expect(creationFailureKind(error(code, status))).toBe(kind);
  });

  it.each([0, 500, 503])('treats an unrecognised failure with status %i as unknown', (status) => {
    expect(creationFailureKind(error('something.new', status))).toBe('unknown');
  });

  it('treats an unrecognised client error as "nothing was created"', () => {
    expect(creationFailureKind(error('validation.failed', 400))).toBe('fixable');
  });

  it('allows sending again only when nothing can have been created', () => {
    expect(canSendAgain('notSent')).toBe(true);
    expect(canSendAgain('fixable')).toBe(true);
    expect(
      (['inProgress', 'unknown', 'createdNotLinked', 'alreadyLinked', 'blocked'] as const).some(
        canSendAgain,
      ),
    ).toBe(false);
  });

  it('keeps the words of the tracker as short single lines', () => {
    const messages = formatTrackerMessages([' a\n  b ', '   ', 'x'.repeat(500)]);

    expect(messages[0]).toBe('a b');
    expect(messages).toHaveLength(2);
    expect(messages[1]).toHaveLength(300);
  });

  it('shows at most ten messages', () => {
    expect(formatTrackerMessages(Array(25).fill('m'))).toHaveLength(10);
    expect(formatTrackerMessages(undefined)).toEqual([]);
  });
});
