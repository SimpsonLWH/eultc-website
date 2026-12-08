import { connection, NextResponse, type NextRequest } from "next/server";

import { listRankings } from "@/lib/db/players";
import { serializeRankedPlayer } from "@/lib/db/serialize";
import { isSquad } from "@/lib/rankings/squad";

// Return active players in ranking order using the public API shape.
export async function GET(request: NextRequest) {
  await connection();
  const squad = request.nextUrl.searchParams.get("squad") ?? "male";
  if (!isSquad(squad)) {
    return NextResponse.json({ error: "invalid squad" }, { status: 400 });
  }

  try {
    const players = await listRankings(squad);
    // Keep Mongoose documents and internal fields out of the JSON response.
    return NextResponse.json({ players: players.map(serializeRankedPlayer) });
  } catch (error) {
    console.error("GET /api/rankings failed", error);
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
