import QRCode from 'qrcode';
import { getDb } from '@/lib/db';
import { pageAccess } from '@/lib/pageAccess';
import { requireUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { APP_URL } from '@/lib/config';
import { Alert } from '@/components/Ui';
import { ShareOptions } from '@/components/ShareEvent';
import { ShareConfetti } from './ShareConfetti';
import { EVENT_TYPES, isSombre, type EventType } from '@/lib/eventTypes';
import { formatDate } from '@/lib/time';
import { PledgeCard } from './PledgeCard';

export default async function SharePage({ params: __p, searchParams: __sp }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const params = await __p;
  const searchParams = await __sp;
  const user = await requireUser();
  const { event: e } = await pageAccess(await getDb(), params.id, user, 'event.share');
  const { t } = (await getT());
  const link = `${APP_URL()}/e/${e.slug}`;
  const isNew = searchParams.new === '1';
  // The QR code lives only on the pledge card picture.
  const cardQr = await QRCode.toString(link, { type: 'svg', margin: 0, width: 600, color: { dark: '#0D5C54', light: '#FFFFFF' } });
  const details = (e.details ?? {}) as Record<string, string>;
  const [owner] = await (await getDb()).query('SELECT name FROM users WHERE id=$1', [e.created_by]);
  const ownerName: string = (owner?.name ?? '').trim();
  const tone = EVENT_TYPES[e.type as EventType]?.tone ?? 'neutral';
  const invite = isSombre(e.type as EventType) ? t('card.inviteSombre') : tone === 'neutral' ? t('card.inviteSupport') : t('card.invite');
  const place = details.venue || details.hospital || details.burialPlace || details.institution || '';
  return (
    <div className="space-y-4">
      {isNew && (
        <>
          <ShareConfetti fire={EVENT_TYPES[e.type as EventType].confetti} />
          <Alert kind="ok">{t('wiz.created')}</Alert>
        </>
      )}
      <section className="card p-5">
        <h2 className="text-lg font-bold">{t('share.title')}</h2>
        <ShareOptions slug={e.slug} title={e.title} link={link} withQr={false} />
      </section>
      <PledgeCard
        title={e.title}
        invite={invite}
        organiser={ownerName ? t('card.by', { name: ownerName }) : ''}
        verifiedLabel={e.verified ? t('ev.verified') : ''}
        dateText={e.event_date ? formatDate(e.event_date) : ''}
        place={place}
        coverUrl={e.cover_file_id ? `/api/files/${e.cover_file_id}` : null}
        qrSvg={cardQr}
        link={link}
        sombre={isSombre(e.type as EventType)}
        fileName={`ahadi-${e.slug}.png`}
        shareText={t('share.waText', { title: e.title, link })}
        labels={{
          heading: t('card.heading'), hint: t('card.hint'), scan: t('card.scan'), orOpen: t('card.orOpen'),
          pay: t('card.pay'), tagline: t('card.tagline'), share: t('card.share'), download: t('card.download'),
          saved: t('card.saved'), preparing: t('card.preparing'),
        }}
      />
    </div>
  );
}
