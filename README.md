# Giovan’s workflows

A standalone Next.js App Router project with seven workflow subpages, browser-only interactive examples, framework-switchable code recipes, and private local notes. No backend, API keys or external data services are required. All pop-culture datasets are fictional teaching examples; notes do not claim real work experience.

## Local development

Use Node 22 LTS or a supported newer release.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. Use `npm test` for behavioural simulation checks and `npm run build` for a static export to `out/`.

## GitHub Pages

The included `.github/workflows/deploy.yml` builds the app for:

https://giovanaaron.github.io/my-workflows/

1. Create or use the `giovanaaron/my-workflows` repository.
2. Push this project’s source to its `main` branch.
3. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source.
4. Run the workflow or push a commit to `main`.

The workflow sets `NEXT_PUBLIC_BASE_PATH=/my-workflows` at build time. Next.js prefixes internal links and framework assets. All seven subpages export real `index.html` files with trailing slashes, so direct navigation and refresh work on GitHub Pages. No SPA rewrite is needed. The source code has not been pushed to that GitHub repository by this project setup.

To build the same deployment locally:

```sh
NEXT_PUBLIC_BASE_PATH=/my-workflows npm run build
```

For a root-domain deployment, omit `NEXT_PUBLIC_BASE_PATH`. For another subdirectory, set it to that leading-slash path without a trailing slash. The Sites preview uses the same source with an empty base path.

## Editing the handbook

- `lib/workflows.mjs`: titles, runbooks, decisions, recipes, failure modes, checklists and documentation links.
- `components/Demos.jsx`: client-only interactive examples.
- `lib/simulations.mjs`: pure state transitions exercised by the tests.
- `app/globals.css`: responsive styling and print rules.
- `app/workflows/[slug]/page.jsx`: statically generated workflow subpages.

Recipes explicitly label standalone examples versus integration templates. Run them in the corresponding Python project with the appropriate dependencies before adopting them. Python snippets are teaching references, not a bundled Python backend.

## Notes and privacy

Notes and checklist selections are saved in localStorage per workflow. They stay in that browser and origin, do not sync, and can be exported as Markdown. A preview URL and GitHub Pages URL have separate storage. Browser storage can be cleared or unavailable; export important notes. Changing the checklist content may require clearing prior local checklist state.

## Current scope

This is a reference handbook and local simulation, not a job runner. It does not execute Python, run a broker, fetch real provider data or perform live benchmarks. All documentation links are in each workflow’s reference shelf.
