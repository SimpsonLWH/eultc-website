import { connection, NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { listRankings } from "@/lib/db/players";
import { serializeRankedPlayer } from "@/lib/db/serialize";
import { isSquad } from "@/lib/rankings/squad";

// Preserve the rankings response shape while enforcing the same squad access as the member page.
export async function GET(request: NextRequest) {
  await connection();
  const squad = request.nextUrl.searchParams.get("squad") ?? "male";
  if (!isSquad(squad)) {
    return NextResponse.json({ error: "invalid squad" }, { status: 400 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "sign-in required" }, { status: 401 });
    }
    if (user.role !== "admin" && (!user.playerId || user.squad !== squad)) {
      return NextResponse.json({ error: "rankings unavailable for this squad" }, { status: 403 });
    }
    const players = await listRankings(squad);
    // Keep Mongoose documents and internal fields out of the JSON response.
    return NextResponse.json({ players: players.map(serializeRankedPlayer) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("GET /api/rankings failed", error);
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
