import { describe, expect, it } from "vitest";
import { formatTeamCode, formatTeamLabel } from "./team-label";

describe("formatTeamCode", () => {
  it("abbreviates gender and team number", () => {
    expect(formatTeamCode("male", 1)).toBe("M1");
    expect(formatTeamCode("female", 3)).toBe("W3");
  });
});

describe("formatTeamLabel", () => {
  it("spells out the team with an ordinal", () => {
    expect(formatTeamLabel("male", 2)).toBe("Men's 2nd team");
    expect(formatTeamLabel("female", 11)).toBe("Women's 11th team");
  });
});
