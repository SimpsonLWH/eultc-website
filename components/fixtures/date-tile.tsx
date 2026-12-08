import { londonCalendarDay } from "@/lib/fixtures/datetime";

// A calendar-page tile for a fixture date. Decorative: the date is always
// written out in the text beside it.
export default function DateTile({ date }: { date: Date }) {
  const { day, month } = londonCalendarDay(date);

  return (
    <div
      aria-hidden="true"
      className="flex w-14 shrink-0 self-start flex-col overflow-hidden rounded-control squircle border border-line bg-surface text-center sm:w-16"
    >
      <span className="bg-club-700 py-0.5 text-[0.6875rem] font-semibold tracking-wide text-cream uppercase">
        {month}
      </span>
      <span className="py-1.5 text-xl font-semibold text-club-950 tabular-nums sm:text-2xl">
        {day}
      </span>
    </div>
  );
}
