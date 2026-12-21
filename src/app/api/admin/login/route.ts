import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { fail, handle, readJson } from "@/lib/http";
import { clearAdminCookie, safeEqual, setAdminCookie } from "@/lib/session";

export const POST = handle(async (req: Request) => {
  const { token } = await readJson(req, z.object({ token: z.string().min(1).max(256) }));
  if (!(await safeEqual(token, env.ADMIN_TOKEN))) return fail(401, "INVALID_TOKEN", "That admin token isn't right.");
  await setAdminCookie();
  return NextResponse.json({ ok: true });
});

export const DELETE = handle(async () => {
  await clearAdminCookie();
  return new Response(null, { status: 204 });
});
