import { NextResponse } from "next/server";
import { fail, handle } from "@/lib/http";
import { pollRender } from "@/lib/render/engine";

/** Poll a render by its unguessable id. Each poll also advances the start queue (no background workers). */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/renders/[id]">) => {
  const view = await pollRender((await ctx.params).id);
  if (!view) return fail(404, "NOT_FOUND", "Render not found.");
  return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
});
