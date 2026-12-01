import { ConsoleLogger } from './console-logger';

describe('[UC-08] ConsoleLogger', () => {
  it.each(['warn', 'error'] as const)('sanitizes what it prints with %s', (level) => {
    // Spy and stub in one: records the call and keeps the test output clean.
    const output = vi.spyOn(console, level).mockImplementation(() => undefined);

    new ConsoleLogger()[level]('failed for lead@demo.local with Bearer abc.def');

    expect(output).toHaveBeenCalledExactlyOnceWith('failed for [email] with Bearer [token]');
  });
});
