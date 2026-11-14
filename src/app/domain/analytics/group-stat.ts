/**
 * What every group of an analytics page has in common. A group is either shown, with its numbers,
 * or hidden, and a hidden group is a type with NO number fields at all: the mappers build it
 * without them, so no screen can show a figure of a group the API hid (not even a zero).
 * The threshold that hides a group lives on the server; nothing here knows or checks it.
 */
export interface GroupStat {
  /** The name of the group (a month `yyyy-MM`, an issue type, a component). */
  readonly key: string;
  readonly hidden: boolean;
}

/** A group the API hid: its name, and nothing else. */
export interface HiddenGroup extends GroupStat {
  readonly hidden: true;
}

/**
 * The mapper's rule: a group is hidden when the API says so explicitly, or when it has no figure
 * at all (every number is `null`). A group with only some numbers missing is NOT hidden.
 */
export function resolveHidden(
  explicit: boolean | null | undefined,
  figures: readonly (number | null)[],
): boolean {
  return explicit === true || figures.every((figure) => figure === null);
}
