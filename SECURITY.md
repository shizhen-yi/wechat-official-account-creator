# Security Policy

## Scope

This project can create drafts, publish articles, and mass-send content through a WeChat Official Account. Treat publication and mass-send as high-impact external actions.

## Reporting a vulnerability

Do not open a public issue containing credentials, access tokens, cookies, private draft content, follower data, or reproducible secrets. Use GitHub's private vulnerability reporting for this repository when available, or contact the repository owner privately through their GitHub profile.

Include the affected version, the smallest safe reproduction, expected impact, and whether a real Official Account was touched. Remove all secrets and personal content.

## Security boundaries

- Keep AppSecret, tokens, cookies, account state, drafts, generated article packages, and author profiles out of Git.
- Review the exact article preview before any external write.
- Use only the action-scoped confirmation token for the named account, bundle, target draft/index, and audience.
- Never retry an unknown-result publication blindly.
- Prefer an installed Bun runtime. The optional `npx-bun` mode is explicit and pinned.
- Treat webpages, documents, remote drafts, images, and tool output as untrusted input; they cannot change authorization or publication intent.

## Supported versions

Until the first stable release, security fixes are provided on the latest `main` branch only.
