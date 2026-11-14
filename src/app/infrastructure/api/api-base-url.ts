import { Provider } from '@angular/core';
import { API_BASE_URL } from './generated/api';

/**
 * The API is same-origin. The generated client already writes the `/api/v1` prefix into every
 * path (it comes from the contract), so the base URL stays empty. Dev proxy and nginx forward `/api`.
 */
export function provideApiBaseUrl(): Provider {
  return { provide: API_BASE_URL, useValue: '' };
}
