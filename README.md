# 5L Labs website

Docusaurus 3 static website, with English and Japanese builds. Production hosting
is Render; development does not require Render, Amp, Warp, credentials, or a model API.

## Local development and Warp Software Factories

Install Node from `.node-version` using your preferred version manager, then the
npm version declared in `package.json` (`packageManager`). Node 24 is the supported
runtime. `package-lock.json` is the only JavaScript lockfile.

```sh
npm ci
npm start -- --no-open
```

The same commands run in a local terminal, CI, an Orb, or a Warp Software Factory.
`./preview.sh` binds the development server to all interfaces on `${PORT:-3000}`;
use `npm start` for a loopback-only local server. Neither command deploys anything.

```sh
npm test
npm run build                  # both configured locales, en and ja
npm run serve -- --no-open      # inspect production output
npx playwright install chromium
npm run test:e2e                # starts/stops its own production server
```

Tests can use an existing server with `PLAYWRIGHT_BASE_URL`, and an existing Chrome
binary with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. On a fresh Linux host, Playwright
may require `npx playwright install --with-deps chromium`.

`start`, `build`, `build:i18n`, and the explicit GitHub Pages `deploy` command all
prepare post metadata and optional embedding assets. Do not bypass preparation with
`docusaurus build`. Generated files under `src/generated` and `static/embeddings`
are disposable; preparation rebuilds them. Public indexes exclude drafts and
unlisted posts even in development; Docusaurus can still preview their own routes.

## Amp Orbs (optional adapter)

`.agents/setup` installs the pinned Node/npm toolchain, locked JS/Python packages,
and the test browser. It is safe to rerun. It does not authenticate, deploy, or start
a server. No resume script is needed because there is no per-session authentication
or database to repair. Setup changes apply to new Orbs once merged to the base branch.

```sh
amp orb services ensure
```

`.amp/services.yaml` supervises `./preview.sh` and exposes its portal. Use the URL
printed by Amp; generated portal URLs are not committed. The service survives
pause/resume. The website and test commands contain no Amp API calls.

### What does and does not travel with an Orb

| Task | Support and limits |
| --- | --- |
| Install, edit, build, test, preview | Fully supported; package/browser downloads need network access on first setup. |
| Local/Warp development | Same npm and Python commands; ignore the optional Amp adapter files. |
| Embedding generation | Optional Python tooling; needs a running model API and a served production build. An Orb cannot reach your laptop's `localhost`. |
| Production deployment | Remains on Render; credentials/dashboard access and approval are separate from development. |
| Exact production behavior | Verify Render headers and environment overrides on Render; local previews do not reproduce hosting configuration. |
| Offline appearance | Google fonts, analytics, and runtime Iconify icons are external integrations; a local build is not a fully offline website. |

## Optional embeddings and Python checks

The website builds without the embeddings submodule. To include its published assets:

```sh
git submodule update --init embeddings
npm run build
```

Preparation replaces `static/embeddings`, so source deletions cannot leave stale
published copies. A missing checkout is allowed; copy failures fail the build.
The obsolete `embeddings-source` Git entry referred to an old local source checkout
and is no longer part of recursive checkout.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.lock
.venv/bin/python scripts/verify_security_fixes.py
```

Alternatively, `uv venv .venv` and `uv pip sync --python .venv/bin/python
scripts/requirements.lock` install the same environment. Refresh the Python lock
deliberately with `uv pip compile --universal scripts/requirements.txt -o scripts/requirements.lock`.

To generate embeddings, build and serve the site on port 3000, configure
`scripts/config.toml`, then run `.venv/bin/python scripts/generate_embeddings.py`
**from the repository root**. The sitemap comes from the production build, not the
development server. `replacement_base_url` must match the `url` in
`docusaurus.config.js` (currently `https://www.5l-labs.com`); the generator fails
fast with a nonzero exit when the two disagree. `OPENAI_API_BASE`, `OPENAI_API_KEY`,
and `EMBEDDING_MODEL` override
API settings; keep secrets outside tracked files. A compatible local Ollama endpoint
works without the optional Python Ollama client. Cache reuse requires matching
content and model name; changing weights behind the same name requires deleting the
affected `embeddings/<path>.embedding.json` files (or the whole `embeddings/`
output) before regenerating. The script writes into `embeddings`, not its static copy.

## Validation and deployment are separate

GitHub Actions runs tests, the complete multilingual build, and Chromium smoke tests.
It has read-only repository permissions and no deployment secrets. The old workflow
that deployed production under the name “Test” has been removed.

Dependency overrides are temporary compatibility bridges: Docusaurus's Tinypool
worker dependency is updated to patched 2.x, and SockJS's UUID dependency to 11.x
(retaining its CommonJS `v4()` API). Recheck these when upgrading their parents.
The build exercises static rendering; browser checks exercise the resulting site.
The existing Lodash and serialization overrides retain patched dependency versions.

Render's Blueprint still targets `main`, with PR previews enabled. Its build command
is `npm ci && npm run build`; Node comes from `.node-version`. Check dashboard and
environment-group `NODE_VERSION` overrides before deploying this branch. This repo
change does not alter those external settings. Render auto-deployment remains a
hosting decision, not a side effect of local preview commands.

`npm run deploy` is an explicit, separate GitHub Pages publishing command; do not use
it for local previews. No deployment is needed to work in an Orb.

## Writing

Posts live in `blog-self-hosted-iot`, `blog-applied-home-ml-iot`,
`blog-applied-ai-engineering`, and `blog-frontier-research`. `blog-misc` is retained
source material but has no registered blog route. Start with `YYYY-MM-DD-title.md`
or `.mdx`, author metadata, a description, and a truncate marker. See `STYLE.md`
for the draft voice guide. It is editorial guidance, not a requirement to rewrite
existing posts.
