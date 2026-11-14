import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MetaStore } from '../../application/system/meta.store';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';

/** Stub page: shows the `meta` response of the real backend, end to end through all layers. */
@Component({
  selector: 'app-api-status',
  imports: [ErrorStateComponent, MatIcon, MatProgressBar, TranslocoPipe],
  templateUrl: './api-status.page.html',
  styleUrl: './api-status.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiStatusPage implements OnInit {
  protected readonly store = inject(MetaStore);

  ngOnInit(): void {
    void this.store.load();
  }
}
