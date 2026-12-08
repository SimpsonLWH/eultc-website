import { existsSync } from "node:fs";

import { connectToDatabase } from "../lib/db/connection";
import { migratePlayerSquads } from "../lib/db/player-squad-migration";

async function main() {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) {
      process.loadEnvFile(file);
    }
  }

  const connection = await connectToDatabase();
  try {
    const count = await migratePlayerSquads();
    console.log(`Player squad migration complete: ${count} players backfilled.`);
  } finally {
    await connection.disconnect();
  }
}

main().catch((error) => {
  console.error("Player squad migration failed", error);
  process.exitCode = 1;
});
