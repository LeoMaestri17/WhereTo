import { ImageResponse } from 'next/og';
import { DESTINATIONS, DESTINATIONS_BY_SLUG } from '@/lib/trip/catalogue';
import { headline } from '@/lib/trip/headline';
import { SITE } from '@/lib/site';

/**
 * The share preview for a trip: the destination's photograph and the one number that matters,
 * "$376 each with 4". Built at deploy time from the same committed quotes the page uses, so the
 * preview and the page cannot disagree. Applies to the trip and its summary, which is the page
 * people actually send.
 */

export const alt = 'What a weekend costs, split per head';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export function generateStaticParams() {
  return DESTINATIONS.map((d) => ({ slug: d.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dest = DESTINATIONS_BY_SLUG[slug];
  const h = dest ? headline(dest) : null;
  // The renderer reads JPEG and PNG, not the WebP Unsplash serves by default.
  const photo = dest?.photo?.url ? `${dest.photo.url.split('?')[0]}?fm=jpg&w=1200&h=630&fit=crop&q=80` : null;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#2a2823' }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" width={1200} height={630} style={{ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, objectFit: 'cover' }} />
        ) : null}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            display: 'flex',
            backgroundImage: 'linear-gradient(to top, rgba(42,40,35,0.92) 0%, rgba(42,40,35,0.55) 45%, rgba(42,40,35,0) 80%)',
          }}
        />
        <div style={{ position: 'absolute', left: 64, right: 64, bottom: 56, display: 'flex', flexDirection: 'column', color: '#f8f2e6' }}>
          <div style={{ fontSize: 30, opacity: 0.85 }}>A weekend from Los Angeles</div>
          <div style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.05, marginTop: 6 }}>{dest?.name ?? SITE.name}</div>
          {h && h.perPerson !== null ? (
            <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 18 }}>
              <div style={{ fontSize: 72, fontWeight: 700, color: '#f29b7c' }}>{`$${h.perPerson} each`}</div>
              <div style={{ fontSize: 44, marginLeft: 18 }}>{`with ${h.partySize}`}</div>
            </div>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 22, fontSize: 26, opacity: 0.8 }}>
            <div>{`All in: travel, beds, car, fuel, entry, food. ${h?.window.label ?? ''}`}</div>
            <div style={{ fontWeight: 700 }}>{SITE.name}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
