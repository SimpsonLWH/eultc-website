"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { CalendarCheckIcon, HomeIcon, MoreIcon } from "@/components/ui/icons";

const tabs = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/matches", label: "Matches", icon: CalendarCheckIcon },
];

const moreLinks = [
  { href: "/fixtures", label: "Fixtures" },
  { href: "/rankings", label: "Rankings" },
  { href: "/selection", label: "Selection", adminOnly: true },
  { href: "/members", label: "Members", adminOnly: true },
  { href: "/fixtures/new", label: "New fixture", adminOnly: true },
];

type NavProps = { isAdmin: boolean };
type TabLinksProps = NavProps & { mobile?: boolean; activePath: string | null };

export function DesktopNav({ isAdmin }: NavProps) {
  return (
    <nav aria-label="Clubhouse" className="hidden md:block">
      <Suspense fallback={<TabLinks activePath={null} isAdmin={isAdmin} />}>
        <ActiveTabLinks isAdmin={isAdmin} />
      </Suspense>
    </nav>
  );
}

export function MobileTabBar({ isAdmin }: NavProps) {
  return (
    <>
      <div aria-hidden="true" className="h-[calc(env(safe-area-inset-bottom)_+_5.5rem)] md:hidden" />
      <nav
        aria-label="Clubhouse"
        className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] md:hidden"
      >
        <div className="material-nav squircle mx-auto w-full max-w-md rounded-float p-1">
          <Suspense fallback={<TabLinks activePath={null} isAdmin={isAdmin} mobile />}>
            <ActiveTabLinks isAdmin={isAdmin} mobile />
          </Suspense>
        </div>
      </nav>
    </>
  );
}

function ActiveTabLinks(props: Omit<TabLinksProps, "activePath">) {
  return <TabLinks {...props} activePath={usePathname()} />;
}

function TabLinks({ activePath, isAdmin, mobile }: TabLinksProps) {
  const links = moreLinks.filter(({ adminOnly }) => !adminOnly || isAdmin);
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeFromOutside(event: PointerEvent) {
      const menu = disclosure.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }
    document.addEventListener("pointerdown", closeFromOutside);
    return () => document.removeEventListener("pointerdown", closeFromOutside);
  }, []);
  const moreActive = links.some(({ href }) =>
    activePath === href || activePath?.startsWith(`${href}/`)
  );
  const tabClass = (active: boolean) =>
    `flex items-center justify-center rounded-control squircle font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-club-600 ${mobile ? "min-h-12 flex-col gap-0.5 px-1 py-1.5 text-xs" : "min-h-10 px-3 text-sm"} ${active ? "bg-club-100 font-semibold text-club-900" : "text-muted hover:bg-club-700/10 hover:text-club-900"}`;

  return (
    <div className={mobile ? "grid grid-cols-3 gap-0.5" : "flex items-center gap-1"}>
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={activePath === href ? "page" : undefined} className={tabClass(activePath === href)}>
          {mobile ? <Icon className="size-5" /> : null}
          {label}
        </Link>
      ))}
      <details
        className="relative"
        ref={disclosure}
        onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
            event.preventDefault();
          }
        }}
      >
        <summary className={`${tabClass(moreActive)} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
          {mobile ? <MoreIcon className="size-5" /> : null}
          More
        </summary>
        <div className={`absolute right-0 z-50 w-48 divide-y divide-line overflow-y-auto overscroll-contain rounded-surface border border-line bg-surface px-2 shadow-lg ${mobile ? "bottom-full mb-2 max-h-[calc(100dvh-max(env(safe-area-inset-bottom),0.75rem)-4.25rem)]" : "top-full mt-2 max-h-[calc(100dvh-5.5rem)]"}`}>
          {(isAdmin ? ["Clubhouse", "Captain tools"] : ["Clubhouse"]).map((group) => (
            <div key={group} role="group" aria-label={group} className="py-1.5">
              <p aria-hidden="true" className="px-2.5 pb-1 pt-1.5 text-xs font-semibold text-muted">{group}</p>
              {links.filter(({ adminOnly }) => Boolean(adminOnly) === (group === "Captain tools")).map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={activePath === href ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-control px-2.5 text-sm font-medium text-club-950 hover:bg-club-50 aria-[current=page]:bg-club-100 focus-visible:outline-2 focus-visible:outline-club-600"
                  onClick={(event) => {
                    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && disclosure.current) {
                      disclosure.current.open = false;
                    }
                  }}
                >
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
