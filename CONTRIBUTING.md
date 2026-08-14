# Contributing to ThinkBack

Thank you for helping build a calmer, privacy-first decision-learning tool.

## Before opening a change

1. Read `AGENTS.md`, `docs/PRODUCT_SPEC.md`, and `docs/PRIVACY_BOUNDARY.md`.
2. Search existing issues before proposing parallel behavior.
3. For a product change, explain which user decision-process problem it solves without adding advice, pressure to trade, or outcome grading.
4. For any network change, update `docs/REQUEST_LEDGER.md` before implementation.

## Development

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm run build
pnpm run check
```

Install the pinned browser once with `pnpm run install:e2e` if needed.

## Pull requests

- Keep changes narrow and include tests proportional to risk.
- Preserve immutable snapshots and append-only amendment history.
- Keep all production English in `src/content/en.js` and product metadata in `src/config/product.js`.
- Do not include real decision records, exports, company notes, API keys, screenshots with personal data, or generated `outputs/` archives.
- Describe keyboard, screen-reader-state, reflow, reduced-motion, and offline impact for UI changes.
- Report every check run and any check that could not run.

By contributing, you agree that your contribution is licensed under the MIT License.
