# SaveIt.now

Use pnpm workspaces and Turbo. See `turbo.json` for build environment names. Check nested app instructions. Build Chrome and Firefox extensions separately.

- TanStack Start lives in `apps/web`. Use Better Auth, Stripe, S3 for media, Umami for analytics, Resend for transactional mail and Lumail Workflow V2 for marketing. Convex in `packages/backend` owns auth, data, bookmark processing and lifecycle jobs.
- After tasks run `pnpm ts` and `pnpm lint` in `apps/web`. Follow [.agents/rules/verification-browser.md](.agents/rules/verification-browser.md) for `dev-browser` checks, OTP from the Better Auth verification table and processing evidence in Convex.
- Only for requests starting with `#<name>`, look for the matching command in `.claude/commands` then `~/.claude/commands` and follow it.

## Deployment and logs

Use `dokploy-cli` and `dokploy-logs` for production issues.

Production (`saveit.now`) runs on the Dokploy host (`ssh dokploy`, Hetzner) as the
`saveit-dokploy-11gbp3` Swarm service, built from `apps/web/Dockerfile`. Auto-deploy is on:
every push to `main` rebuilds the image.

- **Convex deploys with the web app.** The build stage mounts a `CONVEX_DEPLOY_KEY` build
  secret (Dokploy → application → Build Secrets, passed as `--secret type=env,id=…`).
  `scripts/vercel-build.mjs` then runs `convex deploy` and injects the deployed URL as
  `VITE_CONVEX_URL`, so the bundle can never ship against a stale backend. Without the
  secret the build falls back to the `VITE_CONVEX_URL` build arg and skips the deploy.
- Manual backend deploy (when not going through a push): `npx convex deploy` from
  `packages/backend`.
- Container logs: `ssh dokploy 'docker service logs -f saveit-dokploy-11gbp3'`.
- Convex logs: `npx convex logs --prod`.
- For Convex preview/prod env debugging, load `CONVEX_DEPLOY_KEY` from the ignored root `.env`; never echo the key, paste it into docs, or commit it.

Vercel is legacy; `apps/web/vercel.json` and the `vercel-build` script name are kept because
the same script drives both paths.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`packages/backend/convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
