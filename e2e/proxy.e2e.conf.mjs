// The dev server of the e2e tests sends /api to the backend the tests run against.
export default {
  '/api': {
    target: process.env.E2E_API_URL ?? 'http://localhost:5081',
    secure: false,
  },
};
