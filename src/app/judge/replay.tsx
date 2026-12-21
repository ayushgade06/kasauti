"use client";
import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssayView } from "@/components/kasauti/assay-view";

/** Replays a stored assay: everything shown is read from the database. Nothing is re-rendered or re-checked. */
export function Replay({ assayId, product }: { assayId: string; product: { name: string; imageUrl: string; brandTitle: string } }) {
  const [on, setOn] = useState(false);
  return (
    <div className="theme-stone stone-grain grid gap-8 rounded-[2px] p-6 md:grid-cols-[220px_1fr] md:p-8">
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.imageUrl} alt={`Product photo: ${product.name}`} className="w-full rounded-[2px] border border-[var(--rule)]" />
        <p className="mt-3 font-display text-lg leading-tight">{product.name}</p>
        <p className="mt-1 text-[12px] text-[var(--muted)]">Brand title: “{product.brandTitle}”</p>
      </div>
      <div className="min-w-0">
        {on ? <AssayView assayId={assayId} live={false} recorded /> : (
          <div className="flex h-full flex-col items-start justify-center gap-4">
            <p className="max-w-md text-[var(--muted)]">Replayed from stored results — the images, timings and checks are exactly what happened, marked “Recorded”.</p>
            <Button variant="primary" size="lg" onClick={() => setOn(true)}><Play className="h-4 w-4" aria-hidden />Watch the recorded assay</Button>
          </div>
        )}
      </div>
    </div>
  );
}
