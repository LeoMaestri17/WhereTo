'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ExternalLink, Star, TriangleAlert } from 'lucide-react';
import { AnimatedMoney } from '@/components/ui/AnimatedMoney';
import { CostIcon, type IconName } from '@/components/ui/icons';
import { MoneyBar, partsFromQuote } from '@/components/trip/MoneyBar';
import { DestinationPhotoFrame } from '@/components/ui/Photo';
import { Button, Card, Label, MEASURE, Provenance, SourceTag, Total } from '@/components/ui/primitives';
import { PlaceTag, TripFacts } from '@/components/trip/facts';
import { useBrief } from '@/components/trip/ControlStrip';
import { useTripWindow } from '@/components/trip/useTripWindow';
import { DESTINATIONS_BY_SLUG, WINDOWS } from '@/lib/trip/catalogue';
import {
  money,
  optionsFor,
  perPerson,
  quoteTrip,
  type RowOption,
  type TripChoices,
  type TripRow,
  NOT_INCLUDED,
  provenance,
  type TripQuote,
} from '@/lib/trip/quote';
import type { CostCategory } from '@/lib/trip/categories';
import type { PriceSource } from '@/lib/trip/types';

/**
 * The build canvas, in two modes.
 *
 * ASSEMBLED is the default: three rows and a total, already filled in, before anyone touches a
 * control. A planner that opens on a blank form has handed the work back to the person who came
 * here to avoid it.
 *
 * FOCUSED is what the product was missing. Choosing is the core verb of a configurator and it
 * did not exist anywhere in the interface: the old Change expanded into a paragraph explaining
 * why there were no alternatives. Clicking a row now gives that one component the whole width
 * and puts its real options side by side, each with the trade-off that actually decides it, with
 * the running total pinned and moving as you compare. Picking one collapses back.
 *
 * Who is going and when comes from the control strip, never from this screen.
 */

const ROW_ICON: Record<string, IconName> = {
  drive: 'fuel',
  plane: 'plane',
  train: 'train',
  coach: 'train',
  stay: 'bed',
  car: 'car',
};

/** Row kind to cost category, so the glyph and its colour always travel together. */
const CATEGORY_FOR: Record<TripRow['kind'], CostCategory> = {
  travel: 'travel',
  stay: 'stay',
  car: 'car',
};

const FOCUS_TITLE: Record<TripRow['kind'], string> = {
  travel: 'Getting there',
  stay: 'Where you sleep',
  car: 'The car',
};

export function BuildCanvas({ slug }: { slug: string }) {
  const dest = DESTINATIONS_BY_SLUG[slug];
  const [brief] = useBrief();

  const [choices, setChoices] = useState<TripChoices>({});
  const [focus, setFocus] = useState<TripRow['kind'] | null>(null);
  /** What the total would become if you took the option under the cursor. */
  const [preview, setPreview] = useState<TripChoices | null>(null);

  const { partySize, driver } = brief;

  /* With no weekend chosen in the strip, the canvas costs the cheapest checked one and says so,
     rather than defaulting to the first and quietly showing a worse number. A weekend nobody
     pre-priced is priced live, and until it answers the page says so rather than guessing. */
  const { window, loading, notice, live } = useTripWindow(dest, brief.windowId, partySize, driver);

  const quote = useMemo(
    () => quoteTrip(dest, window, partySize, driver, choices),
    [dest, window, partySize, driver, choices],
  );

  const previewQuote = useMemo(
    () => (preview ? quoteTrip(dest, window, partySize, driver, preview) : null),
    [preview, dest, window, partySize, driver],
  );

  const travel = quote.rows[0];

  const travelIcon =
    dest.transit && travel.title === dest.transit.label
      ? ROW_ICON[dest.transit.mode]
      : ROW_ICON.drive;

  const iconFor = (kind: TripRow['kind']) =>
    kind === 'travel' ? travelIcon : kind === 'stay' ? ROW_ICON.stay : ROW_ICON.car;

  const options = useMemo(
    () => (focus ? optionsFor(focus, dest, window, partySize, driver, choices) : []),
    [focus, dest, window, partySize, driver, choices],
  );

  const choiceFor = (kind: TripRow['kind'], option: RowOption): TripChoices =>
    kind === 'travel'
      ? { ...choices, travel: option.id as 'drive' | 'transit' }
      : kind === 'stay'
        ? { ...choices, stayIndex: option.id === 'seeded' ? null : Number(option.id) }
        : choices;

  return (
    <main className="min-h-dvh pb-32">
      <div className={`${MEASURE} pt-6`}>
        <Link
          href="/"
          className="wt-ease inline-flex items-center gap-2 text-[0.875rem] font-semibold hover:text-peri-d"
        >
          <ArrowLeft size={16} strokeWidth={2.5} />
          All trips
        </Link>
      </div>

      {/* A full-bleed band rather than a rectangle floating off-grid in the corner. The title
          sits on the photograph, which is what the photograph was chosen for. */}
      <section className="relative mt-4">
        <div className="relative h-[200px] w-full overflow-hidden sm:h-[280px]">
          <DestinationPhotoFrame
            photo={dest.photo}
            fallbackSrc={dest.image}
            name={dest.name}
            ratio="banner"
            sizes="100vw"
            rounded={false}
            eager
            /* The hero carries a scrim and a title; a credit line under it would sit on the
               page rather than the picture, so this one reveals on hover. */
            credit="hover"
            className="absolute inset-0 [&>div]:h-full [&>div]:w-full"
          />
          {/* Weighted to the bottom, so the picture keeps its top two thirds. */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, rgba(42,40,35,0.74) 0%, rgba(42,40,35,0.28) 46%, transparent 76%)',
            }}
            aria-hidden
          />
          <div className={`${MEASURE} absolute inset-x-0 bottom-0 pb-5`}>
            <span className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: `var(--${dest.tone})` }}
                aria-hidden
              />
              <PlaceTag region={dest.region} miles={dest.drive.miles} onPhoto />
            </span>
            <h1 className="type-display mt-2" style={{ color: 'var(--paper)' }}>
              {dest.name}
            </h1>
          </div>
        </div>
      </section>

      <section className={`${MEASURE} mt-5`}>
        <p className="type-body max-w-xl text-muted">{dest.hook}</p>
      </section>

      <section className={`${MEASURE} mt-7`}>
        <TripFacts
          windowLabel={window.label}
          nights={window.nights}
          partySize={partySize}
          driver={driver}
          note={
            brief.windowId === null
              ? `cheapest of ${WINDOWS.length} weekends checked`
              : live
                ? 'priced live for these dates'
                : null
          }
        />
        {notice ? (
          <p
            role="status"
            className="type-body mt-3 rounded-[12px] border border-hairline-strong bg-paper px-4 py-3 font-semibold"
          >
            {notice}
          </p>
        ) : null}
      </section>

      {!quote.reachable ? (
        <section className={`${MEASURE} mt-5`}>
          <div className="flex items-start gap-3 rounded-[14px] border border-hairline-strong bg-paper p-4 sm:p-5">
            <TriangleAlert size={18} className="mt-0.5 shrink-0 text-coral" strokeWidth={2.2} />
            <p className="text-[0.9375rem] font-bold">Not reachable without a car</p>
          </div>
        </section>
      ) : null}

      {/* ---------------------------------------------------------- the rows */}
      <section className={`${MEASURE} mt-5`}>
        {loading ? (
          <Card className="p-5 sm:p-7" aria-busy>
            <p role="status" className="text-[0.9375rem] font-bold">
              Checking Google Hotels for {window.label}
            </p>
            <p className="type-body mt-1 text-muted">
              This weekend was not pre-priced, so it is being priced now. It takes a few seconds.
            </p>
            <div className="mt-5 flex flex-col gap-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="block h-12 animate-pulse rounded-[10px] bg-ground" />
              ))}
            </div>
          </Card>
        ) : focus === null ? (
          <Card className="divide-y divide-hairline overflow-hidden">
            {quote.rows.map((row) => (
              <AssembledRow
                key={row.kind}
                row={row}
                icon={iconFor(row.kind)}
                category={CATEGORY_FOR[row.kind]}
                onFocus={() => setFocus(row.kind)}
                canChoose={
                  row.available &&
                  optionsFor(row.kind, dest, window, partySize, driver, choices).length > 0
                }
              />
            ))}
          </Card>
        ) : (
          <>
          {quote.perPersonTotal !== null ? (
            <RunningTotal
              current={quote.perPersonTotal}
              preview={previewQuote?.perPersonTotal ?? null}
            />
          ) : null}
          <FocusedRow
            kind={focus}
            icon={iconFor(focus)}
            options={options}
            onBack={() => {
              setFocus(null);
              setPreview(null);
            }}
            onPreview={(option) => setPreview(option ? choiceFor(focus, option) : null)}
            /* The picker stays open after a choice, so the running total above it visibly
               moves. Done closes it. */
            onPick={(option) => {
              setChoices(choiceFor(focus, option));
              setPreview(null);
            }}
            placeName={dest.hotelQuery.split(',')[0]}
            windowLabel={window.label}
          />
          </>
        )}
      </section>

      {/* ---------------------------------------------------------- entry and fees */}
      {!loading && focus === null ? (
        <section className={`${MEASURE} mt-5`}>
          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <CostIcon name="ticket" category="fees" size={30} />
              <Label>{quote.fees.lines.length > 0 ? 'Food and entry' : 'Food'}</Label>
            </div>
            <ul className="mt-3.5 flex flex-col gap-3">
              {[quote.food.line, ...quote.fees.lines].map((line) => (
                <li key={line.label} className="flex items-start justify-between gap-4">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[0.9375rem] font-semibold">{line.label}</span>
                      <SourceTag
                        source={line.source}
                        detail={line.url ? `${line.provider}, ${hostOf(line.url)}` : 'Our estimate'}
                      />
                    </span>
                    <Provenance items={[provenance(line)]} className="mt-0.5" />
                  </span>
                  <span className="type-figure shrink-0 text-[1rem]">
                    {money(perPerson(line, partySize, window.nights))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : null}

      {/* ---------------------------------------------------------- the total */}
      {!loading && focus === null ? (
        <>
          <section className={`${MEASURE} mt-5`}>
            <Card className="p-5 sm:p-7">
              {quote.perPersonTotal === null ? (
                <p className="mt-3 text-[0.9375rem] font-bold">Not reachable</p>
              ) : (
                <>
                  <div className="mt-3 flex items-center gap-2">
                    <Total
                      amount={<AnimatedMoney value={quote.perPersonTotal} />}
                      caption="a head, everything in"
                    />
                    <SourceTag source={quote.source} detail={sourceDetail(quote.source)} />
                  </div>
                  <p className="type-secondary mt-2">
                    {money(quote.partyTotal ?? 0)} for {partySize} of you, in {quote.rooms}{' '}
                    {quote.rooms === 1 ? 'room' : 'rooms'}
                  </p>
                  <TotalNotes quote={quote} />
                  <MoneyBar
                    parts={partsFromQuote(quote)}
                    size="compact"
                    className="mt-5 border-t border-hairline pt-5"
                  />
                </>
              )}
            </Card>
          </section>

          {quote.reachable ? (
            <section className={`${MEASURE} mt-5`}>
              <Link
                href={`/trip/${dest.slug}/summary`}
                className="wt-ease flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[0.9375rem] font-semibold text-paper hover:bg-ink-hover active:translate-y-px"
              >
                This looks right
                <ArrowRight size={17} strokeWidth={2.5} />
              </Link>
            </section>
          ) : null}

          {/* ------------------------------------------------ secondary, collapsed */}
          {dest.itinerary.length > 0 ? (
          <section className={`${MEASURE} mt-5`}>
            <details className="group rounded-[14px] border border-hairline bg-paper">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-[0.9375rem] font-bold">Things to do</p>
                  <p className="type-body mt-0.5 text-muted">{dest.itinerary.length} ideas</p>
                </div>
                <ChevronDown
                  size={18}
                  className="wt-ease shrink-0 text-muted group-open:rotate-180"
                  strokeWidth={2.2}
                />
              </summary>
              <ul className="divide-y divide-hairline border-t border-hairline">
                {dest.itinerary.map((item) => (
                  <li key={item.title} className="p-4 sm:p-5">
                    <Label>{item.when}</Label>
                    <p className="mt-1.5 text-[0.9375rem] font-bold">{item.title}</p>
                    <p className="type-body mt-1.5 text-muted">{item.what}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.8125rem]">
                      <span className="font-semibold">{item.cost}</span>
                      <span className="text-muted">{item.timeNeeded}</span>
                      {item.needsCar ? <span className="text-muted">Needs a car</span> : null}
                    </div>
                    <p className="type-body mt-2.5 text-muted">{item.catch}</p>
                  </li>
                ))}
              </ul>
            </details>
          </section>
          ) : null}
        </>
      ) : null}


    </main>
  );
}

/* ------------------------------------------------------------------ assembled */

function AssembledRow({
  row,
  icon,
  category,
  onFocus,
  canChoose,
}: {
  row: TripRow;
  icon: IconName;
  category: CostCategory;
  onFocus: () => void;
  canChoose: boolean;
}) {
  const unavailable = !row.available;

  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-start gap-3.5 sm:gap-4">
        <CostIcon name={icon} category={category} size={44} dimmed={unavailable} />

        <div className="min-w-0 flex-1">
          <p className={`text-[1rem] font-bold leading-snug ${unavailable ? 'text-muted' : ''}`}>
            {row.title}
          </p>
          <p className="type-body mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-muted">
            {row.detail.filter(Boolean).map((d) => (
              <span key={d}>{d}</span>
            ))}
            {row.lines.length > 0 ? (
              <SourceTag
                source={row.source}
                detail={row.checkedLabel ?? `${row.lines[0].provider}, ${hostOf(row.lines[0].url)}`}
              />
            ) : null}
          </p>
          <Provenance items={row.provenance} className="mt-1.5" />
          {unavailable && row.blockedReason ? (
            <p className="type-body mt-1 text-muted">{row.blockedReason}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`type-figure text-[1.0625rem] ${unavailable ? 'text-faint' : ''}`}>
            {unavailable ? (
              ''
            ) : row.perPersonTotal === 0 ? (
              'Included'
            ) : (
              <AnimatedMoney value={row.perPersonTotal} />
            )}
          </span>
          {canChoose ? (
            <Button variant="quiet" size="sm" onClick={onFocus} className="-mr-2 px-2 py-1">
              Change
              <ArrowRight size={14} strokeWidth={2.5} />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ focused */

function FocusedRow({
  kind,
  icon,
  options,
  onBack,
  onPreview,
  onPick,
  placeName,
  windowLabel,
}: {
  kind: TripRow['kind'];
  icon: IconName;
  options: RowOption[];
  onBack: () => void;
  onPreview: (option: RowOption | null) => void;
  onPick: (option: RowOption) => void;
  placeName: string;
  windowLabel: string;
}) {
  const stays = kind === 'stay' && options.some((o) => o.stay);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ChevronLeft size={15} strokeWidth={2.6} />
          Done
        </Button>
        <span className="flex items-center gap-2.5">
          <CostIcon name={icon} category={CATEGORY_FOR[kind]} size={30} />
          <h2 className="text-[1.0625rem] font-bold">{FOCUS_TITLE[kind]}</h2>
        </span>
      </div>

      {stays ? (
        <StayPicker
          options={options}
          onPreview={onPreview}
          onPick={onPick}
          placeName={placeName}
          windowLabel={windowLabel}
        />
      ) : null}

      {!stays && options.length === 1 ? (
        <p className="type-body mt-4 text-muted">
          {kind === 'stay'
            ? `Google Hotels has not priced a room in ${placeName} for ${windowLabel}, so this is the figure collected by hand.`
            : 'This is the only way of doing it that has been priced.'}
        </p>
      ) : null}

      {stays ? null : <div
        className="mt-4 grid items-stretch gap-4 sm:grid-cols-2"
        onMouseLeave={() => onPreview(null)}
      >
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onMouseEnter={() => onPreview(option)}
            onFocus={() => onPreview(option)}
            onClick={() => onPick(option)}
            className={`wt-ease flex h-full min-h-[148px] flex-col gap-3 rounded-[14px] border bg-paper p-4 text-left active:translate-y-px ${
              option.selected
                ? 'border-peri-d shadow-[var(--shadow-card)]'
                : 'border-hairline hover:-translate-y-0.5 hover:border-peri-d hover:shadow-[var(--shadow-lift)]'
            }`}
          >
            <span className="flex items-start justify-between gap-3">
              <span className="text-[0.9375rem] font-bold leading-snug">{option.title}</span>
              {option.selected ? (
                <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-peri-d" />
              ) : null}
            </span>

            {/* The trade-off that actually decides it, not a second price. */}
            <span className="flex flex-wrap gap-1.5">
              {option.tradeoff.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-ground px-2.5 py-1 text-[0.75rem] font-semibold text-muted"
                >
                  {t}
                </span>
              ))}
            </span>

            <span className="mt-auto flex items-center justify-between gap-2 border-t border-hairline pt-3">
              <span className="type-figure text-[1.25rem]">{money(option.perPersonTotal)}</span>
              <SourceTag
                source={option.source}
                detail={sourceDetail(option.source)}
                interactive={false}
              />
            </span>
          </button>
        ))}
      </div>}
    </div>
  );
}

/**
 * Hotels side by side, on the four things they are actually chosen on: what the group pays,
 * what a room costs a night, how it is rated and by how many people. The price for the group
 * leads because that is the number that gets split; the per-head figure is what changes the
 * total, so it sits beside the choice mark. Tapping a card selects it and the running total
 * moves; the booking link sits outside the tap target so it cannot be hit by accident.
 */
function StayPicker({
  options,
  onPreview,
  onPick,
  placeName,
  windowLabel,
}: {
  options: RowOption[];
  onPreview: (option: RowOption | null) => void;
  onPick: (option: RowOption) => void;
  placeName: string;
  windowLabel: string;
}) {
  /* Stored default-first, because that is how the warm run writes them; shown cheapest-first,
     because that is how a group compares them. The ids still point at the stored order. */
  const sorted = [...options].sort((a, b) => (a.stay?.groupTotal ?? 0) - (b.stay?.groupTotal ?? 0));
  const first = sorted[0]?.stay;
  return (
    <div className="mt-4">
      <p className="type-body text-muted">
        {options.length === 1
          ? `Google Hotels priced one room in ${placeName} for ${windowLabel}. It is the only real option here, so there is nothing to compare it with.`
          : `${options.length} places in ${placeName}, priced by Google Hotels for ${windowLabel}${
              first ? `: ${first.rooms} ${first.rooms === 1 ? 'room' : 'rooms'}, ${first.nights} nights` : ''
            }. Cheapest first.`}
      </p>

      <div
        role="radiogroup"
        aria-label="Where you sleep"
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onMouseLeave={() => onPreview(null)}
      >
        {sorted.map((option) => {
          const s = option.stay!;
          return (
            <div
              key={option.id}
              className={`wt-ease relative flex flex-col rounded-[14px] border-2 bg-paper ${
                option.selected
                  ? 'border-peri-d shadow-[var(--shadow-card)]'
                  : 'border-hairline hover:border-peri-d hover:shadow-[var(--shadow-lift)]'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={option.selected}
                aria-label={`${option.title}, ${money(option.stay!.groupTotal)} for the group, ${money(option.perPersonTotal)} each`}
                onMouseEnter={() => onPreview(option)}
                onFocus={() => onPreview(option)}
                onClick={() => onPick(option)}
                className="flex flex-1 flex-col gap-3 p-4 text-left active:translate-y-px"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    {s.isDefault ? (
                      <span className="mb-1.5 inline-block rounded-full bg-sage px-2 py-0.5 text-[0.6875rem] font-bold">
                        Cheapest rated 3.8 or higher
                      </span>
                    ) : null}
                    <span className="block text-[0.9375rem] font-bold leading-snug">{option.title}</span>
                  </span>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      option.selected ? 'border-peri-d bg-peri-d text-paper' : 'border-hairline-strong'
                    }`}
                    aria-hidden
                  >
                    {option.selected ? <Check size={12} strokeWidth={3.5} /> : null}
                  </span>
                </span>

                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted">
                  {s.rating ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <Star size={13} strokeWidth={2.4} className="fill-current" aria-hidden />
                      {s.rating.toFixed(1)}
                      <span className="font-normal text-muted">
                        {s.reviews ? `(${s.reviews.toLocaleString('en-US')} reviews)` : ''}
                      </span>
                    </span>
                  ) : (
                    <span>Not rated on Google</span>
                  )}
                  <span className="capitalize">{s.type}</span>
                </span>

                <span className="mt-auto grid grid-cols-2 gap-3 border-t border-hairline pt-3">
                  <span>
                    <span className="block text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                      For the group
                    </span>
                    <span className="type-figure block text-[1.25rem]">{money(s.groupTotal)}</span>
                    <span className="block text-[0.75rem] text-muted">
                      {money(s.nightlyPerRoom)} a room a night
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[0.6875rem] font-semibold uppercase tracking-wide text-muted">
                      Each
                    </span>
                    <span className="type-figure block text-[1.25rem]">{money(option.perPersonTotal)}</span>
                    <span className="block text-[0.75rem] text-muted">
                      {s.taxesIncluded ? 'Taxes and fees in' : 'Before tax'}
                    </span>
                  </span>
                </span>
              </button>

              {option.bookingLink ? (
                <a
                  href={option.bookingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wt-ease flex items-center justify-between gap-2 border-t border-hairline px-4 py-2.5 text-[0.8125rem] font-semibold text-peri-d hover:underline"
                >
                  {hostOf(option.bookingLink)}
                  <ExternalLink size={12} strokeWidth={2.6} />
                </a>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The running total, beside the options rather than pinned below them.
 *
 * It shows what the trip costs now and, under the cursor, what it would cost with the option
 * being considered. That is the whole reason to compare in place: the consequence of a choice is
 * visible before it is made. It sits next to the options because a total 400px away from the
 * thing changing it is not responding to anything you can see.
 */
function RunningTotal({ current, preview }: { current: number; preview: number | null }) {
  const showing = preview ?? current;
  const delta = preview === null ? 0 : preview - current;

  return (
    <div className="mx-auto mb-4 flex w-full max-w-3xl items-center justify-between gap-4 rounded-[14px] border border-hairline bg-paper px-4 py-3">
      <div>
        <Label>Running total</Label>
        <p className="type-figure mt-0.5 text-[1.375rem]">
          <AnimatedMoney value={showing} /> <span className="type-secondary">a head</span>
        </p>
      </div>
      {Math.abs(delta) >= 1 ? (
        <span
          className="rounded-full px-3 py-1.5 text-[0.8125rem] font-bold"
          style={{ background: delta > 0 ? 'var(--peach)' : 'var(--sage)', color: 'var(--ink)' }}
        >
          {delta > 0 ? '+' : '−'}
          {money(Math.abs(delta))} a head
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ bits */

function sourceDetail(source: PriceSource): string {
  return {
    api: 'Quoted for these dates',
    operator: "From the operator's own page, checked on the dates shown",
    authored: 'Part estimate, not yet quoted',
  }[source];
}

/**
 * The two sentences every total owes the reader: which of its figures are ours, and what it
 * leaves out. Said once, under the number, rather than as a caveat on every row.
 */
export function TotalNotes({ quote }: { quote: TripQuote }) {
  const estimates = quote.estimates.map((l) => (l === quote.food.line ? 'food' : l.label.toLowerCase()));
  return (
    <div className="type-body mt-3 flex flex-col gap-1 text-muted">
      <p>
        {estimates.length === 0
          ? 'Every figure here was checked.'
          : estimates.length === 1
            ? `Every figure was checked except ${estimates[0]}, which is our estimate.`
            : `Estimated by us: ${estimates.join(', ')}. Everything else was checked.`}
      </p>
      <p>{NOT_INCLUDED}</p>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}
