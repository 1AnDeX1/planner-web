import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProjectCalendarPort } from '../../../application/projects/project-calendar.port';
import { CalendarSnapshot, ProjectCalendar } from '../../../domain/projects/calendar';
import { ProjectsClient, UpdateCalendarRequest } from '../generated/api';
import { mapCalendarSnapshot } from './projects.mapper';

/**
 * The contract has no calendar endpoint that only reads (there is `PUT .../calendar` for team
 * leads). The calendar and the working-day length are part of the project, which every member may
 * read; saving returns the project again.
 */
@Injectable()
export class ProjectCalendarAdapter extends ProjectCalendarPort {
  private readonly client = inject(ProjectsClient);

  override async getWorkdayMinutes(projectId: string): Promise<number> {
    const project = await firstValueFrom(this.client.getProject(projectId));
    return project.workDayMinutes;
  }

  override async get(projectId: string): Promise<CalendarSnapshot> {
    return mapCalendarSnapshot(await firstValueFrom(this.client.getProject(projectId)));
  }

  override async save(projectId: string, calendar: ProjectCalendar): Promise<CalendarSnapshot> {
    const body = UpdateCalendarRequest.fromJS({
      timeZone: calendar.timeZone,
      workDays: [...calendar.workDays],
      workHours: calendar.workHours.map((item) => ({ from: item.from, to: item.to })),
      holidays: [...calendar.holidays],
    });
    return mapCalendarSnapshot(await firstValueFrom(this.client.updateCalendar(projectId, body)));
  }
}
