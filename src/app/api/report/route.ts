import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getReport } from "@/lib/kasauti/report-data";

export async function GET() {
  await connection();
  return NextResponse.json(await getReport());
}
