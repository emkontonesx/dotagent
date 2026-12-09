# Contributing to `dotagent`

Thanks for contributing to `dotagent`!

## Guiding Principles

- **Zero runtime dependencies:** Keep `dependencies` empty so `npx dotagent` runs instantly in local terminals and CI pipelines.
- **Deterministic output:** Compiling the same `.agents/rules/` must always produce byte-identical target files across macOS, Linux, and Windows.
- **Non-destructive adoption:** `dotagent init` imports existing instruction files safely without wiping user content.

## Local Development

```bash
git clone https://github.com/emkontonesx/dotagent.git
cd dotagent
npm install
npm test
npm run demo
```
