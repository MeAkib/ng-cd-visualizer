import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';

/**
 * Renders its template, and throws it away and renders it again every time the key changes.
 *
 *   <ng-container *cdRebuild="key()"> ... </ng-container>
 *
 * Used to rebuild the measured tree from scratch when the strategy or "Reset values" changes.
 * (An `@for` over `[key]` does the same, but Angular warns about it in dev mode: NG0956.)
 */
@Directive({ selector: '[cdRebuild]' })
export class Rebuild {
  readonly cdRebuild = input.required<unknown>();

  private readonly template = inject(TemplateRef);
  private readonly container = inject(ViewContainerRef);

  constructor() {
    effect(() => {
      this.cdRebuild(); // track the key
      this.container.clear();
      this.container.createEmbeddedView(this.template);
    });
  }
}
