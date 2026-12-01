import { ExportedFile } from '../../domain/feedback/csv-export';

/** How long the address of the file lives: the browser needs it a moment after the click. */
const REVOKE_AFTER_MS = 1000;

/** Hands a file the application received to the browser's downloads. */
export function saveFile(document: Document, file: ExportedFile): void {
  const url = URL.createObjectURL(file.content);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}
