import { Me } from '../../app/domain/auth/credentials';
import { OTHER_PROJECT_ID, PROJECT_ID } from './forecast';

/** A made-up password of the fake authentication service; it opens nothing else. */
export const TEST_PASSWORD = 'correct-test-password';

export const ME_LEAD: Me = {
  user: { id: 'user-lead', displayName: 'Lead User' },
  memberships: [
    { projectId: PROJECT_ID, projectName: 'Demo Shop', role: 'teamLead' },
    { projectId: OTHER_PROJECT_ID, projectName: 'Small Project', role: 'developer' },
  ],
};

export const ME_DEVELOPER: Me = {
  user: { id: 'user-dev', displayName: 'Developer User' },
  memberships: [{ projectId: PROJECT_ID, projectName: 'Demo Shop', role: 'developer' }],
};

export const ME_WITHOUT_PROJECTS: Me = {
  user: { id: 'user-new', displayName: 'New User' },
  memberships: [],
};
