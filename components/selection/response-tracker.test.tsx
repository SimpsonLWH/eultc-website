import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import ResponseTracker from "./response-tracker";

it("allows a full-length unbroken note to wrap in both tracker layouts", () => {
  const note = "W".repeat(140);
  const html = renderToStaticMarkup(
    <ResponseTracker
      available={1}
      unavailable={0}
      noResponse={0}
      total={1}
      respondedPlayers={[{
        id: "player",
        rank: 1,
        name: "Morgan Ellis",
        status: "available",
        note,
        updatedAt: new Date("2026-12-01T12:00:00Z"),
      }]}
      noResponsePlayers={[]}
    />
  );

  const noteContainers = html.match(new RegExp(`<(?:p|td) class="[^"]*">(?:(?!</?(?:p|td)(?: |>)).)*${note}`, "g"));
  expect(noteContainers).toHaveLength(2);
  expect(noteContainers?.every((container) => container.includes("wrap-anywhere"))).toBe(true);
});
