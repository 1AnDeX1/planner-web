import { Pipe, PipeTransform } from '@angular/core';

/**
 * Binds every number to the word or the sign after it, so that a line never breaks between "10"
 * and its unit; it may still break between two such pairs. For what is shown only.
 */
@Pipe({ name: 'keepUnits' })
export class KeepUnitsPipe implements PipeTransform {
  transform(text: string): string {
    return text.replace(/(\d) (?=[\p{L}%])/gu, '$1\u00a0');
  }
}
