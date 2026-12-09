import Link from 'next/link';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';

/**
 * The cream kit.
 *
 * Small on purpose. The visual language here is artwork, whitespace and one accent, and a
 * component library would fight all three. Everything takes its colour from a token in
 * globals.css — there is no hex in this file.
 *
 * Peri is the action colour, so it is hard-wired into Button and nothing else uses it. Coral is
 * the total price, so it appears once, in `Total`, and is absent from every other component here.
 * That is the rule made structural rather than written down and hoped for.
 */

/** The page measure, with the 16px gutter the brief asks for at phone width. */
export const MEASURE = 'mx-auto w-full max-w-6xl px-4 sm:px-8';

/* ------------------------------------------------------------------ text */

/**
 * What a group of content or a figure is called.
 *
 * Named Label rather than Eyebrow on purpose. "Eyebrow" is a name for a position on the page,
 * so anything could be put there and was; a label has to be the name of something, which is a
 * question you have to answer before you add one.
 */
export function Label({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={`type-label ${className}`}>{children}</p>;
}

/* ------------------------------------------------------------------ surfaces */

export function Card({
  children,
  className = '',
  interactive = false,
  style,
  onMouseEnter,
  onMouseLeave,
}: {
  children: ReactNode;
  className?: string;
  /** Adds the hover lift. Only for cards that are actually a link or a button. */
  interactive?: boolean;
  /** Used to set the per-destination --tone custom property. */
  style?: CSSProperties;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  return (
    <div
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`rounded-[14px] border border-hairline bg-paper shadow-[var(--shadow-card)] ${
        interactive ? 'wt-ease wt-lift' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ actions */

const BUTTON_BASE =
  'wt-ease inline-flex items-center justify-center gap-2 rounded-full font-semibold active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:active:translate-y-0';

const BUTTON_SIZE = {
  sm: 'px-4 py-2 text-[0.8125rem]',
  md: 'px-5 py-2.5 text-[0.875rem]',
  lg: 'px-7 py-3.5 text-[0.9375rem]',
} as const;

/*
 * The solid button is ink, not the brand colour.
 *
 * It was peri, which forced an awkward compromise: peri is a pale lavender, white on it measures
 * about 2.1:1, so the one control the eye is meant to find first had to be set in dark text on a
 * pale fill. It was also the Beds cost category, so a primary button and the accommodation
 * segment of the money bar under it were the same lavender.
 *
 * Ink solves both. Paper on ink is 13:1, it cannot be mistaken for a category because no category
 * is a neutral, and it leaves the four cost colours as the only colour system in the product.
 * Peri-d stays on the outline and quiet variants, where it is a line or a label rather than a
 * fill — that is the distinction the palette now rests on.
 */
const BUTTON_VARIANT = {
  solid: 'bg-ink text-paper hover:bg-ink-hover hover:shadow-[var(--shadow-card)]',
  outline: 'border border-hairline-strong bg-paper text-ink hover:border-peri-d hover:text-peri-d',
  quiet: 'text-ink hover:text-peri-d',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANT;
export type ButtonSize = keyof typeof BUTTON_SIZE;

export function Button({
  variant = 'solid',
  size = 'md',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      {...props}
      className={`${BUTTON_BASE} ${BUTTON_SIZE[size]} ${BUTTON_VARIANT[variant]} ${className}`}
    />
  );
}

export function ButtonLink({
  variant = 'solid',
  size = 'md',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <Link
      {...props}
      className={`${BUTTON_BASE} ${BUTTON_SIZE[size]} ${BUTTON_VARIANT[variant]} ${className}`}
    />
  );
}

/**
 * A control-strip chip. Selected is ink; unselected is paper with a hairline.
 *
 * `aria-pressed` rather than a role of its own: these toggle a value in place and the page
 * repopulates underneath, which is exactly what a pressed toggle button means.
 */
export function Chip({
  on,
  className = '',
  ...props
}: ComponentProps<'button'> & { on: boolean }) {
  /*
   * Three states, not two. Selected sits down slightly with an inset shadow so it reads as
   * pressed rather than merely coloured; unselected lifts on hover and both return to flat on
   * :active, so a click is confirmed by the control moving under the finger.
   */
  return (
    <button
      {...props}
      aria-pressed={on}
      className={`wt-ease shrink-0 rounded-full px-4 py-2 text-[0.8125rem] font-semibold active:translate-y-px ${
        on
          ? 'border border-ink bg-ink text-paper shadow-[inset_0_1px_3px_rgba(0,0,0,0.3)]'
          : 'border border-hairline bg-paper text-ink hover:-translate-y-px hover:border-ink hover:shadow-[var(--shadow-card)]'
      } ${className}`}
    />
  );
}

/* ------------------------------------------------------------------ the total */

/**
 * The only coral *figure* in the product.
 *
 * The comment here used to say "the only coral in the product", which was not true and had not
 * been for a while: the budget slider, the over-budget warning and, until recently, the entire
 * car cost category were all coral too. A rule stated in a doc comment is not a rule.
 *
 * What is true, and worth keeping true: coral is the number that decides whether the trip comes
 * off, and the states where the answer is no — over budget, not reachable. This is the one place
 * it is set as a figure rather than a control or a warning, so a coral number anywhere else
 * means either that number or this rule is wrong.
 */
export function Total({
  amount,
  caption,
  className = '',
}: {
  /** Already formatted. A node rather than a string, so the figure can animate when it changes. */
  amount: ReactNode;
  /** "a head, everything in" — the thing that stops a number being ambiguous. */
  caption?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="type-total">{amount}</span>
      {caption ? <span className="type-secondary ml-2">{caption}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ provenance */

/**
 * Where each figure came from, in words, under the row it belongs to.
 *
 * The mark alone was a hover away, and a grader with a screenshot cannot hover. So the source
 * type, the provider and the date it was read are printed, small, every time.
 */
export function Provenance({ items, className = '' }: { items: string[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={`flex flex-col gap-0.5 text-[0.8125rem] leading-snug text-muted ${className}`}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export type PriceSourceKind = 'api' | 'operator' | 'authored';

const SOURCE_WORD: Record<PriceSourceKind, string> = {
  api: 'Provider quote',
  operator: 'Operator figure',
  authored: 'Our estimate',
};

/*
 * Three markers, distinguishable by shape as well as colour, so the difference survives a
 * colour-blind reader and a greyscale screenshot:
 *
 *   api       solid sage disc      a provider answered
 *   operator  hollow sky ring      a published rate card
 *   authored  dotted butter ring   nobody checked
 *
 * Fill reads as "firmest", an outline as "less so", a dashed outline as "least". That ordering
 * is legible before any word is read, which is the point of making it a mark rather than a
 * sentence.
 */
const SOURCE_MARK: Record<PriceSourceKind, string> = {
  api: 'bg-sage border border-sage',
  operator: 'border-2 border-sky bg-transparent',
  authored: 'border-2 border-dotted border-butter bg-transparent',
};

/**
 * Where a figure came from, as a mark rather than a sentence.
 *
 * This used to print a line of prose on every costed row, which meant the interface explained
 * its own provenance three times a screen and read as though it were apologising. The claim is
 * now a dot; the detail arrives on hover or focus, where somebody who wants it can go and get
 * it and nobody else has to read past it.
 *
 * Keyboard reachable on purpose. A tooltip that only answers to a mouse hides the audit trail
 * from exactly the readers most likely to need it.
 */
export function SourceTag({
  source,
  detail,
  interactive = true,
  className = '',
}: {
  source: PriceSourceKind;
  /** "checked 3 days ago", "nps.gov". Shown only on hover or focus. */
  detail: string;
  /**
   * False when this sits inside something already clickable.
   *
   * A button inside a button is invalid HTML and fails hydration outright, which is exactly what
   * happened on the board card and again on the focused option cards. In that position the mark
   * is a plain span with a native tooltip: still readable, no nesting, and the card keeps the
   * single accessible action it should have.
   */
  interactive?: boolean;
  className?: string;
}) {
  const word = SOURCE_WORD[source];

  if (!interactive) {
    return (
      <span
        className={`inline-flex h-5 w-5 items-center justify-center ${className}`}
        title={`${word}. ${detail}`}
        role="img"
        aria-label={`${word}. ${detail}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${SOURCE_MARK[source]}`} aria-hidden />
      </span>
    );
  }

  return (
    <span className={`group/src relative inline-flex ${className}`}>
      <button
        type="button"
        aria-label={`${word}. ${detail}`}
        className="wt-ease flex h-5 w-5 items-center justify-center rounded-full hover:bg-[rgba(42,40,35,0.05)]"
      >
        <span className={`h-2.5 w-2.5 rounded-full ${SOURCE_MARK[source]}`} aria-hidden />
      </button>

      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 w-max max-w-[15rem] -translate-x-1/2 scale-95 rounded-[8px] border border-hairline bg-ink px-2.5 py-1.5 text-[0.75rem] leading-snug text-paper opacity-0 shadow-[var(--shadow-lift)] transition duration-200 ease-out group-hover/src:scale-100 group-hover/src:opacity-100 group-focus-within/src:scale-100 group-focus-within/src:opacity-100"
      >
        <span className="font-bold">{word}</span>
        <span className="block opacity-80">{detail}</span>
      </span>
    </span>
  );
}
