import {
  pgTable, pgEnum, text, integer, smallint, boolean, jsonb, timestamp, numeric, index, customType, date,
} from "drizzle-orm/pg-core";
import type { GarmentCard, Palette, PersonBaseline, Readiness, CertifySummary, TitleVariant, CheckCv, Streaks, Verification } from "@/lib/kasauti/types";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const productStatus = pgEnum("product_status", ["draft", "ready", "assaying", "certified", "not_ready", "unsupported"]);
export const assayStatus = pgEnum("assay_status", ["tuning", "repairing", "fanning_out", "checking", "done", "aborted"]);
export const renderKind = pgEnum("render_kind", ["tune", "repair", "assay", "shopper", "spike"]);
export const subjectType = pgEnum("subject_type", ["panel", "shopper"]);
export const renderStatus = pgEnum("render_status", ["queued", "starting", "pending", "success", "failed", "error"]);
export const verdictEnum = pgEnum("verdict", ["khara", "caution", "not_faithful", "unchecked"]);
export const labelEnum = pgEnum("label", ["faithful", "minor", "unfaithful"]);

/** Image bytes stored byte-for-byte (decision D1: Postgres instead of Vercel Blob). */
export const blobs = pgTable("blobs", {
  id: text("id").primaryKey(),
  contentType: text("content_type").notNull(),
  bytes: bytea("bytes").notNull(),
  sha256: text("sha256").notNull(),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const products = pgTable("products", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  brandTitle: text("brand_title").notNull(),
  occasionTags: text("occasion_tags").array().notNull().default([]),
  priceInr: integer("price_inr"),
  imageUrl: text("image_url").notNull(),
  imageW: integer("image_w").notNull(),
  imageH: integer("image_h").notNull(),
  sourceUrl: text("source_url"),
  card: jsonb("card").$type<GarmentCard>(),
  cardConfirmed: boolean("card_confirmed").notNull().default(false),
  palette: jsonb("palette").$type<Palette>(),
  tunedTitle: text("tuned_title"),
  status: productStatus("status").notNull().default("draft"),
  readiness: jsonb("readiness").$type<Readiness>(),
  storeEnabled: boolean("store_enabled").notNull().default(false),
  clothsyImageId: text("clothsy_image_id"),
  clothsyImageExpiresAt: ts("clothsy_image_expires_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const panelMembers = pgTable("panel_members", {
  id: text("id").primaryKey(),
  alias: text("alias").notNull(),
  photoUrl: text("photo_url").notNull(),
  mst: smallint("mst").notNull(),
  /** false when the photo is a licensed stock image and MST was estimated by the team, not chosen by the person. */
  mstSelfReported: boolean("mst_self_reported").notNull().default(true),
  /** Where a licensed stock photo came from (photographer page + licence). Null for volunteers. */
  sourceUrl: text("source_url"),
  bodyDescriptor: text("body_descriptor").notNull(),
  consentRef: text("consent_ref").notNull(),
  consentSignedAt: date("consent_signed_at").notNull(),
  isReference: boolean("is_reference").notNull().default(false),
  isJudgeSample: boolean("is_judge_sample").notNull().default(false),
  active: boolean("active").notNull().default(true),
  baseline: jsonb("baseline").$type<PersonBaseline>(),
  clothsyImageId: text("clothsy_image_id"),
  clothsyImageExpiresAt: ts("clothsy_image_expires_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const judgeCodes = pgTable("judge_codes", {
  id: text("id").primaryKey(),
  codeHash: text("code_hash").notNull().unique(),
  label: text("label").notNull(),
  quota: integer("quota").notNull().default(12),
  used: integer("used").notNull().default(0),
  expiresAt: ts("expires_at").notNull(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  adultAttestedAt: ts("adult_attested_at"),
  consentedAt: ts("consented_at"),
  judgeCodeId: text("judge_code_id").references(() => judgeCodes.id),
  clothsyPersonImageId: text("clothsy_person_image_id"),
  clothsyPersonImageExpiresAt: ts("clothsy_person_image_expires_at"),
  baseline: jsonb("baseline").$type<PersonBaseline>(),
  createdAt: ts("created_at").notNull().defaultNow(),
  deletedAt: ts("deleted_at"),
});

export const assays = pgTable("assays", {
  id: text("id").primaryKey(),
  productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  status: assayStatus("status").notNull().default("tuning"),
  titleVariants: jsonb("title_variants").$type<TitleVariant[]>().notNull().default([]),
  titleUsed: text("title_used"),
  panelIds: text("panel_ids").array().notNull(),
  summary: jsonb("summary").$type<CertifySummary>(),
  startedAt: ts("started_at").notNull().defaultNow(),
  finishedAt: ts("finished_at"),
  isReplayPick: boolean("is_replay_pick").notNull().default(false),
}, (t) => [index("assays_product_idx").on(t.productId)]);

export const renders = pgTable("renders", {
  id: text("id").primaryKey(),
  kind: renderKind("kind").notNull(),
  assayId: text("assay_id").references(() => assays.id, { onDelete: "cascade" }),
  productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  subjectType: subjectType("subject_type").notNull(),
  panelMemberId: text("panel_member_id").references(() => panelMembers.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => sessions.id, { onDelete: "cascade" }),
  titleUsed: text("title_used").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  clothsyTryonId: text("clothsy_tryon_id"),
  status: renderStatus("status").notNull().default("queued"),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  createdAt: ts("created_at").notNull().defaultNow(),
  startedAt: ts("started_at"),
  acceptedAt: ts("accepted_at"),
  completedAt: ts("completed_at"),
  persistedAt: ts("persisted_at"),
  lastPolledAt: ts("last_polled_at"),
  pollCount: integer("poll_count").notNull().default(0),
  attempt: integer("attempt").notNull().default(0),
  resultUrl: text("result_url"),
  resultContentType: text("result_content_type"),
  resultSha256: text("result_sha256"),
  hasAiLabel: boolean("has_ai_label"),
}, (t) => [
  index("renders_status_idx").on(t.status),
  index("renders_started_idx").on(t.startedAt),
  index("renders_assay_idx").on(t.assayId),
  index("renders_product_kind_idx").on(t.productId, t.kind),
  index("renders_session_idx").on(t.sessionId),
]);

export const checks = pgTable("checks", {
  renderId: text("render_id").primaryKey().references(() => renders.id, { onDelete: "cascade" }),
  cv: jsonb("cv").$type<CheckCv>().notNull(),
  vlm: jsonb("vlm").$type<Verification | null>(),
  vlmNote: text("vlm_note"),
  streaks: jsonb("streaks").$type<Streaks>().notNull(),
  verdict: verdictEnum("verdict").notNull(),
  thresholdsVersion: text("thresholds_version").notNull(),
  model: text("model"),
  vlmMs: integer("vlm_ms"),
  vlmInputTokens: integer("vlm_input_tokens"),
  vlmOutputTokens: integer("vlm_output_tokens"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const labels = pgTable("labels", {
  renderId: text("render_id").primaryKey().references(() => renders.id, { onDelete: "cascade" }),
  label: labelEnum("label").notNull(),
  streakFlags: jsonb("streak_flags").$type<string[]>().notNull().default([]),
  labeledAt: ts("labeled_at").notNull().defaultNow(),
});

export const llmSpend = pgTable("llm_spend", {
  id: text("id").primaryKey(),
  renderId: text("render_id"),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  costUsd: numeric("cost_usd", { precision: 8, scale: 5 }).notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Counters for our own rate limits (judge redeem, shopper photo). */
export const rateEvents = pgTable("rate_events", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  kind: text("kind").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("rate_events_idx").on(t.sessionId, t.kind, t.createdAt)]);
