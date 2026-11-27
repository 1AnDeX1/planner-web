import { CreatedTrackerIssue } from '../../../domain/feedback/tracker-issue';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import { CreatedTrackerIssueDto } from '../generated/api';
import { mapForecast } from './forecast.mapper';

export function mapCreatedTrackerIssue(dto: CreatedTrackerIssueDto): CreatedTrackerIssue {
  // The generated type says `undefined` for an absent address; a JSON `null` is copied as it is.
  const url: unknown = dto.url;
  return {
    key: dto.key,
    url: typeof url === 'string' ? safeTrackerUrl(url) : null,
    forecast: mapForecast(dto.forecast),
    skippedComponents: [...(dto.skippedComponents ?? [])],
    sanitizedLabels: [...(dto.sanitizedLabels ?? [])],
    estimateSkipped: dto.estimateSkipped === true,
  };
}
