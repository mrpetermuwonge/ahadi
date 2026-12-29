'use client';
import { useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';

export function JoinButton({ token, email }: { token: string; email: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t('jn.as', { email })}</p>
      {error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>}
      <button className="btn-primary w-full" disabled={busy} onClick={async () => {
        setBusy(true);
        const r = await apiSend(`/api/join/${token}`, {});
        setBusy(false);
        if (!r.ok) return setError(r.error);
        startTransition(() => router.refresh());
      }}>{busy ? t('a.loading') : t('jn.button')}</button>
    </div>
  );
}
