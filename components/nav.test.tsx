import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DesktopNav, MobileTabBar } from "./nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/fixtures/new" }));

it("bounds the desktop More panel to the viewport and allows it to scroll", () => {
  const html = renderToStaticMarkup(<DesktopNav isAdmin />);
  expect(html).toMatch(/<div class="[^"]*overflow-y-auto[^"]*max-h-\[calc\(100dvh-5\.5rem\)\][^"]*"><div role="group"/);
});

describe.each([DesktopNav, MobileTabBar])("clubhouse navigation: %p", (Nav) => {
  it("has Home, Matches and More, with member destinations only", () => {
    const html = renderToStaticMarkup(<Nav isAdmin={false} />);
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/matches"');
    expect(html).toMatch(/<summary[^>]*>.*More.*<\/summary>/);
    expect(html).toMatch(/<details[^>]*>.*href="\/fixtures".*href="\/rankings".*<\/details>/);
    expect(html).not.toMatch(/href="\/(selection|members|fixtures\/new|signup)"/);
    expect(html).not.toContain('aria-label="Captain tools"');
  });

  it("puts existing captain tools under More", () => {
    const html = renderToStaticMarkup(<Nav isAdmin />);
    expect(html).toMatch(/<details[^>]*>.*href="\/selection".*href="\/members".*href="\/fixtures\/new".*<\/details>/);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/fixtures\/new"|href="\/fixtures\/new"[^>]*aria-current="page"/);
    expect(html).toMatch(/aria-label="Clubhouse"[^]*href="\/rankings"[^]*aria-label="Captain tools"[^]*href="\/selection"/);
  });
});
