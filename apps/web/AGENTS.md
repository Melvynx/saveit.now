# SaveIt.now web

- Use TanStack Start routes in `src/routes/` with `src/lib/safe-route.ts`. Keep mutations in handlers or server utilities in `src/lib/`. Use `env.ts` for typed environment access and `up-fetch.ts` with `useMutation` or `useQuery` for HTTP.
- For Convex `authQuery` use `useAuthedQuery` from `@/hooks/use-authed-query` so requests wait for the JWT. Reserve raw Convex `useQuery` for public data.
- Use shadcn/ui, `cn` and theme colors from `globals.css`. Run `pnpm ts` in `apps/web` after web code changes. Use only `pnpm test:ci` or `pnpm test:e2e:ci` for tests.

## Umami Analytics Guidelines

- Define event names in `src/lib/analytics.ts`.
- Track aggregate product actions without user IDs, bookmark IDs, URLs, email addresses, or other personal data.
- Track successful outcomes where possible instead of button-click attempts.
- Keep automatic page views in the root Umami script; do not add manual page-view effects.
