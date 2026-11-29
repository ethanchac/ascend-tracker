# Ascend Lobby Lookup — Implementation Plan (Vercel Edition)

## Goal
A web app with a chat-style UI deployed on Vercel. You paste a screenshot of the Ascend Companion lobby table. It replies with a message containing one card per player:
- the Riot ID, with a copy button;
- the rank info read from the screenshot;
- stats from HenrikDev (KD, KDA, HS%, ADR, ACS, W/L over the last 10 games, top agents);
- links to vtl.lol and tracker.gg.

Protected by a PASSCODE for personal use.

## Stack
- **Platform:** Vercel serverless
- **Frontend:** Vite + vanilla TypeScript (static site)
- **Backend:** Vercel serverless functions in `/api` directory
  - `/api/parse.ts` - Screenshot parsing with Gemini
  - `/api/player.ts` - Single player lookup with HenrikDev
- **Cache:** Client-side sessionStorage (10-minute TTL)
- **Queue:** Client-side with 2-second spacing between requests
- **Auth:** PASSCODE env var, checked on first load
- **Config:** Environment variables on Vercel (no `.env` in repo)

## Flow
1. On first visit, prompt for PASSCODE. Store in sessionStorage.
2. The user pastes an image (Ctrl+V) or drags and drops it. It appears as a user message with a thumbnail.
3. `POST /api/parse` sends the image (base64) + passcode header to Gemini, returns structured player list.
4. The client immediately renders all 10 cards: names, screenshot data and links. Stats show loading state.
5. Client-side queue calls `POST /api/player` for each player with 2s spacing:
   - Checks sessionStorage cache first (10-minute TTL)
   - On 429, reads Retry-After header and waits before retry
   - Cards fill in progressively as responses arrive
   - Each card updates independently (errors don't break others)

## 1. Screenshot parsing (`/api/parse`)
Gemini `generateContent` call:
- the image as `inlineData`;
- `responseMimeType: "application/json"`;
- a `responseSchema` matching the shape below.

```ts
type ParsedPlayer = {
  name: string;          // exact game name, spaces/unicode preserved
  tag: string;           // text after '#'
  team: "ally" | "enemy";
  isSelf: boolean;       // row marked "YOU"
  currentRank: string | null;   // e.g. "Radiant", "Immortal" (may be truncated "Immor…")
  rr: number | null;
  peakRank: string | null;
  winPct: number | null;        // null when shown as "–"
  record: string | null;        // e.g. "165-153"
  ambiguousChars: string;       // e.g. "I/l at pos 0" — empty if none
};
```

The prompt should say:
- Transcribe names exactly, character for character.
- Never translate or normalize Unicode.
- Spaces inside names are valid. Split name and tag only on the last `#`.
- Ignore icons, the "YOU" badge, arrow icons next to names, W/L pills, and overlays such as "Update ready" toasts.
- Return rows in on-screen order, "My team" first and then "Enemy team".
- Flag any character that could be I/l/1/|, O/0 or rn/m.

On the server, validate each parsed row:
- **Game name:** 3–16 chars. Trim the edges, but keep inner spaces.
- **Tag:** 3–5 alphanumeric.
- Flag rows that fail validation rather than dropping them.

## 2. Link builders (`src/shared/links.ts`)
```ts
export const vtl = (name: string, tag: string) =>
  `https://vtl.lol/id/${encodeURIComponent(name).replace(/%20/g, "+")}_${encodeURIComponent(tag)}`;

export const tracker = (name: string, tag: string) =>
  `https://tracker.gg/valorant/profile/riot/${encodeURIComponent(`${name}#${tag}`)}/overview`;
```

Unit-test both with the cases below.

| Riot ID | vtl.lol | tracker.gg |
|---|---|---|
| `bling bling girl#racks` | `vtl.lol/id/bling+bling+girl_racks` | `bling%20bling%20girl%23racks` |
| `entropy414 on x#ttv` | `entropy414+on+x_ttv` | (same encoding as above) |
| `kazumo#iLL` | (normal) | (normal) |
| a name with CJK/Cyrillic characters | percent-encoded | percent-encoded |

## 3. HenrikDev lookups (server)
**Request details**
- Base URL: `https://api.henrikdev.xyz`.
- Header: `Authorization: <HENRIK_API_KEY>`.
- One call per player: `GET /valorant/v1/stored-matches/{region}/{encodeURIComponent(name)}/{encodeURIComponent(tag)}?mode=competitive&size=10`.

**Before writing the aggregation code**
- Make one real request and log the response shape.
- Write TypeScript types from the actual JSON. Don't guess field names.
- Expected per-match fields (verify them): `meta` (map, started_at), `stats` (team, character/agent, score, kills, deaths, assists, shots.head/body/leg, damage.made/received), and `teams` (red/blue rounds won).

**Aggregate into:**
```ts
type PlayerStats = {
  matches: number;
  kd: number;            // sum kills / max(sum deaths, 1)
  kda: string;           // avg "K/D/A"
  hsPct: number;         // head / (head+body+leg)
  adr: number;           // sum damage.made / sum rounds
  acs: number;           // sum score / sum rounds
  wins: number; losses: number; draws: number;
  streak: string;        // e.g. "W3" / "L2", from most recent matches
  topAgents: { agent: string; games: number }[]; // top 3
};
```
- Rounds per match = red + blue.
- A win means the player's team won more rounds than the other team.

**Rate limiting (Basic key = 30 req/min)**
- A single global queue with concurrency 1 and at least 2100 ms between requests.
- On a 429, read `Retry-After` (or the `X-RateLimit-Reset` header), wait, and retry.
- Log the `X-RateLimit-Remaining` header.
- Background Riot fetches also count against the limit, so cold lobbies will be slower. Don't parallelize to compensate.

**Cache**
- Key: `region:name#tag`, lowercased. TTL 10 minutes.
- When the same lobby is pasted twice, the second paste should be instant.

**Error handling, per player, without breaking the whole message**
- **404 (error code 22, account not found).** If `ambiguousChars` is non-empty, try up to 4 I/l/1 variants of the name. If one resolves, update the card's name and links and mark it "auto-corrected". If none resolve, show "Not found — check name" and make the name editable.
- **Empty `data` array.** Show "No recent comp data (private/new)". The links still render.
- **429 after retries, 5xx, or network errors.** Show a retry button on that card.

## 4. UI
**Layout**
- A chat layout with a message list and an input box that accepts paste and drag-drop. It also accepts text: typing `name#tag` looks up a single player.
- In the bot message, group cards under "My team" and "Enemy team".

**Each card shows:**
- `name#tag` in a monospace font, with a copy button (`navigator.clipboard.writeText`) and a ⚠ badge if the row is ambiguous or was corrected.
- From the screenshot: current rank + RR, peak, and season win%/record.
- From HenrikDev: KD · KDA · HS% · ADR · ACS · W-L (last N) · streak · top agents, with skeleton placeholders while loading.
- Links: **vtl** and **tracker**, opening in a new tab.
- An editable name: click to edit; on save, recompute links and re-fetch stats.

**Extras**
- An "Open all vtl" button on the message.
- Dark theme by default.

## 5. Project structure (Vercel)
```
ascend-tracker/
  vercel.json           # Vercel config
  package.json
  api/
    parse.ts            # Serverless: Gemini screenshot parsing
    player.ts           # Serverless: single player HenrikDev lookup
  src/
    index.html
    main.ts             # Client: UI + queue + cache
    styles.css
    lib/
      links.ts
      types.ts
      stats.ts          # Client-side aggregation
      cache.ts          # sessionStorage wrapper
      queue.ts          # Client-side request queue
  tests/
    links.test.ts
    stats.test.ts
```

## 6. Milestones
1. Scaffold, `.env` loading, and link builders with tests.
2. `/api/parse`: send the fixture screenshot and print the parsed JSON. Check all 10 names by eye, including spaces and I/l.
3. HenrikDev client, queue and cache. Save one real response as a fixture; write `stats.ts` and its tests.
4. SSE streaming endpoint.
5. Chat UI: paste, rendering cards, progressive fill-in.
6. Error states: ambiguity retries, editable names, retry buttons.
7. Polish: "Open all", single-player text lookup.

## Out of scope
- Database or persistence beyond the in-memory cache.
- Deployment, auth, multi-user.
- Scraping vtl.lol or tracker.gg; they're link-only.
- Reading the Riot client API or anything Ascend doesn't already display.

## Commands
- `npm run dev`: Vercel dev server (simulates serverless functions locally)
- `npm run build`: Build for production
- `npm test`: Run tests
- `vercel`: Deploy to Vercel (after `vercel login`)

## Environment Variables (Vercel)
Set in Vercel dashboard or via `vercel env add`:
- `GEMINI_API_KEY`
- `HENRIK_API_KEY`
- `PASSCODE` (for access control)
- `REGION` (default: "na")
- `GEMINI_MODEL` (default: "gemini-2.0-flash-exp")
