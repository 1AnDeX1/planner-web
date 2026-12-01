/** Layer boundaries of planner-web (plans/00-architecture.md, section 3.2). */
const APP = '^src/app';
const GENERATED = `${APP}/infrastructure/api/generated/`;
const SPEC = '[.]spec[.]ts$';
const TESTING = '^src/testing/';
const RUNNER = '^node_modules/(vitest|@vitest)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-imports-only-domain',
      severity: 'error',
      comment: 'domain is pure TypeScript: no Angular, RxJS, other layers or packages.',
      from: { path: `${APP}/domain/`, pathNot: SPEC },
      to: { pathNot: `${APP}/domain/` },
    },
    {
      name: 'domain-spec-imports',
      severity: 'error',
      comment: 'A domain spec needs nothing but domain, plain fixtures and the test runner.',
      from: { path: `${APP}/domain/.*${SPEC}` },
      to: { pathNot: [`${APP}/domain/`, `${TESTING}fixtures/`, RUNNER] },
    },
    {
      name: 'application-allowed-imports',
      severity: 'error',
      comment:
        'application may import domain and @angular/core only (no HTTP, Material, infrastructure, presentation, generated client).',
      from: { path: `${APP}/application/`, pathNot: SPEC },
      to: {
        pathNot: [`${APP}/(domain|application)/`, '^node_modules/@angular/core/'],
      },
    },
    {
      name: 'application-spec-imports',
      severity: 'error',
      comment: 'An application spec may add the test doubles and the test runner, nothing else.',
      from: { path: `${APP}/application/.*${SPEC}` },
      to: {
        pathNot: [`${APP}/(domain|application)/`, '^node_modules/@angular/core/', TESTING, RUNNER],
      },
    },
    {
      name: 'test-doubles-never-reach-infrastructure',
      severity: 'error',
      comment: 'src/testing implements application ports; it never reaches infrastructure.',
      from: { path: TESTING },
      to: { path: `${APP}/infrastructure/` },
    },
    {
      name: 'production-code-never-imports-tests',
      severity: 'error',
      comment: 'Test doubles, specs and the runner stay out of the application.',
      from: { path: '^src/', pathNot: [SPEC, TESTING] },
      to: { path: [TESTING, SPEC, RUNNER] },
    },
    {
      name: 'infrastructure-no-presentation',
      severity: 'error',
      comment: 'infrastructure may not import presentation or Material.',
      from: { path: `${APP}/infrastructure/` },
      to: { path: [`${APP}/presentation/`, '^node_modules/@angular/material/'] },
    },
    {
      name: 'presentation-no-infrastructure',
      severity: 'error',
      comment: 'presentation may not import infrastructure (and thus the generated client).',
      from: { path: `${APP}/presentation/` },
      to: { path: `${APP}/infrastructure/` },
    },
    {
      name: 'generated-client-only-from-infrastructure',
      severity: 'error',
      comment: 'The generated API client is imported only from infrastructure.',
      from: { pathNot: [`${APP}/infrastructure/`] },
      to: { path: GENERATED },
    },
    {
      name: 'layers-do-not-import-composition-root',
      severity: 'error',
      comment: 'app.config.ts / app.routes.ts are the composition root; layers never import them.',
      from: { path: `${APP}/(domain|application|infrastructure|presentation)/` },
      to: { path: `${APP}/app[.](config|routes)[.]ts$` },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    moduleSystems: ['es6', 'cjs'],
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
