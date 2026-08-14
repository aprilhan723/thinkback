# Security Policy

## Supported version

Security fixes target the latest release on the default branch.

## Report privately

Do not put private decision records, exports, company notes, or identifying screenshots in a public issue. Use the repository's [private security advisory form](https://github.com/aprilhan723/thinkback/security/advisories/new).

Include the affected version, reproduction steps using fictional data, impact, and a suggested mitigation if available. You should receive an acknowledgment within seven days.

## Security boundary

ThinkBack stores records in the current browser profile in plaintext browser storage. It does not claim application-level encryption or protection from another person who can access that profile. Exported JSON is also plaintext and remains outside the app's deletion controls.

See `docs/THREAT_MODEL.md` for in-scope threats and current mitigations.
