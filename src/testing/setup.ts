/** Global test setup: browser APIs that jsdom lacks, and a clean browser state for every test. */

class IntersectionObserverStub implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds = [];
  observe(): void {
    // Nothing is ever visible in jsdom.
  }
  unobserve(): void {
    // See observe().
  }
  disconnect(): void {
    // See observe().
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

class ResizeObserverStub implements ResizeObserver {
  observe(): void {
    // jsdom has no layout, so sizes never change.
  }
  unobserve(): void {
    // See observe().
  }
  disconnect(): void {
    // See observe().
  }
}

function matchMediaStub(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  };
}

globalThis.IntersectionObserver ??= IntersectionObserverStub;
globalThis.ResizeObserver ??= ResizeObserverStub;
window.matchMedia ??= matchMediaStub;
// jsdom implements neither; components call them after a user action.
Element.prototype.scrollIntoView ??= () => undefined;

afterEach(() => {
  // Real timers again, spies restored, nothing left in storage or in the document.
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-theme');
});
