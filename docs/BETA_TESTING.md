# Public Beta Testing Guide

Status: round 1 outreach is open; no invitation, participant, completion, or result is counted until a real person receives an invitation or voluntarily reports feedback.

## Goal

Ask real people to try the bundled Mellow Cup fictional walkthrough and report useful observations without sharing real decisions or personal, account, or financial data.

- [Open the hosted beta](https://thinkback-eight.vercel.app)
- [Launch the 5-minute fictional walkthrough](https://thinkback-eight.vercel.app/#practice?case=mellow-cup-v1&walkthrough=1)
- [Use the structured public feedback form](https://github.com/aprilhan723/thinkback/issues/new?template=public_beta_feedback.yml)
- [Follow public beta progress](https://github.com/aprilhan723/thinkback/issues/3)

ThinkBack adds no analytics, telemetry, fingerprinting, session replay, account, or authored-record upload. The static host still receives ordinary request metadata needed to serve the site. Authored records stay in the tester's browser unless the tester explicitly downloads a local plaintext export.

## Who to invite

Invite at least five real people who are willing to test a web application with fictional content. Technical experience and investment experience are not required. Do not publish names or contact details in this repository.

An invitation counts only after the message has actually been delivered to a real person. A completion counts only after that person voluntarily says they completed the walkthrough. Do not infer completion from link clicks or page requests.

## English invitation copy

> I'm testing ThinkBack, a new open-source, local-first decision-reflection web app. Could you try its 5-minute fictional Mellow Cup walkthrough and share any usability, accessibility, offline, or bug observations? Please use fictional content only—do not enter or attach real decisions, exports, account data, personal/financial information, or secrets. ThinkBack adds no analytics or hidden tracking, so I will only know what you voluntarily report. Demo: https://thinkback-eight.vercel.app/#practice?case=mellow-cup-v1&walkthrough=1 Feedback: https://github.com/aprilhan723/thinkback/issues/new?template=public_beta_feedback.yml

## Korean invitation copy

> ThinkBack이라는 새 오픈소스·로컬 우선 의사결정 성찰 웹앱을 테스트하고 있어요. 5분짜리 가상 Mellow Cup 연습을 해보고 사용성, 접근성, 오프라인 또는 버그 의견을 알려주실 수 있을까요? 실제 결정, 내보내기 파일, 계정정보, 개인정보·금융정보, 비밀값은 입력하거나 첨부하지 말고 가상 내용만 사용해 주세요. ThinkBack에는 분석 도구나 숨은 추적이 없어 자발적으로 알려주신 내용만 확인합니다. 체험: https://thinkback-eight.vercel.app/#practice?case=mellow-cup-v1&walkthrough=1 피드백: https://github.com/aprilhan723/thinkback/issues/new?template=public_beta_feedback.yml

## Suggested test pass

1. Open the fictional walkthrough without entering real information.
2. Complete the six fictional prompts.
3. Use only the keyboard for part of the flow if practical.
4. Increase browser zoom or try a narrow/mobile viewport if practical.
5. After one successful online load, optionally reload the walkthrough offline.
6. Report only what the tester chooses to share through the public form or directly to the maintainer.

## Maintainer recording rules

- Record only a count of delivered invitations in Linear; keep contact details out of the public repository.
- Link voluntary public reports from the beta tracking issue.
- If feedback is provided privately, publish only a maintainer-written, redacted, reproducible observation with the reporter's permission.
- Mark every observation `reproduced`, `needs information`, `accepted`, or `not reproducible` before implementation.
- Create a scoped issue for an accepted change, then land it through a tested pull request.
- Do not add analytics or tracking to measure invitations, visits, completion, or retention.

## Round 1 completion gate

Round 1 is complete only when all of the following are true:

- five genuine invitations have been delivered;
- invitation count and date are recorded without inventing identities;
- every received observation has a reproducibility status;
- accepted fixes, if any, have scoped issues and tests; and
- no completion, reaction, testimonial, or adoption claim is inferred or fabricated.
