/** Layer boundaries of planner-web (plans/00-architecture.md, section 3.2). */
const APP = '^src/app';
const GENERATED = `${APP}/infrastructure/api/generated/`;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-imports-only-domain',
      severity: 'error',
      comment: 'domain is pure TypeScript: no Angular, RxJS, other layers or packages.',
      from: { path: `${APP}/domain/` },
      to: { pathNot: `${APP}/domain/` },
    },
    {
      name: 'application-allowed-imports',
      severity: 'error',
      comment:
        'application may import domain and @angular/core only (no HTTP, Material, infrastructure, presentation, generated client).',
      from: { path: `${APP}/application/` },
      to: {
        pathNot: [`${APP}/(domain|application)/`, '^node_modules/@angular/core/'],
      },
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
      to: { path: `${APP}/app\.(config|routes)\.ts$` },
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
