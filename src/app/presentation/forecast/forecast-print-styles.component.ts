import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * How the page of a forecast prints: no navigation, the light scheme, the range, the confidence and
 * the analogs. The rules have to reach the shell around the page, hence no encapsulation; they are
 * in the document only while a forecast page is, and none of them is in the initial bundle.
 */
@Component({
  selector: 'app-forecast-print-styles',
  template: '',
  styleUrl: './forecast-print-styles.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastPrintStylesComponent {}
