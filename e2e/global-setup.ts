import { APIRequestContext, expect, request } from '@playwright/test';
import { LEAD_EMAIL, password } from './helpers/accounts';

interface Membership {
  readonly projectId: string;
  readonly projectName: string;
}

interface IssueHit {
  readonly key: string;
  readonly title: string;
  readonly issueType: string;
  readonly targetSource: 'worklog' | 'estimate';
}

/** What the specs read from the environment after the setup. */
export interface E2eData {
  readonly projectId: string;
  /** A forecast of the team lead: "someone else's" for the developer. */
  readonly forecastId: string;
  /** A task description the demo history has similar issues for, so it gets a range. */
  readonly title: string;
  readonly issueType: string;
  /** A completed issue with a work log: linking it gives an actual time. */
  readonly loggedKey: string;
}

async function json<T>(
  api: APIRequestContext,
  path: string,
  token: string,
  data?: unknown,
): Promise<T> {
  const headers = { Authorization: `Bearer ${token}` };
  const response =
    data === undefined ? await api.get(path, { headers }) : await api.post(path, { headers, data });
  expect(response.ok(), `${path} answered ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/**
 * Waits for the backend and its demo data, then prepares one forecast of the team lead. It signs in
 * once, so no spec file needs a second sign-in to have "another user's" data.
 */
export default async function globalSetup(): Promise<void> {
  const baseURL = process.env['E2E_API_URL'] ?? 'http://localhost:5081';
  const api = await request.newContext({ baseURL });
  try {
    await expect
      .poll(
        async () => {
          const ping = await api.get('/api/v1/system/ping').catch(() => null);
          return ping?.status() ?? 0;
        },
        { message: `no backend at ${baseURL}`, timeout: 60_000 },
      )
      .toBe(200);

    const login = await api.post('/api/v1/auth/login', {
      data: { email: LEAD_EMAIL, password: password() },
    });
    expect(login.status(), 'sign-in of the demo team lead').toBe(200);
    const token = ((await login.json()) as { accessToken: string }).accessToken;

    const me = await json<{ memberships: Membership[] }>(api, '/api/v1/me', token);
    const demo = me.memberships.find((item) => item.projectName === 'Demo Shop');
    expect(demo, 'the demo project "Demo Shop"').toBeDefined();
    const projectId = demo?.projectId ?? '';

    // The demo import runs in the background after the start.
    await expect
      .poll(
        async () =>
          (
            await json<{ readiness: { level: string } }>(
              api,
              `/api/v1/projects/${projectId}`,
              token,
            )
          ).readiness.level,
        { message: 'the demo import', timeout: 180_000, intervals: [1000, 2000, 5000] },
      )
      .toBe('green');

    const hits = await json<IssueHit[]>(
      api,
      `/api/v1/projects/${projectId}/issues/search?q=DEMO-1&limit=20`,
      token,
    );
    // Only a logged time counts as the actual one; an estimate does not.
    const logged = hits.find((hit) => hit.targetSource === 'worklog');
    expect(logged, 'a completed demo issue with a work log').toBeDefined();
    let data: E2eData | null = null;
    for (const hit of hits) {
      const forecast = await json<{ id: string; status: string }>(
        api,
        `/api/v1/projects/${projectId}/forecasts`,
        token,
        {
          title: hit.title,
          issueType: hit.issueType,
          components: [],
          labels: [],
          userEstimateMinutes: 480,
        },
      );
      if (forecast.status === 'ok') {
        data = {
          projectId,
          forecastId: forecast.id,
          title: hit.title,
          issueType: hit.issueType,
          loggedKey: logged?.key ?? '',
        };
        break;
      }
    }
    expect(data, 'a demo task that gets a forecast with a range').not.toBeNull();
    process.env['E2E_DATA'] = JSON.stringify(data);
  } finally {
    await api.dispose();
  }
}
