import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getProduct, listPanel, productView } from "@/lib/kasauti/queries";
import { latestAssayFor } from "@/lib/kasauti/assay";
import { Workbench } from "./workbench";

export default async function ProductPage({ params }: PageProps<"/console/products/[id]">) {
  await connection();
  const p = await getProduct((await params).id);
  if (!p) notFound();
  const [assay, panel] = await Promise.all([latestAssayFor(p.id), listPanel(true)]);
  return <Workbench product={productView(p)} assayId={assay?.id ?? null} panel={panel} />;
}
