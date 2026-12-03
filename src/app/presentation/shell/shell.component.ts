import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIcon, MatIconRegistry } from '@angular/material/icon';
import { MatListItem, MatListItemIcon, MatListItemTitle, MatNavList } from '@angular/material/list';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatSidenav, MatSidenavContainer, MatSidenavContent } from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { SessionStore } from '../../application/auth/session.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ThemeService } from '../../application/theme/theme.service';
import { isTeamLead } from '../../domain/auth/membership';
import { ThemeMode } from '../../domain/common/theme-mode';
import { BackdropComponent } from '../shared/backdrop/backdrop.component';
import { BrandComponent } from './brand.component';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';

const DESKTOP_QUERY = '(min-width: 1024px)';

interface SettingsLink {
  readonly segment: string;
  readonly labelKey: string;
}

/** Sections of "Project settings": of the project of the address. */
const SETTINGS_LINKS: readonly SettingsLink[] = [
  { segment: 'data-quality', labelKey: 'shell.nav.settings.dataQuality' },
  { segment: 'sync', labelKey: 'shell.nav.settings.sync' },
  { segment: 'members', labelKey: 'shell.nav.settings.members' },
  { segment: 'parameters', labelKey: 'shell.nav.settings.parameters' },
  { segment: 'audit', labelKey: 'shell.nav.settings.audit' },
  { segment: 'settings', labelKey: 'shell.nav.settings.project' },
];

const THEME_OPTIONS: readonly { mode: ThemeMode; labelKey: string }[] = [
  { mode: 'system', labelKey: 'shell.theme.system' },
  { mode: 'light', labelKey: 'shell.theme.light' },
  { mode: 'dark', labelKey: 'shell.theme.dark' },
];

/** The frame of every signed-in page: top bar, side navigation and the page itself. */
@Component({
  selector: 'app-shell',
  imports: [
    BackdropComponent,
    BrandComponent,
    EmptyStateComponent,
    MatButton,
    MatDivider,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatLabel,
    MatListItem,
    MatListItemIcon,
    MatListItemTitle,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatNavList,
    MatOption,
    MatSelect,
    MatSidenav,
    MatSidenavContainer,
    MatSidenavContent,
    MatToolbar,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly session = inject(SessionStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly transloco = inject(TranslocoService);

  constructor() {
    // Material components (the stepper, for one) draw their own icons with the default font set.
    // It is set here, not in app.config: importing the icon registry in the root would pull the
    // whole icon module into the initial bundle.
    inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined');
  }

  protected readonly settingsLinks = SETTINGS_LINKS;
  protected readonly themeOptions = THEME_OPTIONS;

  protected readonly user = this.session.user;
  protected readonly memberships = this.session.memberships;
  protected readonly activeProjectId = this.projects.activeProjectId;
  protected readonly activeMembership = this.projects.activeMembership;
  protected readonly themeMode = this.theme.mode;

  protected readonly isTeamLead = computed(() => isTeamLead(this.activeMembership()));

  /** The letters of the round avatar: of the first and the last word of the name. */
  protected readonly initials = computed(() => {
    const words = this.user()?.displayName.split(/\s+/).filter(Boolean) ?? [];
    const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return ends.map((word) => word.charAt(0).toUpperCase()).join('');
  });

  /** Permanent side navigation from 1024 px, a sliding one below. */
  protected readonly desktop = toSignal(
    this.breakpoints.observe(DESKTOP_QUERY).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(DESKTOP_QUERY) },
  );

  /** Pages that need a project show an empty state to a user who has none. */
  protected readonly needsProject = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.currentRouteNeedsProject()),
    ),
    { initialValue: this.currentRouteNeedsProject() },
  );

  protected readonly showNoProjects = computed(
    () => this.memberships().length === 0 && this.needsProject(),
  );

  protected roleLabel(role: string): string {
    return this.transloco.translate(`shell.role.${role}`);
  }

  protected selectProject(projectId: string): void {
    this.projects.setActive(projectId);
  }

  protected setTheme(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }

  protected async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }

  private currentRouteNeedsProject(): boolean {
    let snapshot: ActivatedRouteSnapshot | null = this.route.snapshot;
    while (snapshot !== null) {
      if (snapshot.data['requiresProject'] === true) {
        return true;
      }
      snapshot = snapshot.firstChild;
    }
    return false;
  }
}
