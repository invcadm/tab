import { NextResponse } from "next/server";
import { getTrustReport } from "@/lib/trust";
import { isValidPublicKey } from "@/lib/tab";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;
  if (!isValidPublicKey(mint)) {
    return NextResponse.json({ error: "Invalid token address." }, { status: 400 });
  }

  try {
    const report = await getTrustReport(mint);
    return NextResponse.json(report, {
      headers: {
        "cache-control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Couldn't check this token right now." },
      { status: 503 },
    );
  }
}
