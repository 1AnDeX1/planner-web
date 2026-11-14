import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { AccountSectionComponent } from './account-section.component';
import { AccuracySectionComponent } from './accuracy-section.component';
import { PrivacySectionComponent } from './privacy-section.component';
import { TrackerAccountSectionComponent } from './tracker-account-section.component';

/**
 * `/profile`: always about the signed-in user. It takes no id (not in the address, not in a
 * request): the accuracy and the tracker account are the caller's own, by construction.
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    AccountSectionComponent,
    AccuracySectionComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    PrivacySectionComponent,
    TrackerAccountSectionComponent,
    TranslocoPipe,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'profile.title' | transloco" />
      <div class="sections">
        <app-account-section />
        @if (hasProject()) {
          <app-tracker-account-section />
          <app-accuracy-section />
        } @else {
          <app-empty-state icon="folder_off" [message]="'shell.noProjects.message' | transloco" />
        }
        <app-privacy-section />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .page {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 16px;
    }

    .sections {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  private readonly projects = inject(ProjectContextStore);

  protected readonly hasProject = computed(() => this.projects.activeProjectId() !== null);
}
