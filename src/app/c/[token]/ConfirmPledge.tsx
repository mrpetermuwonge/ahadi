'use client';
import { useState } from 'react';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';

export function ConfirmPledge({ token, confirmed, pledgeToken }: { token: string; confirmed: boolean; pledgeToken: string | null }) {
  const { t } = useT();
  const [state, setState] = useState<'ask' | 'yes' | 'no'>(confirmed ? 'yes' : 'ask');
  const [link, setLink] = useState(pledgeToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(yes: boolean) {
    if (!yes && !window.confirm(t('cf.noConfirm'))) return;
    setBusy(true);
    setError(null);
    const r = await apiSend<{ state: string; pledgeToken: string | null }>(`/api/c/${token}`, { yes });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setLink(r.data.pledgeToken);
    setState(r.data.state === 'confirmed' ? 'yes' : 'no');
  }

  if (state === 'no') return <Alert kind="info">{t('cf.noDone')}</Alert>;
  return (
    <div className="space-y-3" aria-live="polite">
      {state === 'yes' ? (
        <>
          <Alert kind="ok">{t('cf.yesDone')}</Alert>
          {link && <a className="btn-accent w-full" href={`/p/${link}`}>{t('cf.open')}</a>}
        </>
      ) : (
        <>
          <button className="btn-primary w-full text-lg" disabled={busy} onClick={() => answer(true)}>{busy ? t('a.loading') : t('cf.yes')}</button>
          <button className="btn-outline w-full" disabled={busy} onClick={() => answer(false)}>{t('cf.no')}</button>
        </>
      )}
      {error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>}
    </div>
  );
}
