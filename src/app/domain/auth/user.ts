/**
 * The signed-in user. The contract exposes only the id and the display name (no e-mail),
 * which is also all the interface needs.
 */
export interface UserProfile {
  readonly id: string;
  readonly displayName: string;
}
