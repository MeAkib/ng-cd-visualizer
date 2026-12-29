/** Names, code and plain-English help for strategies and actions. */

export type StrategyLabel = 'Eager' | 'OnPush' | 'Default';
export type ActionId = 'event' | 'signal' | 'field' | 'markForCheck';
export type ViewId = 'tree' | 'flow';

export const STRATEGIES: { id: StrategyLabel; code: string; help: string }[] = [
  {
    id: 'Eager',
    code: 'ChangeDetectionStrategy.Eager',
    help: 'Checked every time its parent is checked, even when nothing in it changed. The old "Default". (With zone.js that meant after almost any event or timer; zoneless, only when Angular is notified.)',
  },
  {
    id: 'OnPush',
    code: 'ChangeDetectionStrategy.OnPush',
    help: 'Checked only when marked dirty: an event in it or a child, an input change, markForCheck(), or a signal it reads. This is what you get in v22 when you leave changeDetection out.',
  },
  {
    id: 'Default',
    code: 'ChangeDetectionStrategy.Default',
    help: 'Deprecated. Just another name for Eager. Not the same as leaving changeDetection out.',
  },
];

export const ACTIONS: Record<ActionId, { label: string; code: string; help: string }> = {
  event: {
    label: 'Event',
    code: '(click)="onClick()"   // any template event',
    help: 'A template event listener, like (click), fires inside the component.',
  },
  signal: {
    label: 'Signal',
    code: 'this.count.update(v => v + 1)',
    help: 'A signal that the component template reads gets a new value.',
  },
  field: {
    label: 'Plain field',
    code: 'this.field++   // Angular is not told',
    help: 'A normal class property changes. No signal, no event. Angular does not know.',
  },
  markForCheck: {
    label: 'markForCheck',
    code: 'this.cdr.markForCheck()',
    help: 'You tell Angular: this component and its parents need a check.',
  },
};

export const ACTION_IDS = Object.keys(ACTIONS) as ActionId[];
