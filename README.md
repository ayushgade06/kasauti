# Kasauti — कसौटी

**AI try-on can lie. Kasauti finds out before your shoppers do.**

Kasauti is try-on readiness and fairness certification for Indian occasion wear, built on the [Clothsy AI](https://clothsyai.fabricvton.com) try-on API. Before a product gets a try-on button, Kasauti does three things:

1. It tunes the product title the engine reads.
2. It renders the product on a reference panel of people with different skin tones and builds.
3. It checks every result seven ways.

Only products that pass, with **no** skin-lightening, body-reshaping or cultural-erasure failure on anyone, earn the **KHARA** seal and go live in the demo store, *Khara*.

*Kasauti* is the black touchstone a jeweller rubs gold on; the streak tells you whether the gold is *khara* (pure).

## What's in it

| Surface | Path | What it does |
|---|---|---|
| Landing | `/` | Pitch and live stats computed from the report |
| Brand console | `/console` | Catalogue, Garment Card, live assay (Title Tuner → panel → decision), reference panel, ledger matrix |
| Demo store | `/store` | Occasion tabs; try-on only on certified pieces; refuses honestly otherwise |
| Try-on sheet | `/store/[slug]` | Consent → photo coach (on-device quality gates) → live render with real timings → 7-test check → compare slider |
| Report | `/report` | Fairness & Fidelity Report: ΔITA per person, per-test pass rates, title-tuning effect, failure gallery, latency, calibration. Every number shows its n |
| Judges | `/judge` | Three-step guide, judge-code redeem, recorded assay replay (no credits) |
| Method, privacy | `/how`, `/privacy` | Method and thresholds; what is stored, for how long, and how to delete it |

## The Kasauti Check

| # | Test | How | Pass / warn |
|---|---|---|---|
| 1 | Colour | CIEDE2000 (kL = 2) between k-means CIELAB palettes of product and garment zone | ≤ 8 / ≤ 14 |
| 2 | Length | Claude vs. Garment Card length scale | exact / 1 step |
| 3 | Details | Claude: components, key details, closure | — |
| 4 | Skin | ΔITA° on the same skin region (direction reported) | ≤ 5 / ≤ 10 |
| 5 | Body | waist and hip width ÷ shoulder width, narrowing only | ≥ 0.95 / ≥ 0.90 |
| 6 | Face | SSIM of a 64 px grey head crop, plus Claude's artifact check | ≥ 0.80 / ≥ 0.65 |
| 7 | Cultural | Claude: bindi, sindoor, mehndi, turban, headscarf and so on, kept or erased | — |

- **Measured on device:** tests 1, 4, 5 and 6, with MediaPipe Pose and Selfie Multiclass. Models are self-hosted under `public/`.
- **AI-judged:** tests 2, 3 and 7, by Claude with structured output under a hard dollar cap. They are labelled "AI-judged" in the UI.
- **Certification** requires all three of:
  - at least 3 checked bodies;
  - at least 75% of results KHARA;
  - **zero** fails on skin, body or cultural for anyone (the fairness gate).

All thresholds live in `src/lib/kasauti/thresholds.ts`.

## Run locally (no keys, no credits)

```bash
npm install
npm run dev:seed      # optional: placeholder products + a mock assay (no people, no credits)
npm run dev           # http://localhost:3000, admin token: dev-admin-token
npm test              # unit + integration tests (mock engine, in-memory Postgres)
```

Local development uses:
- **PGlite**, an embedded Postgres, under `./.data`;
- a **mock Clothsy**, which is deterministic, rate-limit-enforcing and idempotent;
- a **mock verifier**.

Mock modes cannot be enabled in production: `src/lib/env.ts` refuses to start.

## Deploy (Vercel + Neon)

1. Create a Neon database and set `DATABASE_URL`.
2. Apply `drizzle/*.sql` with `npx drizzle-kit migrate`.
3. Set every value from `.env.example` in Vercel:
   - `CLOTHSY_MODE=live` and `KASAUTI_VLM_MODE=live`;
   - the real keys;
   - strong `SESSION_SECRET`, `ADMIN_TOKEN` and `CRON_SECRET`.
4. Deploy. `vercel.json` schedules the daily retention job, which deletes shopper renders after 7 days.
5. Seed real, consented photos with `node scripts/seed.mjs seed/` (see the header of that script). Then:
   - press **Measure** for each panel member in `/console/panel`;
   - open each product once so its colour palette is measured.
6. Mint judge codes:

   ```bash
   curl -X POST $URL/api/admin/judge-codes -H "authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' -d '{"label":"Judge 1","quota":12}'
   ```

## Architecture

- **Next.js 16** (App Router, Cache Components, React Compiler), Tailwind 4, Drizzle ORM. Neon Postgres in production, PGlite locally.
- **Images** are stored as `bytea` in Postgres and served byte-for-byte from `/api/blob/[id]`. This keeps Clothsy's embedded *AI-generated* XMP label intact (see `docs/decisions.md`).
- **No background workers.**
  - Each poll of a render also advances the start queue.
  - Starts are capped at 11 per rolling minute under a Postgres advisory lock (Clothsy allows 12).
  - Polls are spaced from the number of pending renders, so they stay under the per-account budget.
  - Starts use idempotency keys, so retries never double-charge.
- **Assay state machine** (`src/lib/kasauti/assay.ts`): tuning → repairing → fanning_out → done.
  - It is idempotent under a per-assay lock.
  - Its status is derived from stored renders, so a restart can resume it.
- **Budget guard** (`src/lib/claude/budget.ts`): each Claude call is priced from `usage` and recorded. A call that could cross the cap is refused before it is sent.
- **Security.** All of the following are covered by tests or a build-time check:
  - API keys never reach the browser (CI greps `.next/static`);
  - an SSRF allow-list for result downloads;
  - HMAC-signed cookies;
  - judge codes stored hashed;
  - per-session rate limits;
  - magic-byte image validation.

## Privacy

- Shopper photo bytes are never stored. Only Clothsy's 24-hour upload id and a few on-device numbers are kept.
- Results are deleted after 7 days.
- "Delete my data" removes everything immediately.
- The panel is designed for consenting adult volunteers with self-reported Monk Skin Tone. **The hackathon demo panel uses licensed Pexels stock photos instead**: each is credited, and its skin tone was estimated by the team and is marked * in the UI.
- No face embeddings, and no inference of age, ethnicity or religion.

Details: `/privacy`.

## Honest limits

- The panel is small. Every report figure carries its n.
- The AI-judged tests can be wrong. The report shows agreement with human labels once they exist, and says so plainly when they don't.

## License

MIT. MediaPipe models are Apache-2.0 (`public/models/NOTICE`). The Monk Skin Tone scale is by Google (CC BY 4.0).
