import { connection } from "next/server";
import { getActor } from "@/lib/session";
import { listPanel } from "@/lib/kasauti/queries";
import { PanelManager } from "./panel-manager";

export const metadata = { title: "Reference panel" };

export default async function PanelPage() {
  await connection();
  const [panel, actor] = await Promise.all([listPanel(), getActor()]);
  return (
    <div className="px-6 py-10 lg:px-10">
      <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Reference panel</p>
      <h1 className="mt-2 font-display text-4xl font-medium tracking-tight">The bodies every piece is tested on</h1>
      <p className="mt-2 max-w-2xl text-[var(--muted)]">
        Consenting adults only. Skin tone is <strong className="text-[var(--fg)]">self-reported</strong> on the Monk Skin Tone scale; body shape is self-described.
        We never infer age, ethnicity or religion, and we store no face embeddings — only a few numbers per person, measured on this device.
      </p>
      <p className="mt-3 max-w-2xl text-[13px] text-[var(--muted)]">
        Hackathon demo panel: members marked “licensed stock photo” are Pexels images used under the Pexels licence, not volunteers who signed our form; their MST (marked *) was estimated by the team. Swap them for consenting volunteers before real use.
      </p>
      <PanelManager panel={panel} isAdmin={actor.kind === "admin"} />
    </div>
  );
}
