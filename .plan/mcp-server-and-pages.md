# MCP server, /mcp page and mcp.txt

- Status: done
- Created: 2026-11-29
- Locked by user: yes, 2026-11-29

## Goal

Let an AI agent (Claude, Cursor, OpenCode and others) use the whole API through the Model Context Protocol, next to the existing Swagger doc and `alk_` API keys. Add a `/mcp` page in the body that explains how to connect, and a plain-text `/mcp.txt` an agent can read.

## Requirements

Confirmed by the user (2026-11-29):

- Build a real MCP server in brain. Not docs only.
- `/mcp` is a page inside the dashboard (sign-in required, sidebar entry).
- `mcp.txt` is plain text written for agents: MCP URL, auth header, setup snippets, how to list tools.

Also confirmed (2026-11-29):

- Every query and mutation becomes a tool, with the permissions the key already has. Queries carry `readOnlyHint`, mutations `destructiveHint`. No read-only mode or per-key opt-in.
- `/mcp.txt` is public (no secrets, only the URL and instructions).
- The `/mcp` sidebar entry goes in the group that holds Profile.

Open questions (must be empty before locking):

- None.

## Scope and non-goals

- In scope:
  - Brain `POST /api/mcp`: MCP Streamable HTTP, stateless (one server per request, JSON responses), using `@modelcontextprotocol/sdk` (supports zod 4).
  - Auth with `Authorization: Bearer alk_...` (or an authentik token), through the same `createContext` path, so `ctx.user` is identical to a tRPC call. No key: `401` with a `WWW-Authenticate` header.
  - Tools come from the live `appRouter`, one per procedure (name = dot path, for example `people.list`). Input schema is the JSON Schema already built from each Zod `.input()`. A call runs `appRouter.createCaller(ctx)`, so every existing middleware, role check and error applies. The tool description is the resolver comment already read by `resolverComments.ts`.
  - `packages/trpc-openapi` gets one small export that lists procedures with their input JSON Schema (reusing `mergedInput` and `jsonSchemaOf`), so the OpenAPI document and the MCP tools cannot drift.
  - Body `/mcp` page: MCP URL (from `VITE_API_URL`), copy-ready config for Claude Code, Cursor and OpenCode, link to Profile to create a key, link to `/api/docs`.
  - Body `/mcp.txt`: static file in `apps/body/public`, with the API address filled in at build from `VITE_API_URL` by a small Vite plugin, and an nginx location so it is served as `text/plain` and never falls back to `index.html`.
  - Tests, `MEMORY.md` and `.github/copilot-instructions.md` (one line in the brain section).
- Out of scope: OAuth for MCP clients, MCP resources and prompts, streaming and sessions, subscriptions, per-tool permissions or a read-only key, rate limiting beyond what the API already has, a stdio server.

## Approach

- [x] Add `@modelcontextprotocol/sdk` to brain `dependencies` (runtime import, so not a dev dependency).
- [x] Test first: `trpc-openapi` procedure list (query vs mutation, merged input, subscriptions skipped).
- [x] Export the procedure list from `packages/trpc-openapi`.
- [x] Test first: brain `mcp` middleware (no key is 401, `tools/list` returns tools with the resolver comment, `tools/call` runs the caller and returns JSON, a thrown `TRPCError` becomes an MCP error result, bad JSON-RPC is rejected).
- [x] `apps/brain/src/middlewares/mcp.ts` (static class `McpServer.config(app)`), registered in `middlewares/index.ts`. Cap the body size like `workflowApi.ts`. Express 5: no bare `*` routes.
- [x] Add `/mcp` to the sidebar (`nav-groups.ts`), the page title table (`page-title.ts`), and the routes in `App.tsx`, with its tests.
- [x] `apps/body/src/pages/Mcp.tsx` and its snippets as pure helpers with unit tests. Full-width page root `grid w-full gap-4 px-4 lg:px-6`, no `max-w-*`, no `mx-auto`.
- [x] `apps/body/public/mcp.txt`, the Vite plugin for the API address, the nginx location, and a unit test for the plugin.
- [x] Run it for real: start brain, create a key, call `initialize`, `tools/list` and a read tool with `curl` and with a real MCP client, then open `/mcp` and `/mcp.txt` in the built body.
- [x] `MEMORY.md` and `.github/copilot-instructions.md`.

## Edge cases and risks

- Security: `POST /api/mcp` is a second front door to every mutation. It must go through the same auth and `createCaller`, never call services directly. An agent holding a key can already do all of this through tRPC; the new risk is only discoverability and prompt-driven misuse, which is why the open question about read-only defaults matters.
- A missing, invalid, expired or revoked key is `401`, never a half-working `tools/list`. `tools/list` itself needs a key, so tools are not advertised to the public.
- Destructive tools: mutations carry `destructiveHint`, and the page and `mcp.txt` say plainly that the agent acts as the key's owner, including starting workflows and sending when "Act for real" is on.
- Input validation: tool arguments are validated by the procedure's own Zod input (through `createCaller`), not by the JSON Schema, so a bad argument returns the procedure's normal error text.
- Large results: a tool answer is capped (proposal: 100 KB of JSON) with a note to narrow the call; some list procedures return big pages.
- Procedures with no `.input()` get an empty object schema; a union or unrepresentable Zod type falls back to `any` as in the OpenAPI generator.
- Name collisions: tool names are unique dot paths, and MCP names allow `.`.
- Stateless server: no session id, so a restart or a second brain replica loses nothing; no sticky routing needed.
- `NODE_ENV` and `env.ts`: the build-time OpenAPI generator already needs env fallbacks; the MCP code builds tools lazily on first request, so the build is unaffected.
- Body build: `VITE_API_URL` is empty in some builds; the plugin and the page fall back to `http://localhost:3001`, as `createApiUrl` does. A build without it must not ship a wrong public address silently; the test covers the fallback.
- Docker and CI: no Dockerfile change (brain installs production dependencies, so the SDK goes in `dependencies`; the body picks up `public/mcp.txt` through its existing build). Nginx change needs a body image rebuild.
- Rollback: remove the route registration and the sidebar entry; no migration, no data.

## Verification

- `pnpm lint && pnpm ts:check && pnpm test:unit:run && pnpm build`.
- Real path: `curl` against `POST /api/mcp` (`initialize`, `tools/list`, `tools/call` for a read procedure, a call with no key, a call with a revoked key), then an actual MCP client configured from the `/mcp` page snippet.
- Body: `/mcp` renders behind sign-in with the right address and no sidebar regression; `/mcp.txt` returns `text/plain` from the built image (nginx), not the app HTML.
- State what could not be run (for example a browser behind sign-in).

## Outcome

Shipped: `POST /api/mcp` (260 tools), the `/mcp` page in the Settings group, and `/mcp.txt`. Verified with curl and the SDK's client against a running brain (initialize, tools/list, a read call, a bad argument, an unknown tool, a bad key, a revoke through MCP), the built `mcp.txt` through the real nginx config (`text/plain`, `/mcp` still the app), and the full gate (`pnpm lint`, `ts:check`, `test:unit:run`, `build`). The page was rendered with Vite SSR, not seen in a browser behind sign-in.

Deviations from the plan:

- Tools come from the generated `dist/openapi.json` (the Swagger document), not a new `trpc-openapi` export: the document already holds each operation's summary and input schema, and the compiled image has no `src/` for the resolver comments. `packages/trpc-openapi` is unchanged.
- `/mcp.txt` is built from `components/mcp/connect.ts` by a Vite plugin, not a file in `public/`, so the page and the text cannot differ. It tells the agent to call `tools/list` instead of listing 260 tools that would drift.
- No unit test for the Vite plugin (thin glue, checked by the build and nginx run) and none for the page render (body tests have no `@` alias and no DOM); the text it prints is unit tested.
- `createContext` now takes only `{ req, res }`, and the body reader moved to `middlewares/readBody.ts`, shared with the workflow API.

Follow-ups: `tools/list` is about 160 KB, heavy for an agent's context (a tool filter or groups would help); a read-only key; OAuth for MCP clients; CORS headers for browser MCP clients.
