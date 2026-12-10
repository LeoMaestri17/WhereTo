import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Summary } from '@/components/trip/Summary';
import type { Metadata } from 'next';
import { DESTINATIONS, DESTINATIONS_BY_SLUG } from '@/lib/trip/catalogue';
import { SITE } from '@/lib/site';
import { headlineDescription, headlineTitle } from '@/lib/trip/headline';

/**
 * The locked trip, and the thing you send to people.
 *
 * Wrapped in Suspense because the summary reads the shared trip out of the query string with
 * `useSearchParams`, which opts the subtree into client rendering; without a boundary that would
 * fail the static build of a route we want prerendered.
 */

export function generateStaticParams() {
  return DESTINATIONS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const dest = DESTINATIONS_BY_SLUG[slug];
  if (!dest) return { title: SITE.name };
  const title = headlineTitle(dest);
  const description = headlineDescription(dest);
  return {
    title,
    description,
    alternates: { canonical: `/trip/${slug}/summary` },
    /* The trip's share image, named outright: a child segment that sets its own openGraph
       replaces the parent's, image included, and this is the page people send. */
    openGraph: {
      title,
      description,
      url: `/trip/${slug}/summary`,
      siteName: SITE.name,
      type: 'website',
      images: [{ url: `/trip/${slug}/opengraph-image`, width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [`/trip/${slug}/opengraph-image`] },
  };
}

export default async function SummaryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!DESTINATIONS_BY_SLUG[slug]) notFound();
  return (
    <Suspense>
      <Summary slug={slug} />
    </Suspense>
  );
}
