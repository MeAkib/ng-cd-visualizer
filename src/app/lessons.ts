import { ActionId, StrategyLabel } from './catalog';

export interface Lesson {
  title: string;
  strategy: StrategyLabel;
  action: ActionId;
  target: string;
  question: string;
  takeaway: string;
}

export const LESSONS: Lesson[] = [
  {
    title: 'Events in Eager',
    strategy: 'Eager',
    action: 'event',
    target: 'B1',
    question: 'Every component is Eager. A (click) handler runs inside B1. Which components will Angular check?',
    takeaway: 'An event marks its component and all its parents for refresh. When Angular refreshes a component, it also checks its Eager children, even when nothing in them changed. So the whole Eager tree is checked.',
  },
  {
    title: 'Events in OnPush',
    strategy: 'OnPush',
    action: 'event',
    target: 'B1',
    question: 'The same click in B1, but now every component is OnPush. Which ones will be checked?',
    takeaway: 'An event marks its component and all its parents as dirty. OnPush components are checked only when dirty, so the other branches are skipped.',
  },
  {
    title: 'Signals',
    strategy: 'OnPush',
    action: 'signal',
    target: 'A2',
    question: 'A2 shows a signal in its template, and the signal changes. Which components will be checked?',
    takeaway: 'A signal change refreshes only the components that read it. Angular passes through the parents without checking them.',
  },
  {
    title: 'Signals in Eager',
    strategy: 'Eager',
    action: 'signal',
    target: 'B',
    question: 'Now everything is Eager, and the signal is read by B, which has children. Which components will be checked?',
    takeaway: 'The parents are still not checked, even Eager ones. But refreshing B checks its subtree, and Eager children are always checked with their parent.',
  },
  {
    title: 'Plain fields',
    strategy: 'OnPush',
    action: 'field',
    target: 'A2',
    question: 'A2 changes a normal class field: this.field++. No signal, no event. Which components will be checked?',
    takeaway: 'None. Without zone.js, Angular is not told about the change, so no tick runs. A2 now shows an old value until something checks it.',
  },
  {
    title: 'markForCheck()',
    strategy: 'OnPush',
    action: 'markForCheck',
    target: 'A2',
    question: 'A2 calls this.cdr.markForCheck(). Which components will be checked?',
    takeaway: 'markForCheck() works like an event: it marks the component and all its parents for refresh and schedules a tick. In OnPush, only that path is checked.',
  },
  {
    title: '"Default" is Eager',
    strategy: 'Default',
    action: 'event',
    target: 'B1',
    question: 'ChangeDetectionStrategy.Default, with a click in B1. Which components will be checked?',
    takeaway: 'Default is a deprecated name for Eager, so it behaves the same. Careful: leaving changeDetection out gives you OnPush in v22, not "Default".',
  },
];
