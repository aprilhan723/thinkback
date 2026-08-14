# Accessibility Requirements

Status: blocking next-version requirements
Target: WCAG 2.2 Level AA across public pages and the complete local-first application

Accessibility is part of product correctness. Starter and Deep modes must expose the same records and actions accessibly; Deep Mode may reveal more fields but may not reduce accessibility.

## Supported use

The core workflow must be operable and understandable with:

- keyboard only;
- screen readers on current major desktop and mobile platforms;
- browser zoom to 200% and content reflow at 320 CSS pixels / 400% equivalent;
- high-contrast and forced-colors modes;
- reduced motion;
- touch, switch, and voice-control input; and
- portrait and landscape mobile layouts.

Minimum manual support matrix before public release:

- Chrome + NVDA on Windows.
- Safari + VoiceOver on macOS.
- Safari + VoiceOver on iOS.
- Chrome + TalkBack on Android.
- Keyboard-only in Chromium and Safari.

Automated checks supplement but do not replace this matrix.

## Structure and navigation

- Use one descriptive page title and one visible `h1` per route.
- Public and application navigation use semantic landmarks and expose the current destination programmatically.
- Every route has a skip link to main content.
- URL navigation, browser Back/Forward, reload, and deep links restore the correct route and meaningful focus.
- On client-side route change, move focus to the new route heading or a documented equivalent; announce the new page title without stealing focus during ordinary updates.
- Breadcrumbs, if present, use `nav` with an accessible label and `aria-current="page"` on the final item.
- Starter/Deep mode switching preserves context and focus and states what additional detail will appear.
- Hidden mode/view content is removed from the accessibility tree and tab order.

## Keyboard and focus

- All controls are operable with standard keyboard commands without timing or pointer gestures.
- Tab order follows reading/task order. Do not use positive `tabindex`.
- Focus indicators meet WCAG 2.2 focus appearance requirements and remain visible against all semantic accent backgrounds.
- Sticky headers and bottom navigation must not obscure focused controls; use scroll padding and mobile safe-area insets.
- Dialogs trap focus, provide an accessible name/description, close with Escape when safe, and restore focus to the invoking control.
- Destructive confirmations cannot be dismissed accidentally by focus loss and do not default focus to the destructive choice.
- Composite widgets use established patterns: radio groups for exclusive choices, `aria-pressed` for toggle buttons, listbox/tab patterns only when their full keyboard behavior is implemented.
- Drag/drop, sliders, charts, and visual maps always provide keyboard alternatives and text equivalents.

## Forms, validation, and drafts

- Every input has a persistent visible label; placeholder text is supplementary only.
- Required, optional, unknown, and unresolved states are communicated in text and programmatically.
- “I do not know” is an accessible selectable state, not represented by leaving an ambiguous blank.
- Grouped questions use `fieldset`/`legend` or an equivalent named group.
- Instructions and errors are associated with fields using `aria-describedby`/`aria-errormessage` as appropriate.
- Validation identifies the problem, preserves entered text, and explains recovery. Move focus to an error summary only on submission; link each summary item to its field.
- Character limits, when real, are announced before the limit and do not delete excess text silently.
- Autosave/save state (“Saving,” “Saved locally,” “Not saved”) is available to screen readers without excessive repeated announcements.
- Reset/start-over actions require confirmation when they would discard meaningful drafts.

## Dynamic updates

- Toasts and status messages use a polite live region; urgent destructive failures may use assertive announcements sparingly.
- Repeated typing, slider changes, progress updates, and Risk Radar recomputation must not flood live regions.
- Newly generated local/optional coach questions receive focus or an announcement only after explicit user action.
- Loading and offline states have visible text and programmatic status.
- A failed save, import, migration, or optional request announces that existing data remains unchanged when true.
- Due-review counts and profile/calibration updates expose the changed value and context, not only visual animation.

## Decision Color

- Color names are always displayed as text.
- Results provide text descriptions and the mandatory qualifier: “This is a current decision pattern, not a permanent personality.”
- Blended palettes have a text/table/list representation that communicates every shown weight/tendency without relying on geometry or color.
- Coral, Indigo, Amber, and Sage accents must meet contrast requirements for their use. Decorative swatches are hidden from assistive technology; meaningful swatches have labels.
- Decision Color cannot be announced as a score, diagnosis, rank, or permanent type.

## Risk Radar

- Every area exposes its text label, one of Not checked/Foggy/Clear/Exposed, explanation, and next investigation.
- Status is never color-only. Use text plus icon/pattern/position with an accessible name.
- Radar/spider charts, if used, are supplementary. Provide a logically ordered text/table alternative with equivalent area statuses and explanations.
- “Clear” includes the non-safety qualification; “Exposed” does not use error semantics unless an actual application error exists.
- Risk zones are a named list; selection/expansion uses programmatic state.
- Recalculation identifies input record IDs internally but announces only useful human context.

## Immutable records and Blind Review

- Locked Snapshots have a visible/programmatic “Locked” state, lock timestamp, and explanation that edits require an Amendment.
- Locked fields are readable and selectable. Do not disable text in a way that removes it from screen readers; use read-only semantics.
- Amendment chains expose chronological order, author/source, and what changed without requiring visual comparison.
- Blind Review keeps outcome information absent from the accessibility tree—not merely visually hidden—until explicit reveal.
- The reveal control explains what will appear. After reveal, focus moves to the outcome heading or a polite announcement identifies it.
- Outcome review never encodes skill/luck or good/poor judgment through icons, colors, or inaccessible labels.

## Charts, calibration, and data tables

- Every visualization has a concise accessible name and nearby summary.
- Provide a table/list alternative for exact values and relationships.
- Calibration shows sample size, bucket ranges, resolved counts, observed frequency, and the non-prediction qualification in text.
- Tooltips must work with keyboard, touch, and screen readers; content cannot be hover-only.
- Do not use animation as the only indicator of change. Respect reduced motion and provide a pause/disable option for nonessential motion.

## Color, contrast, type, and motion

- Normal text meets 4.5:1 contrast; large text meets 3:1; UI components, focus indicators, and meaningful graphics meet 3:1 against adjacent colors.
- Text remains usable with user spacing overrides and at 200% zoom without clipping or horizontal scrolling except essential data tables.
- Minimum body size and line length must support comfortable reading; do not encode hierarchy only through typeface/style.
- Red and green are not buy/sell signals. No semantic state uses color alone.
- Honor `prefers-reduced-motion`; provide no flashing content and avoid parallax, pulsing calls to action, confetti, or trade celebration.

## Touch and mobile layout

- Pointer targets meet WCAG 2.2 minimum target size/spacing; primary mobile navigation and destructive controls should target at least 44×44 CSS pixels where feasible.
- Apply `env(safe-area-inset-*)` to fixed/sticky mobile controls.
- On-screen keyboard must not cover the focused input, validation message, or save controls.
- No required horizontal gesture. Swipe actions have visible button alternatives.
- Content supports portrait/landscape, text enlargement, and narrow screens without loss of order or function.

## Privacy and destructive actions

- Consent dialogs identify capability, destination, and fields in accessible text; Allow and Keep local are separate, unambiguous controls.
- Payload preview is keyboard/screen-reader navigable and does not rely on syntax color.
- Export/import file pickers have clear labels, accepted format, progress, and error recovery.
- Delete-one, delete-all, replace-import, and legacy-cleanup confirmations state scope and irreversibility and offer a non-destructive default.
- Success is announced only after verification. Partial deletion is an error with remaining scope described.

## Localization readiness

- Accessible names, descriptions, errors, status text, and hidden explanatory copy use the central message system.
- Layout supports longer translations even though production language is initially English.
- Do not assemble sentences from fragments in components.
- Domain codes are stable; localized labels are not stored as canonical values.

## Current implementation status and remaining conflicts

- Review choices expose selection with `aria-pressed`, Decision tabs use the tab pattern, and route changes focus the visible `h1` (`script.js`; `index.html`). Company Mission uses a continuous labeled form, text coverage states, pressed-state text for “I do not know yet,” focusable step headings, and named step navigation (`index.html`; `script.js`).
- The responsive application navigation preserves DOM order, applies `aria-current="page"`, and accounts for mobile safe areas (`script.js`; `styles.css`).
- Native dialogs, visible focus, reduced motion, non-color status text, and recovery-first destructive confirmation are implemented in the static shell (`index.html`; `styles.css`; `script.js`).
- Company Mission and Decision forms provide persistent error summaries and field-level `aria-errormessage` associations. Company Mission autosaves visible draft fields, associates prompts/state text with their controls, and preserves step focus on navigation (`index.html`; `script.js`; `src/company-mission.ts`).
- Onboarding uses a described modal dialog, three explicitly announced steps, a fieldset/legend radio group, whole-card labels without nested controls, visible selected-state text, associated validation, step-heading focus, native keyboard controls, a retryable failure state, and a single-column narrow-screen layout (`index.html`; `styles.css`; `script.js`).
- Decision Color uses one named radio group per screen, neutral answer IDs, visible selected-state text, associated validation, text plus programmatic progress, polite local-save status, question-heading focus, backward navigation, reload resume, full text distributions, and non-color result qualifiers (`index.html`; `styles.css`; `script.js`; `src/decision-color.ts`).
- The Decision Color result presents every co-leading tendency, an exact four-item text distribution beside patterned bars, date/version/sample context, and an accessible missing-result error. Its native share preview is a named dialog with one visible text alternative for the decorative image, explicit privacy scope, a safe Cancel default, focus restoration, and a local-download fallback (`index.html`; `styles.css`; `script.js`; `src/decision-color-share.ts`).
- Practice Mode uses native expandable source cards, persistent textarea labels and helper/error associations, text-based question and Risk Radar state, a named top-zone explanation with observed reasons and one reflection question, an expandable list of remaining zones, focusable step headings, a polite local-save status, reveal-after-submit interpretation, case-scoped confirmation, and one-column narrow-screen reflow (`index.html`; `styles.css`; `script.js`; `src/practice.ts`; `src/practice-content.ts`).
- Company Mission Risk Radar presents its persistent heading and process-only qualification, the top zone before the six-area list, visible text status plus explanation and next investigation for every incomplete area, one top question, and remaining zones in a native `details` disclosure. Internal 0-through-3 values are not rendered, zone recomputation follows an explicit button action, focus moves to the result heading, and narrow layouts collapse the area list to one column (`index.html`; `styles.css`; `script.js`; `src/risk-radar.ts`).
- Decision Snapshot uses native radio groups, persistently labeled fields, text Risk Radar statuses, a summary-first pre-lock view, explicit unresolved-question acknowledgement, and a native lock dialog whose checkbox enables preservation. Focus moves to changed views, cancellation restores its trigger, autosave does not announce on every keystroke, and the form/review layouts reflow to one column (`index.html`; `styles.css`; `script.js`).
- The repository has pure UI-behavior and static shell tests plus focused Playwright coverage for keyboard completion, accessible names/states, Back/Forward, reload resume, Settings restart, narrow-screen reflow, and post-load offline entry (`tests/ui-behavior.test.mjs`; `tests/ui-shell.test.mjs`; `tests/onboarding.e2e.mjs`; `package.json`). It still has no browser accessibility scanner or automated screen-reader suite; manual evidence remains required below.

## Accessibility acceptance evidence

Every release supplies:

- automated accessibility results for all routes and major states;
- keyboard walkthrough results for both modes;
- manual screen-reader results for the support matrix;
- contrast evidence for all semantic accent/status combinations;
- zoom/reflow and mobile safe-area evidence;
- reduced-motion verification;
- known exceptions with owner, impact, workaround, and approved remediation date.

No critical/serious automated issue, keyboard blocker, inaccessible data-loss recovery, or screen-reader blocker may ship.
