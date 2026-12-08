import { Types } from "mongoose";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

import FixturesPage from "@/app/fixtures/page";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { listFixtures } from "@/lib/db";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db", () => ({ listFixtures: vi.fn() }));

const member: CurrentUser = {
  id: "member",
  name: "Morgan Ellis",
  email: "morgan@example.test",
  role: "player",
  playerId: "player",
  squad: "female",
};
const fixture = {
  _id: new Types.ObjectId(),
  __v: 0,
  opponent: "Aberdeen",
  date: new Date("2027-06-30T23:30:00Z"),
  venue: "Away courts",
  homeOrAway: "away",
  gender: "female",
  teamNumber: 1,
  availabilityDeadline: new Date("2027-06-29T19:00:00Z"),
  status: "open",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
} as const;
const mens = { ...fixture, _id: new Types.ObjectId(), gender: "male", opponent: "Stirling" } as const;
const past = { ...fixture, _id: new Types.ObjectId(), date: new Date("2026-06-30T23:30:00Z"), opponent: "Dundee", status: "closed" } as const;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listFixtures).mockImplementation(async (scope) => scope === "past"
    ? [past, { ...mens, date: past.date, opponent: "Glasgow" }]
    : [mens, fixture, { ...fixture, _id: new Types.ObjectId(), teamNumber: 2 }]
  );
});

async function renderFixtures(viewer: CurrentUser) {
  vi.mocked(getCurrentUser).mockResolvedValue(viewer);
  const stream = await renderToReadableStream(<FixturesPage />);
  await stream.allReady;
  return new Response(stream).text();
}

it("shows only the member's squad and links its upcoming and past London dates", async () => {
  const html = await renderFixtures(member);

  expect(html).toContain("W1 vs Aberdeen");
  expect(html).toContain("W2 vs Aberdeen");
  expect(html).toContain("W1 vs Dundee");
  expect(html).not.toMatch(/Stirling|Glasgow|\/fixtures\/new|\/edit"/);
  expect(html.match(/href="\/matches\?week=2027-07-01"/g)).toHaveLength(1);
  expect(html.match(/href="\/matches\?week=2026-07-01"/g)).toHaveLength(1);
});

it("shows captains a group per squad on the same London date and keeps create and edit", async () => {
  const html = await renderFixtures({ ...member, role: "admin", squad: null, playerId: null });

  expect(html).toContain("M1 vs Stirling");
  expect(html).toContain("W1 vs Aberdeen");
  expect(html.match(/href="\/matches\?week=2027-07-01"/g)).toHaveLength(2);
  expect(html.match(/href="\/matches\?week=2026-07-01"/g)).toHaveLength(2);
  expect(html).toContain('href="/fixtures/new"');
  expect(html).toContain(`href="/fixtures/${mens._id}/edit"`);
  expect(html).toContain(`href="/fixtures/${fixture._id}/edit"`);
});

it.each([
  { millisecondsBeforeDeadline: 1, status: "Open", deadlineLabel: "Signup closes" },
  { millisecondsBeforeDeadline: 0, status: "Closed", deadlineLabel: "Signup closed" },
])("shows signup as $status with $millisecondsBeforeDeadline ms left", async ({
  millisecondsBeforeDeadline,
  status,
  deadlineLabel,
}) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(fixture.availabilityDeadline.getTime() - millisecondsBeforeDeadline);
    vi.mocked(listFixtures).mockResolvedValueOnce([fixture]).mockResolvedValueOnce([]);

    const html = await renderFixtures(member);

    expect(html).toContain(`>${status}</span>`);
    expect(html.replaceAll("<!-- -->", "")).toContain(`${deadlineLabel} <time`);
    if (status === "Closed") expect(html).not.toContain("Signup closes");
  } finally {
    vi.useRealTimers();
  }
});

it("does not present the planned deadline as a manual signup close time", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(fixture.availabilityDeadline.getTime() - 60_000);
    vi.mocked(listFixtures).mockResolvedValueOnce([{ ...fixture, status: "closed" }]).mockResolvedValueOnce([]);

    const html = (await renderFixtures(member)).replaceAll("<!-- -->", "");

    expect(html).toMatch(/>Signup closed<\/span>/);
    expect(html).toContain(">Closed</span>");
    expect(html).not.toContain(fixture.availabilityDeadline.toISOString());
  } finally {
    vi.useRealTimers();
  }
});

it("describes when draft signup closes and omits a cancelled deadline", async () => {
  vi.mocked(listFixtures).mockResolvedValueOnce([
    { ...fixture, status: "draft" },
    { ...fixture, _id: new Types.ObjectId(), teamNumber: 2, status: "cancelled" },
  ]).mockResolvedValueOnce([]);
  const html = await renderFixtures({ ...member, role: "admin", squad: null, playerId: null });
  const rows = html.match(/<article[^]*?<\/article>/g);

  expect(rows).toHaveLength(2);
  expect(rows?.[0].replaceAll("<!-- -->", "")).toContain("Draft · closes <time");
  expect(rows?.[1]).toContain("Cancelled");
  expect(rows?.[1]).not.toContain("<time");
  expect(html).not.toContain("Signup closes");
});

it("does not link a squad group containing only drafts or cancellations", async () => {
  vi.mocked(listFixtures).mockResolvedValueOnce([
    mens,
    { ...fixture, status: "draft" },
    { ...fixture, _id: new Types.ObjectId(), teamNumber: 2, status: "cancelled" },
  ]);

  const html = await renderFixtures({ ...member, role: "admin", squad: null, playerId: null });

  expect(html).toContain("W1 vs Aberdeen");
  expect(html).toContain("W2 vs Aberdeen");
  expect(html).toContain(`href="/fixtures/${fixture._id}/edit"`);
  expect(html.match(/href="\/matches\?week=2027-07-01"/g)).toHaveLength(1);
  const upcoming = html.split('aria-label="Past"')[0].replaceAll("<!-- -->", "");
  expect(upcoming).toContain("for Men’s on");
  expect(upcoming).not.toContain("for Women’s on");
});
