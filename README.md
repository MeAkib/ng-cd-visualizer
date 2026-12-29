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

Verified against the Angular source (`packages/core`, v22.3.0-next.4) and the official docs. Three steps:

**1. Something marks views.**

| What happens | What gets marked | Source |
| --- | --- | --- |
| Template event (`(click)`), `markForCheck()`, `ComponentRef.setInput()`, `AsyncPipe` | The component **and every parent up to the root**, "for refresh" (`RefreshView` + `Dirty`) | `markViewDirty()` in `render3/instructions/mark_view_dirty.ts` |
| A signal that a template reads changes | **Only that component**. Its parents only get a "has a child to refresh" flag | `consumerMarkedDirty` → `markAncestorsForTraversal()` |
| A plain field changes (`this.field++`, even in a `setTimeout`) | **Nothing.** No zone.js, so Angular is not told and no tick runs | `zoneless_scheduling_impl.ts` only reacts to these notifications |

**2. Angular walks the tree from the root.** In a zoneless app every tick starts in *Targeted* mode (`synchronizeOnce()` in `application_ref.ts`). A marked view is **refreshed** (its template is checked). A view that only has a marked child below it is **passed through**: Angular goes through it without checking its template.

**3. Refreshing a view checks its children.** When Angular refreshes a view, it visits each child component in *Global* mode (`refreshView()` in `change_detection.ts`):

- an **`Eager`** child is always checked;
- an **`OnPush`** child is checked only if it is dirty (or has a dirty signal);
- otherwise the child is **skipped**, and Angular does not go into its subtree at all (**not reached**), unless something inside it is marked.

That is the whole algorithm. It explains every result in this app:

- **Event in B1, Eager:** B1, B, Root and App are marked for refresh. Refreshing them checks every Eager child, so all 7 are checked.
- **Event in B1, OnPush:** the same path is refreshed, but OnPush siblings (A, B2) are not dirty, so they are skipped.
- **Signal in A2:** only A2 is refreshed. App, Root and A are passed through, **even when they are Eager**.
- **Signal in B, Eager:** only B is refreshed, but refreshing B checks its Eager children, so B1 and B2 are checked too.

| Strategy | Enum value | Behaviour |
| --- | --- | --- |
| `ChangeDetectionStrategy.Eager` | `1` | Checked whenever its parent is refreshed. (The old "Default".) |
| `ChangeDetectionStrategy.OnPush` | `0` | Checked only when dirty. **This is what you get when you leave `changeDetection` out in v22** (`onPush: changeDetection !== Eager` in `render3/definition.ts`). |
| `ChangeDetectionStrategy.Default` | `1` | Deprecated alias of `Eager`. Not the same as leaving it out! |

> **Note on the docs:** [advanced-configuration](https://angular.dev/guide/components/advanced-configuration) describes `Eager` as checking "whenever any activity may have occurred application-wide", including timers. That is how it worked with zone.js. In a zoneless app, a timer alone does not start a tick (try **Plain field**).

## How the app measures checks

- Each component template has a probe binding: `{{ trackCheck() }}`. Angular evaluates bindings only when it checks that template, so a call means "this component was checked". `ngDoCheck` would be wrong here: it also runs for `OnPush` children that Angular then skips.
- Dev mode runs a second `checkNoChanges` pass after each tick. In its default (non-exhaustive) mode it skips `Dirty` OnPush views, and every component above the tree here is OnPush, so it never reaches the tree. We verified that each checked template runs exactly once per tick. The tracker still groups all checks of one synchronous run as one tick, as a safety net.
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
