# Cloudflare Deployment Record

Last verified: 2026-07-22

## Current status

- Worker: `curvg`
- Temporary URL: <https://curvg.471787092.workers.dev>
- D1: `curvg-db` (APAC), schema migration applied
- D1 migrations: `d1_migrations` is in sync through `0006` (2026-11-03). Before that, `0005` had been applied by hand
  without a record; it was recorded first so `migrations apply` ran only `0006`. Apply new migrations with
  `npx wrangler d1 migrations apply curvg-db --remote` before deploying code that writes the new columns
  (`docs/GPT_TRAFFIC_CHECKLIST.md`, release log).
- Latest release: Worker version `e824a550-bd2e-4c17-9f2d-48eda555df34` (commit `2340242`, solver share images, search-length descriptions, /zh locale race fix), 2026-12-11 05:01:49 UTC. Roll back with `CI= npx wrangler rollback 8575fc9b-d0fa-4a44-b1c3-247341d93c27 --name curvg -y` (release log in `docs/GPT_TRAFFIC_CHECKLIST.md`). D1 migrations are applied through `0008`.
- Build with `pnpm cf:build` after `set -a; . ./.env.production; set +a`. Plain `pnpm build` makes a Node bundle with no `.output/server/wrangler.json`, so `wrangler versions upload` fails.
- To test a new version at 0%, first `wrangler versions deploy <old>@100% <new>@0%`. The `Cloudflare-Workers-Version-Overrides` header only reaches versions in the current deployment.
- R2: `curvg-assets`
- Production build: `pnpm cf:build` passes
- Live checks: homepage returns HTTP 200, expected title renders, and `/api/config/public` reads successfully

## Domain blocker

`curvg.com` is not currently available as a Cloudflare Zone and has no delegated nameserver records. The Worker therefore cannot attach the custom domain yet. Add the domain to this Cloudflare account and update its registrar nameservers before replacing the temporary Workers URL.

## Sandbox assessment

Cloudflare Sandbox is suitable for a CurvG MVP because it supports custom Linux container images, Python command execution, filesystem operations, and R2-backed persistence. The intended split is:

- Workers: HTTP API, authentication, orchestration
- D1: users, jobs, metadata, billing state
- Sandbox/Containers: isolated Manim, FFmpeg, and LaTeX rendering
- R2: source files, rendered video, thumbnails, and exports

The platform capability is verified from Cloudflare documentation, but a real Manim render has not yet been benchmarked. Before production use, run representative scenes and measure cold start, render time, memory, concurrency, and cost.

## Official references

- [Sandbox SDK overview](https://developers.cloudflare.com/sandbox/)
- [Custom Sandbox Dockerfiles](https://developers.cloudflare.com/sandbox/configuration/dockerfile/)
- [Sandbox lifecycle](https://developers.cloudflare.com/sandbox/concepts/sandboxes/)
- [Container limits](https://developers.cloudflare.com/containers/platform-details/limits/)
- [Container pricing](https://developers.cloudflare.com/containers/pricing/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
