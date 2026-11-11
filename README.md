# ng-cd-visualizer

**See which components Angular checks, and why.**

An interactive lab for Angular v22 change detection. Pick a strategy (`Eager`, `OnPush`, `Default`), run an action inside a component, and watch what Angular really does: which components it checks, which it skips, and which ones show stale data.

Everything you see is **measured from real Angular**, not simulated.

**Live demo: [ng-cd-visualizer.vercel.app](https://ng-cd-visualizer.vercel.app)** · [Flow view](https://ng-cd-visualizer.vercel.app/flow)

![Tree view in OnPush mode after an event in B1. Only App, Root, B and B1 are checked. A2 shows a stale value.](docs/tree-view.png)

## Why

Angular v22 changed the defaults:

- New apps are **zoneless**. Nothing re-renders "by magic" after a `setTimeout` anymore.
- **`OnPush` is the default** when you don't set `changeDetection`.
- `ChangeDetectionStrategy.Default` is now a **deprecated alias of `Eager`**. So "Default" no longer means "the default".

These are easy to read about and easy to get wrong. This app lets you try each case and see the result.

## How to use it

Everything is on one screen: a toolbar on top, the component tree on the left, and a side panel with two tabs.

**Explore.** Pick a strategy and an action, then click any component. Each card stays marked until the next tick:

| State | Meaning |
| --- | --- |
| **✓ checked** | Angular checked its template. |
| **↓ passed through** | Angular went through it to reach a dirty child, but did not check its template. |
| **skipped** | Angular looked at it and did not check it. |
| **not reached** | Its parent was skipped, so Angular never went down that branch. |

⚡ marks where the action ran, and **⚠ stale** shows when a card displays an old value. The side panel explains each tick in one paragraph and keeps a history.

**Lessons.** Seven short lessons. Each one sets up a case and asks you to **guess** which components Angular will check: click them in the tree, then press **Run**. You get a score, every wrong guess is marked on the tree, and a one-line takeaway explains the rule.

![Lesson 3: a signal changes in A2. The guess "A" is marked "not checked", because Angular only passes through A.](docs/lessons.png)

**Tree or Flow view.** Tree shows each result at once. Flow (`/flow`) replays the pass step by step along the edges, in the order Angular checks templates.

![Flow view: a signal change in A2 in Eager mode. Angular passes through App, Root and A, checks only A2, and never reaches B1 and B2.](docs/flow-walk.gif)

## Getting started

```bash
git clone https://github.com/MeAkib/ng-cd-visualizer.git
cd ng-cd-visualizer
npm install
npm start          # http://localhost:4200
```

Requires Node `^22.22.3 || ^24.15.0 || >=26` (Angular CLI 22 requirement).

## What you will see

| Action | Eager / Default | OnPush |
| --- | --- | --- |
| Event in **B1** | All 7 checked | Only Root → B → B1 |
| Signal in **A2** | Only A2 | Only A2 |
| Plain field in **A2** | Nothing runs. A2 shows a stale value | Nothing runs. A2 shows a stale value |
| …then Event in **B2** | A2 is checked, stale value fixed | A2 still stale |
| markForCheck in **A2** | All 7 checked | Only Root → A → A2 |
| Signal in **B** | B, B1, B2 | Only B |

## Mental model (v22, zoneless)

Change detection is two questions.

**1. When does a tick start?**
Only when Angular is notified: a template event like `(click)`, a change to a signal that a template reads, `markForCheck()`, `setInput()`, the `async` pipe, and so on. There is no zone.js, so `setTimeout` plus a plain field change starts **nothing**.

**2. Which components are checked in that tick?**

- **Full pass** (events, `markForCheck`): Angular walks the tree from the root. `Eager` components are always checked. `OnPush` components are checked only if they are marked dirty.
- **Targeted pass** (only a signal changed): Angular refreshes only the components that read the signal. Their parents are passed through, not checked, even `Eager` ones. But refreshing a component is a normal check of its subtree, so its `Eager` children are checked too. This is why "Signal in B" checks B1 and B2 in Eager mode.

| Strategy | Enum value | Behaviour |
| --- | --- | --- |
| `ChangeDetectionStrategy.Eager` | `1` | Checked on every full pass. (The old "Default".) |
| `ChangeDetectionStrategy.OnPush` | `0` | Checked only when dirty. **This is what you get when you leave `changeDetection` out in v22.** |
| `ChangeDetectionStrategy.Default` | `1` | Deprecated alias of `Eager`. Not the same as leaving it out! |

## How the app measures checks

- Each component template has a probe binding: `{{ trackCheck() }}`. Angular evaluates bindings only when it checks that template, so a call means "this component was checked". `ngDoCheck` would be wrong here: it also runs for `OnPush` children that Angular then skips.
- Dev mode runs a second `checkNoChanges` pass in the same tick. The tracker groups all checks in one synchronous run, so each tick counts once.
- **The UI never touches the measured tree through Angular.** The toolbar and side panel use normal signals and `(click)` bindings. That is safe because they are **siblings** of the tree, not ancestors, and the tree's container (the "App" box) is `OnPush`. When they update, Angular skips the whole tree.
- The cards themselves are inside the tree, so they are painted with direct DOM writes, and card clicks (plus **Run** and **Replay**) use a plain `addEventListener` (`native-click.ts`). A `(click)` there would mark the tree dirty and hide what the action itself does. **This is a trick for this demo only. Don't use it in real apps.**
- The **Event** action dispatches a DOM event to a real template listener, `(cdevent)="onEvent()"`, inside the component. For change detection, that is exactly what a user click on a `(click)` binding does.
- **Checked** is measured. **Passed through**, **skipped** and **not reached** are worked out from the measured result using Angular's traversal rules (`walkStatuses()` in `tree-data.ts`).

## Project structure

```
src/app/
├── app.ts               Shell: header, first-visit intro (<dialog>), router outlet.
├── app.routes.ts        "/" and "/flow" both load the lab page; route data picks the view.
├── lab-page.ts          Layout: toolbar, stage, legend, side panel.
├── toolbar.ts           View, strategy and action pickers, with ⓘ hints (tip.ts).
├── side-panel.ts        Explore tab (result, history) and Lessons tab.
├── lab-state.ts         UI and lesson state as signals.
├── lessons.ts           The 7 lessons.
├── catalog.ts           Strategy and action names, code and help text.
├── stage.ts             Tree and Flow stages (OnPush, the measured tree's parent) and the flow replay.
├── rebuild.ts           *cdRebuild: re-creates the tree when the strategy or "Reset values" changes.
├── tree-node.ts         Node component in three versions that differ only in `changeDetection`.
├── flow-node.ts         The same nodes, absolutely positioned for the Flow view.
├── flow-layout.ts       Node positions and edge paths.
├── tree-data.ts         Tree shape and the checked / passed / skipped / not-reached rules.
├── cd-tracker.ts        Records checks per tick, paints the cards, publishes results.
└── native-click.ts      Click listener that Angular does not know about.
```

Built with Angular 22.2: standalone components, signals, zoneless change detection, the new control flow (`@if`, `@for`, `@switch`), `NgComponentOutlet`, and route data bound to inputs (`withComponentInputBinding`).
