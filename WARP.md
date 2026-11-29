# Warp development guide

Use [README.md](README.md) for setup, build, tests, embedding generation, and hosting.
It is the shared development contract for local terminals, Warp Software Factories,
Amp Orbs, and CI. No Warp- or Amp-specific runtime is needed to build the website.

- Follow [AGENTS.md](AGENTS.md) for engineering and interactive review requirements.
- Use Node from `.node-version`, npm from `package.json`, and `npm ci`.
- `npm start` prepares metadata and starts Docusaurus 3.
- `npm run build` prepares assets and builds both English and Japanese.
- `npm test`, the Python security checks, and `npm run test:e2e` are the validation path.
- `preview.sh` is a local development server, not a remote deployment hook.
- `.agents/setup` and `.amp/services.yaml` are optional Orb lifecycle adapters.
- Blog routes come from `docusaurus.config.js`; area labels come from `src/config/areas.json`.
- Use [STYLE.md](STYLE.md) as draft editorial guidance, keeping human and guest/agent
  authorship distinct. Never invent first-person experience.
- Publishing, production configuration changes, and model API calls with real data
  require their own authorization; ordinary website development requires no secrets.
