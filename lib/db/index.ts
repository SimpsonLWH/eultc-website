// Public database API: callers can import domain operations without depending on file layout.
export {
  getActivePlayerById,
  getPlayerByEmail,
  listRankings,
} from "./players";
export {
  createFixture,
  getFixtureById,
  listFixtures,
  listPublicNextMatchdayFixtures,
  updateFixture,
  type FixtureInput,
  type FixtureScope,
} from "./fixtures";
export {
  listPlayerResponses,
  listResponsesForFixtures,
  upsertAvailability,
} from "./availability";
export { getUserRoleByEmail } from "./roles";
export {
  addRankedPlayer,
  listRankingAccounts,
  saveRankingPositions,
} from "./rankings";
