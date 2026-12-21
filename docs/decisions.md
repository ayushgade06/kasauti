# Decisions

Short records of choices that differ from the plan or aren't obvious from the code.

## D1 — Image bytes in Postgres, not Vercel Blob
Try-on results carry Clothsy's IPTC "compositeWithTrainedAlgorithmicMedia" XMP label. We store the bytes exactly as received (`bytea`, sha256 recorded) and serve them from `/api/blob/[id]` with `unoptimized` images, so the label survives. This uses one service fewer, and deletion is one transaction. The ceiling is roughly 1 MB per image × a few hundred images, which is fine for Neon's free tier at hackathon scale. Move to private Blob if volume grows.

## D2 — PGlite for local development and tests
`DATABASE_URL=pglite:…` runs a real Postgres (WASM) in-process with the same migrations. Integration tests use `pglite:memory`. Production refuses PGlite.

## D3 — MediaPipe on the main thread, lazily
Models load when a flow starts, which overlaps with the render wait. A worker would add complexity for about 300 ms per check.

## D4 — Manual Garment Cards
The brand fills the card. Claude is never used for extraction, because the AI budget is capped at $1.50 and is reserved for verification.

## D5 — Certification auto-enables the store listing
A certified product goes live at once. The brand can switch it off. A product that isn't certified can never be switched on (409 `NOT_CERTIFIED`). Changing the card or the brand title sends a product back to draft.

## D6 — Credit guard
- Admin renders stop when credits fall to `CREDIT_RESERVE` (25), so development can never use up the judges' allowance.
- Judges spend their code's quota and may go down to zero credits.
- A judge's assay takes its worst-case cost up front (`(A,B) + panel − 1`). Repair renders are free.

## D7 — "Unknown" never counts as a pass
- A test the model couldn't see (a pose hides the hem) is *unknown*.
- KHARA allows unknowns on length or details.
- KHARA does not allow unknowns on colour, skin or body: those must be measured.
- With no AI verification, a render can be at most *caution*.

## D8 — 64×64 grey head crop for the face test
We use SSIM, not face recognition. The crop is stored only as part of the numeric baseline. It is never shown and is deleted with the session or member.

## D9 — The recorded replay is read-only
`/judge` replays a stored assay through the same components with polling off. Nothing is re-rendered or re-checked, and every tile is marked "Recorded".
