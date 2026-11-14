/**
 * Whether what the user typed is the key of the project: exact, case-sensitive, spaces at the
 * ends ignored. (The server is more lenient about case; asking for the exact key is on purpose.)
 * An empty input never matches.
 */
export function confirmKeyMatches(input: string, projectKey: string): boolean {
  const typed = input.trim();
  return typed !== '' && typed === projectKey.trim();
}
