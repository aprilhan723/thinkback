# UX Copy and Terminology Specification

Status: canonical English production-copy contract
Related: `docs/PRODUCT_SPEC.md`, `docs/DOMAIN_MODEL.md`, `docs/PRIVACY_BOUNDARY.md`

## Message architecture

All user-facing production strings must come from a central, localization-ready English message/content system. Feature components must reference message keys and must not hardcode sentences, labels, validation messages, disclaimers, lesson copy, or product name.

Current static implementation and forward contract:

- `src/config/product.js` owns `productConfig.name`, initially `"ThinkBack"`.
- `src/content/en.js` owns interface messages keyed by semantic purpose.
- Longer versioned Practice/Learn content may live in English content modules referenced by stable content IDs.
- Components interpolate `{productName}` from configuration; message catalogs do not duplicate the working name unnecessarily.
- Stable domain codes are not translated. Labels are resolved from message keys.
- `index.html` references catalog keys and `script.js` resolves those keys. Future framework components must preserve this one-catalog/one-config boundary rather than introduce parallel copy stores.

## Voice principles

- Calm, plain, specific, and nonjudgmental.
- Curious rather than corrective; reflective rather than predictive.
- Beginner-friendly without childish reward language.
- Credible for advanced users without jargon in Starter Mode.
- Honest about uncertainty, limitations, storage, network use, and unfinished features.
- Never urgent, celebratory about trading, shaming, or designed to increase transaction frequency.

Use “you recorded,” “you have not checked,” “consider investigating,” and “what would change your mind?” Avoid “you should buy,” “safe,” “winner,” “ready,” “best,” and “beat the market.”

## Required landing-page copy

| Element | Canonical copy |
|---|---|
| Eyebrow | **A private decision-learning tool** |
| Heading | **Know how you decide before you decide what to buy.** |
| Body | **Spot your decision habits, map what you have not checked, and preserve your reasoning before the outcome changes the story.** |
| Primary CTA | **Discover my Decision Color** |
| Secondary CTA | **Try a practice case** |
| Trust line | **Private by default. Stored in this browser. No account required.** |

## Required disclaimer

Use this complete disclaimer on public product explanation/privacy surfaces and wherever a compact disclaimer links:

> {productName} is an educational decision-reflection tool. It does not provide investment advice, recommendations, price targets, or market predictions. Risk Radar evaluates your decision process, not the safety or expected return of an investment.

Compact persistent disclaimer:

> Educational decision reflection—not investment advice.

The compact version must link to or reveal the complete disclaimer.

## Canonical navigation labels

Public:

- Home
- Privacy
- How It Works

Application:

- Today
- Practice
- Companies
- Decisions
- Learn
- Profile
- Settings

Do not use “Trade,” “Signals,” “Opportunities,” “Portfolio Performance,” or “Recommendations” as navigation labels.

## Onboarding copy

Onboarding begins with “Start with how you decide.” and explicitly states that no financial jargon is required and that answers stay in the browser. Experience choices use the stable codes `new`, `exploring`, `active_unstructured`, and `advanced` with the titles and descriptions in `src/content/en.js`.

Selection is descriptive, changeable, and never a ranking. New, exploring, and active-unstructured users begin in Starter Mode. Advanced selection makes Deep Mode available while leaving Starter Mode current unless the user explicitly chooses “Open Deep Mode.” Every path continues to offer “Discover my Decision Color,” and Skip leaves the application usable. All onboarding, validation, selected-state, save-state, mode, and restart strings remain in the central English catalog.

## Canonical terminology

| Canonical domain object | Starter label | Deep label | Do not call it |
|---|---|---|---|
| `DecisionProfile` | Decision pattern | Decision Profile | investor type, skill score, investor DNA |
| `DecisionColorAssessment` | Decision Color | Decision Color | personality test, investor personality, ranking |
| `PracticeCase` | Practice case | Practice case | paper trade, stock pick challenge |
| `PracticeAttempt` | Practice response | Practice attempt | trade, bet, score attempt |
| `CompanyStudy` | Company Mission | Company Model | approved company, safe company |
| `Claim` | What I think is true | Atomic Claim | fact unless verified |
| `EvidenceItem` | What supports or challenges this | Evidence | proof unless conclusive |
| `RiskRadarAssessment` | Risk Radar | Risk Radar | risk score, safety score, buy score |
| `DecisionRecord` | Decision | Decision | recommendation |
| `DecisionSnapshot` | Decision Snapshot | Thesis Lock | readiness check, approval |
| `DecisionAmendment` | What changed | Amendment | edited snapshot |
| `DecisionReview` | Review Mirror | Blind Review | performance grade |
| `CalibrationSummary` | Confidence pattern | Calibration | skill rating, accuracy guarantee |
| `LearningPath` | What to learn next | Learning Path | path to buy, readiness path |

## Decision Color copy

### Names and descriptions

- **Coral Explorer:** “You currently lean toward discovery, movement, curiosity, and stories that make an idea feel meaningful.”
- **Indigo Investigator:** “You currently lean toward evidence, source checking, context, and careful research.”
- **Amber Builder:** “You currently lean toward structure, conditions, logic, and planning when to review.”
- **Sage Guardian:** “You currently lean toward downside awareness, patience, time horizon, and keeping options open.”

For blended results, lead with the blend rather than declaring a dominant permanent type:

> Your current palette blends {colorA} and {colorB} tendencies.

Every result must display, without requiring expansion:

> This is a current decision pattern, not a permanent personality.

Allowed supporting copy:

> Decision Color reflects tendencies visible in your current responses. No color is better, safer, or more profitable.

Prohibited Decision Color language:

- “You are a {color} investor.”
- “Your true investor personality.”
- “Best/worst color.”
- “Advanced/beginner color.”
- “This color should buy/avoid...”
- Diagnosis, suitability, risk-tolerance, or expected-performance claims.

### Current result and share-card copy

The implemented result leads with **“Your current Decision Palette”**, names the leading tendencies, shows exact normalized values for all four colors, and displays the assessment date, assessment version, and 12-scenario limitation. Two-way ties lead with both colors; three- and four-way ties present every co-leading color rather than assigning an arbitrary pair. Tied results explain that different situations can bring out different tendencies and are not described as unclear or less valid. The exact color taglines, strengths, blind spots, personal questions, result limitations, and recovery messages live in `src/content/en.js`.

The result actions are **“Try a practice case,” “Use this on a real company,”** and **“Retake the assessment.”** The optional share preview states the complete allowlist: configurable product name, Decision Colors and distribution, short result tagline, current-pattern note, and an explicitly configured public landing reference when available. Its SVG card uses the shorter qualifier **“A current decision pattern, not a permanent personality.”** It must never include a company, ticker, decision, evidence, review history, note, local identifier, or URL inferred from the current browser location.

## Risk Radar copy

### Required explanation

> Risk Radar checks how complete and pressure-tested your decision process is. It does not rate a company's safety, predict returns, or recommend buying, selling, or holding.

### Areas

| Area | Plain-language explanation |
|---|---|
| Understanding | “Can you explain how the business works in your own words?” |
| Evidence | “Can you distinguish sources and observations from assumptions?” |
| Expectations | “Have you stated what appears to be expected and what must happen?” |
| Countercase | “Have you developed the strongest case against your current view?” |
| Personal Fit | “Have you stated your horizon, constraints, and reasons for considering this?” |
| Decision State | “Is your current state explicit: Undecided, Wait, Pass, or Act?” |

### Status labels and explanations

Always present the label plus an explanation/icon/pattern. Never use color alone.

| Status | Canonical explanation |
|---|---|
| Not checked | “You have not examined this area yet.” |
| Foggy | “Some reasoning is present, but important parts remain unclear.” |
| Clear | “Your current reasoning is explicit enough to inspect. This does not mean the investment is safe.” |
| Exposed | “A pressure point is visible and worth examining. This is not a prediction of loss.” |

### Risk-zone explanations

| Zone | Canonical framing |
|---|---|
| Evidence Fog | “Important claims are present without clearly linked sources or observations.” |
| FOMO Heat | “Urgency or fear of missing out appears to be influencing the timing of this decision.” |
| Borrowed Conviction | “Confidence appears to rely heavily on another person's conclusion.” |
| Horizon Clash | “The stated time horizon and the reason for acting do not clearly match.” |
| Recovery Chase | “The desire to recover a previous loss appears in the current reasoning.” |
| Unknown Business Model | “The record does not yet explain who pays, for what, and how that can become profit.” |
| Missing Countercase | “The strongest case against the current view has not been stated.” |
| Overconfidence Gap | “Confidence is high while important claims remain unresolved or unsupported.” |
| Information Pile-Up | “More information has been collected, but it has not been organized into testable claims.” |
| Thesis Drift | “A later amendment records that core reasoning changed after the snapshot was locked.” |

Every zone must end with a learning/investigation prompt, not an action recommendation. Example:

> Next investigation: identify the claim that matters most and link one supporting and one challenging source.

## Decision-state copy

States are user-recorded, not assigned by the product:

- **Undecided:** “I have not chosen a state.”
- **Wait:** “I am choosing to wait and learn or observe.”
- **Pass:** “I am choosing not to act on this decision.”
- **Act:** “I am recording that I chose to act.”

Required state note:

> {productName} records your choice; it does not recommend a choice.

Never use “Approved,” “Ready to buy,” “Go,” “Strong buy,” “Low risk,” or completion-based action prompts.

## Snapshot and amendment copy

Before lock:

> Lock this Decision Snapshot only when it reflects what you believe now. You can add amendments later, but the original snapshot will remain unchanged.

Lock control:

> Lock Decision Snapshot

After lock:

> Locked on {date}. The original reasoning cannot be edited. Record new evidence or changed thinking as an amendment.

Amendment control:

> Add what changed

Never label amendment creation “Edit snapshot,” “Correct history,” or “Update original.”

## Review and calibration copy

Blind Review introduction:

> Review what you knew and how you reasoned before looking at the outcome.

Outcome reveal warning:

> One result cannot prove that the original reasoning was skilled, unskilled, lucky, or unlucky.

Allowed review language:

- “Supported by the evidence reviewed”
- “Challenged by new evidence”
- “Still unresolved”
- “The process area I would change next time”
- “The outcome differed from the recorded expectation”

Prohibited review labels:

- “Good judgment · good result”
- “Good judgment · bad result”
- “Poor judgment · lucky result”
- “Poor judgment · bad result”
- “You were right/wrong” when the underlying claim has not been resolved
- Any single-result skill/luck verdict

Calibration copy must include sample size and avoid guarantees:

> Across {count} resolved claims, this is how your stated confidence compared with observed resolution. It does not predict investment returns.

If the minimum sample is not met:

> More resolved claims are needed before a confidence pattern can be shown responsibly.

## Privacy copy

Default trust line:

> Private by default. Stored in this browser. No account required.

Local-storage explanation:

> Your core records stay on this device. Clearing browser data or losing this device can remove them. Download a restorable backup if the records matter to you.

Optional-network consent introduction:

> This optional feature would send the fields listed below to {destination}. Nothing is sent until you choose Allow for this use.

Consent controls:

- **Allow this use**
- **Keep it local**

Do not use blanket “Improve my experience” consent or imply that optional transmission is required for the core workflow. See `docs/PRIVACY_BOUNDARY.md`.

## Validation and error style

- State what happened, what remains safe, and the next recoverable action.
- Never silently reset a record or imply a failed save succeeded.

Examples:

- “This record was not saved. Your draft is still on this page. Download a copy or try again after freeing browser storage.”
- “This backup could not be imported because its format is not recognized. No existing records were changed.”
- “Migration could not be completed. Your original local records remain unchanged.”
- “This feature needs a network connection. Your local records were not sent.”

## Unavailable and placeholder features

Do not show a working-looking control for an unimplemented feature. If discovery research requires visibility, use disabled control semantics plus explicit text:

> Not available in this version.

Never use “Coming soon” as a substitute for a delivery decision, and never claim AI, reminders, import, installability, or offline caching before those behaviors are verified.

## Prohibited product language

Do not publish language that includes or implies:

- Buy, sell, hold, strong/weak buy, entry point, target price, upside, expected return, position size, or portfolio allocation recommendations.
- “Safe investment,” “low-risk stock,” “winning company,” “guaranteed,” or “AI-powered objectivity.”
- “Complete this to become ready to invest/buy.”
- Countdown urgency, scarcity, fear of missing out, loss recovery pressure, or shame for waiting/passing.
- Trading performance rankings, streak preservation, or celebration of an action/trade.
- Permanent personality, diagnosis, suitability, or risk-tolerance claims based on Decision Color.
- Skill/luck conclusions from one outcome.

Contextual educational discussion of these concepts is allowed only when it clearly does not recommend a security or user action.
