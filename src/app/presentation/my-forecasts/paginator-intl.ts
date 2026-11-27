import { Injectable, inject } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslocoService } from '@jsverse/transloco';

/** The words of the paginator, from the translations. */
@Injectable()
export class TranslatedPaginatorIntl extends MatPaginatorIntl {
  private readonly transloco = inject(TranslocoService);

  override itemsPerPageLabel = this.transloco.translate('forecasts.list.pager.pageSize');
  override nextPageLabel = this.transloco.translate('forecasts.list.pager.next');
  override previousPageLabel = this.transloco.translate('forecasts.list.pager.previous');
  override firstPageLabel = this.transloco.translate('forecasts.list.pager.first');
  override lastPageLabel = this.transloco.translate('forecasts.list.pager.last');

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    const start = length === 0 ? 0 : page * pageSize + 1;
    return this.transloco.translate('forecasts.list.pager.range', {
      start,
      end: Math.min((page + 1) * pageSize, length),
      total: length,
    });
  };
}
