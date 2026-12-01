import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { textOf } from './dom';
import { translocoReady, translocoTesting } from './transloco';

export interface Rendered<T> {
  readonly fixture: ComponentFixture<T>;
  readonly element: HTMLElement;
  readonly component: T;
  /** The text a user reads in the component. */
  text(): string;
  /** Lets change detection, effects and resolved promises finish. */
  stable(): Promise<void>;
  setInput(name: string, value: unknown): Promise<void>;
}

export interface RenderOptions {
  readonly inputs?: Record<string, unknown>;
  readonly providers?: (Provider | EnvironmentProviders | Type<unknown>)[];
}

/** A component with the real Ukrainian texts and an empty router. */
export async function render<T>(
  component: Type<T>,
  { inputs = {}, providers = [] }: RenderOptions = {},
): Promise<Rendered<T>> {
  TestBed.configureTestingModule({
    imports: [translocoTesting()],
    providers: [
      translocoReady(),
      provideRouter([]),
      // Dialogs and menus open and close at once: a test never waits for an animation.
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ...providers,
    ],
  });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  // Two rounds: an answer of a port may render something (a dialog) that asks for more.
  const stable = async () => {
    for (let round = 0; round < 2; round++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      TestBed.tick();
      await fixture.whenStable();
    }
  };
  await stable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    element,
    component: fixture.componentInstance,
    text: () => textOf(element),
    stable,
    setInput: async (name, value) => {
      fixture.componentRef.setInput(name, value);
      await stable();
    },
  };
}
