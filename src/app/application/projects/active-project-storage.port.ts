/** Remembers the id of the active project between visits. Must never throw. */
export abstract class ActiveProjectStoragePort {
  abstract read(): string | null;
  abstract write(projectId: string): void;
}
