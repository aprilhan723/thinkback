# ThinkBack Canonical Product Specification

Status: canonical requirements for the next product version

Working name: **ThinkBack**, configurable and replaceable before public launch
Current implementation reference: `docs/REPO_AUDIT.md`

## Product definition

ThinkBack is a private decision-learning application for self-directed investors.

It does not tell users what to buy. It helps users:

- understand how they currently make decisions;
- recognize blind spots in a specific decision process;
- practice company reasoning without real money;
- learn what to investigate next;
- record a decision before the outcome;
- preserve the original reasoning;
- review the reasoning before judging the result; and
- observe patterns across multiple decisions.

Canonical product statement:

> Know how you decide before you decide what to buy.

Canonical supporting statement:

> ThinkBack helps you spot decision habits, map blind spots, and review your reasoning without stock picks, price targets, or pressure to trade.

## Target users

### Primary

- People beginning to research individual public companies.
- People who browse investment ideas but do not know what to check.
- Self-directed investors who do not consistently record their reasoning.

### Secondary

- Experienced individual investors who want structured thesis records, append-only amendments, blind reviews, and calibration over multiple decisions.

The product is not a broker, adviser, portfolio manager, trading simulator, signal provider, or social investing network.

## Product modes

Starter Mode and Deep Mode are progressive presentations over the shared model in `docs/DOMAIN_MODEL.md`. Switching modes must not copy, fork, hide permanently, or invalidate records.

### Starter Mode

Uses plain language, short tasks, examples, and progressive disclosure.

- Decision Color
- Practice Mode
- Company Mission
- Risk Radar
- Decision Snapshot
- Learning Path
- Review Mirror

### Deep Mode

Adds structured investment-decision vocabulary and fields without replacing Starter data.

- Company Model
- Atomic Claims
- Evidence
- Confidence probability
- Resolution criteria
- Countercase
- Thesis Lock
- Append-only amendments
- Blind Review
- Calibration

Mode is a presentation preference, not a competence level, subscription tier, or permanent user category.

## Canonical navigation and routes

### Public

| Navigation label | Canonical route | Purpose |
|---|---|---|
| Home | `/` | Explain the product and begin Decision Color or Practice |
| Privacy | `/privacy` | Explain local storage, optional requests, consent, export, and deletion |
| How It Works | `/how-it-works` | Explain decision learning, Starter/Deep modes, and non-advice limits |

### Application

| Navigation label | Canonical route | Core responsibility |
|---|---|---|
| Today | `/app/today` | Due reviews, one learning prompt, and next useful action without streak pressure |
| Practice | `/app/practice` | Risk-free Practice Cases and attempts |
| Companies | `/app/companies` | Company Studies, claims, evidence, and Risk Radar |
| Decisions | `/app/decisions` | Decision Records, snapshots, amendments, and reviews |
| Learn | `/app/learn` | Learning Path and concept explanations |
| Profile | `/app/profile` | Decision Profile, blended palette, patterns, and calibration |
| Settings | `/app/settings` | Mode, privacy, export/import, deletion, accessibility, and optional-network consent |

Public pages must not require an account. The local-first application must not require an account. Routes must remain navigable by URL, Back/Forward, keyboard, and assistive technology.

### Current-route conflict

The static UI now exposes public `#home`, `#privacy`, and `#how-it-works` views plus `#today`, `#practice`, `#companies`, `#decisions`, `#learn`, `#profile`, and `#settings` application views (`index.html`; `src/ui-routing.js`). Legacy `#passport`, `#decision`, and `#review` hashes redirect to the compatible application view (`src/ui-routing.js`; `script.js`). These hash URLs preserve the current routing system; canonical path URLs in the tables above remain a future routing contract.

## Canonical loops

### Beginner loop

```text
Decision Color
→ Practice Case
→ First Company Mission
→ Risk Radar
→ Decision Snapshot
→ Review Date
→ Review Mirror
→ Updated Decision Profile
```

Each step must explain why it exists, allow “I do not know,” and offer a non-trading next action. Users may Wait or Pass at any point.

### Advanced loop

```text
Company Model
→ Claim Stack
→ Countercase
→ Thesis Lock
→ Amendment
→ Blind Review
→ Calibration
```

Blind Review shows the locked reasoning before revealing outcome information. Calibration is based on multiple resolved claims/decisions, never one result.

## Decision Color

Decision Color reflects current tendencies, not investment ability, suitability, risk tolerance, a diagnosis, a score, or a permanent personality.

| Color | Stable code | Tendencies represented |
|---|---|---|
| Coral Explorer | `coral_explorer` | Discovery, movement, curiosity, narrative sensitivity |
| Indigo Investigator | `indigo_investigator` | Evidence, source checking, context, research |
| Amber Builder | `amber_builder` | Structure, conditions, logic, review planning |
| Sage Guardian | `sage_guardian` | Downside awareness, patience, time horizon, optionality |

Results may be blended and must show the evidence or responses that contributed to the blend. When three or four colors share the highest weight, every co-leading color must be presented without assigning an arbitrary primary identity. Every result surface must include:

> This is a current decision pattern, not a permanent personality.

No color is best, safest, most advanced, or most profitable. The product must not use color to limit features or decide what a user should buy.

## Risk Radar

Risk Radar evaluates the completeness and pressure points of the user's **decision process**.

It does not evaluate company safety, future price direction, expected return, security suitability, or a buy/sell/hold recommendation.

### Areas

- Understanding
- Evidence
- Expectations
- Countercase
- Personal Fit
- Decision State

### Statuses

- Not checked
- Foggy
- Clear
- Exposed

Statuses require text and semantic state; color alone is prohibited. “Clear” means that the user's reasoning is explicit enough to inspect, not that an investment is safe or attractive. “Exposed” means a pressure point is visible, not that a loss is predicted.

### Risk zones

- Evidence Fog
- FOMO Heat
- Borrowed Conviction
- Horizon Clash
- Recovery Chase
- Unknown Business Model
- Missing Countercase
- Overconfidence Gap
- Information Pile-Up
- Thesis Drift

Every triggered zone must identify the observed process signal, state uncertainty, and suggest what to investigate or clarify next. It must not prescribe a trade.

## Product invariants

1. No stock picks.
2. No buy, sell, or hold recommendations.
3. No price targets or expected-return forecasts.
4. No position-sizing recommendations.
5. No broker integration or live market feed in the initial product.
6. No social trading, performance leaderboard, trading streak, or celebratory trade effect.
7. No external AI in the default product.
8. No user record leaves the browser without explicit, granular consent.
9. No account is required for the local-first core.
10. Locked Decision Snapshots are immutable; changes are append-only amendments.
11. Original records remain available after every amendment.
12. Outcomes are not proof that the original reasoning was good.
13. A single result is never labeled skill or luck.
14. Wait and Pass are first-class decisions.
15. “I do not know” and unresolved claims are valid states.
16. Copy never implies readiness to buy or safety from checklist completion.
17. Production copy is English, centrally managed, and localization-ready.
18. The full core workflow works offline.

## Functional requirements by area

### Today

- Show due reviews before new learning prompts.
- Offer one useful action without streaks, urgency, or shame.
- Never imply that opening the app or recording a trade is progress toward profit.

### Practice

- Use fictional, historical-withheld, or clearly educational cases without real-money action.
- Record responses, confidence, unresolved questions, and revisions.
- Explain reasoning quality only after the attempt; do not grade security selection.

### Companies

- Build a Company Study through mission/model, customer/economics, claims, evidence, expectations, countercase, and open questions.
- Preserve sources and distinguish a user's statement from source material.
- Let users leave fields unresolved.

### Decisions

- Record the user's state (`undecided`, `wait`, `pass`, or user-recorded `act`) without recommending a state.
- Lock an immutable snapshot before outcome information is reviewed.
- Add all later reasoning through append-only amendments.
- Require or invite a review date without pretending the app can remind unless reminders are implemented.

### Learn

- Recommend concepts and investigations based on missing process areas, not predicted opportunity.
- Explain why each Learning Path item was suggested.

### Profile

- Show blended Decision Color and multi-decision patterns with sample-size context.
- Do not expose diagnosis, ranking, readiness, profitability, or comparative leaderboard language.

### Settings

- Support Starter/Deep presentation choice, export/import, deletion, accessibility preferences, and optional-network consent.
- Explain storage scope, backup limitations, offline behavior, and the effect of clearing browser data.

## Design direction

The interface must feel calm, editorial, reflective, warm, modern, approachable for beginners, and credible for advanced users.

Use Coral, Indigo, Amber, and Sage as semantic accent families. Do not use red/green as buy/sell signals and do not communicate any state through color alone.

The design must not resemble a trading terminal, casino, flashing market dashboard, brokerage order screen, or children's reward app. Avoid price tickers, urgency timers, confetti, profit/loss celebration, pulsing trade controls, and gamified scarcity.

## Success measures

Product success is learning behavior, not trading volume or performance:

- Users preserve reasoning before outcomes.
- Users identify more unresolved claims and countercases.
- Users use Wait and Pass without penalty.
- Users return for scheduled blind review.
- Users can describe patterns across multiple decisions with appropriate uncertainty.
- Users successfully export, restore, and delete their local records.
- The offline core completes without network access.

Do not optimize for trades placed, assets connected, daily streaks, time pressure, or portfolio returns.

## Current implementation conflicts

The following must remain visible as migration requirements, not be described as completed:

- The old one-time “Daily Wrong” Boolean remains preserved only as legacy metadata. The active Practice route uses three versioned fictional cases and does not convert the old Boolean into a fabricated attempt or calibration result.
- Historical Company Passports remain in v1 until the user downloads a local backup and confirms migration. The active Company Mission uses versioned Company/CompanyModel/Evidence records, supports reload resume and archive/restore, and does not auto-link equal company names.
- The current challenge is local keyword matching, not AI.
- Legacy records can still contain “good/poor judgment” and “lucky result” outcome strings. The current UI preserves and labels those values as legacy metadata rather than interpreting them; new review choices do not make skill/luck claims.
- Review dates are now surfaced in the Today due-review queue, but this build still has no reminders or background scheduling.
- Settings now downloads a checksummed restorable version-2 export and accepts it through a local-only validation/preview flow. Merge rejects conflicting records; Replace requires a current safety export and explicit confirmation; both commit transactionally and verify the restored graph. The broader support archive remains a separate diagnostic export and is not presented as restorable.
- The static UI now uses version-2 IndexedDB repositories for autosaved Decision drafts, browser-hashed immutable Decision Snapshots, at-lock `RiskAssessment` records, append-only Amendments, and two-phase Blind Reviews. Wait and Pass are available intentions; the lock dialog explains immutability; a failed atomic lock retains the draft; single-record export stays local. Earlier v1 Decision notes remain retained until the existing explicit backup-before-migration flow runs. Company Mission, deterministic Risk Radar, fictional Practice, onboarding, and Decision Color continue using their versioned repositories and local-only behavior. Deep Mode and the broader profile/calibration model remain future work and are not presented as completed.
- Static UI copy now resolves from `src/content/en.js`, and product metadata resolves from `src/config/product.js`. Long-form content remains bundled English-only.
- The current app has a versioned manifest and static-asset-only service worker. After one successful load, the public shell and guided Practice deep route cold-start offline; user records remain outside Cache Storage. Production hosting still requires separate header, HTTPS, and rollback verification.

See `docs/MIGRATION_PLAN.md` for preservation rules and `docs/UX_COPY.md` for replacement language.
