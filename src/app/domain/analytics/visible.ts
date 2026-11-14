import { GroupStat, HiddenGroup } from './group-stat';

type Shown<T extends GroupStat> = Exclude<T, HiddenGroup>;

/** The groups that have numbers, in the order the API gave them. */
export function visibleGroups<T extends GroupStat>(groups: readonly T[]): Shown<T>[] {
  return groups.filter((group): group is Shown<T> => !group.hidden);
}

/** The groups the API hid, in the order the API gave them. */
export function hiddenGroups<T extends GroupStat>(groups: readonly T[]): Extract<T, HiddenGroup>[] {
  return groups.filter((group): group is Extract<T, HiddenGroup> => group.hidden);
}
