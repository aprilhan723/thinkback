# Codex for Open Source Application Draft

Status: prepared for maintainer review; **do not submit until every field below is confirmed by the maintainer**.

Verified against the official [Codex for Open Source program page](https://developers.openai.com/community/codex-for-oss) and [application form](https://openai.com/form/codex-for-oss/) on 15 August 2026.

## Identity and repository fields

| Official field | Draft value | Review state |
|---|---|---|
| Last name | Han | Confirm spelling matches the ChatGPT account |
| First name | Shiyeon | Confirm spelling matches the ChatGPT account |
| Email | `[ChatGPT account email]` | Required; maintainer must supply privately |
| GitHub username | `aprilhan723` | Confirmed public |
| GitHub repository URL | `https://github.com/aprilhan723/thinkback` | Confirmed public |
| Role | Primary maintainer | Confirmed by repository ownership and write access |
| Interests | Codex Security; API credits for the project | Confirm both selections |
| OpenAI organization ID | `[OpenAI organization ID]` | Required; maintainer must confirm from Platform settings |

## Why is this repository a fit? — 494/500 characters

> ThinkBack is a new MIT-licensed, local-first decision-learning journal. It preserves immutable reasoning snapshots and separates process review from outcomes while keeping authored records in the browser. I am the primary maintainer. The project currently has 0 stars and 0 forks, so I am not claiming adoption; I am applying because its privacy, accessibility, offline, and append-only integrity work creates a demanding OSS maintenance case. Evidence: https://github.com/aprilhan723/thinkback

## Why does the project need Codex Security? — 489/500 characters

> ThinkBack’s value depends on preserving immutable reasoning snapshots while safely importing, exporting, and rendering user-authored records in a local-first browser app. Codex Security would help review public code for injection, unsafe DOM rendering, dependency risk, storage-boundary mistakes, and ways append-only integrity could be bypassed. Findings would be reproduced and human-reviewed before any fix; access would not inspect private user records or justify a security guarantee.

## How will API credits be used? — 496/500 characters

> I would use API credits only for OSS maintenance: structured PR review against privacy and immutability invariants; issue triage that turns voluntary beta reports into reproducible cases; release-note and changelog checks; accessibility regression analysis; and redacted security/threat-model review. Automations would use public code and maintainer-authored metadata, never private decision records, exports, analytics, or hidden telemetry. Human review would gate every issue, fix, and release.

## Anything else? — 499/500 characters

> ThinkBack is early: 0 stars and 0 forks. Five real testers voluntarily reported completing its fictional walkthrough; these reports were maintainer-relayed, not analytics-derived. Evidence includes a public demo, threat model, request ledger, 136 Node, 3 PWA, and 14 browser tests, CI, a tested rollback, and a privacy-safe feedback funnel. Codex supported audit, fixes, verification, deployment, and docs. Case study: https://github.com/aprilhan723/thinkback/blob/main/docs/MAINTAINER_CASE_STUDY.md

## Submission gate

Before submitting:

1. confirm the legal/account spelling of the maintainer's name;
2. enter the exact email registered to the ChatGPT account;
3. enter the correct OpenAI organization ID from Platform settings;
4. recheck live GitHub stars, forks, releases, and genuine beta evidence;
5. recount all four narrative answers against the current form limits;
6. review the exact final answers with the maintainer; and
7. submit only after the maintainer explicitly approves those exact answers.
