import { AccountNav } from '@/components/AccountNav';
import { Logo } from '@/components/Brand';
import { BackLink } from '@/components/BackLink';
import { getT } from '@/i18n/server';
import { paymentsOn } from '@/lib/payments';
import { CONTACT } from '@/lib/contact';

export const metadata = { title: 'Privacy policy' };

/**
 * Plain-language privacy policy draft aligned with Uganda's Data Protection and Privacy Act, 2019.
 * Legal text is in English for now; have it reviewed by a lawyer and translated before launch.
 */
export default async function Privacy() {
  const { t } = (await getT());
  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="flex items-center justify-between min-h-[40px]"><Logo /><AccountNav /></div>
      <div className="mt-2"><BackLink fallback="/" /></div>
      <article className="card p-6 mt-4 space-y-4 leading-relaxed">
        <h1 className="text-2xl font-bold">{t('legal.privacy')}</h1>
        <p><b>What we collect.</b> For organizers: email address, name, WhatsApp number, event details and any documents you upload for verification. For pledgers: name, phone number, pledge amounts, payments and optional messages. We collect only what is needed to record pledges, take payments and stay in touch about them.</p>
        <p><b>Why.</b> To run your event ledger, tell you about your pledge and remind you of it, prevent fraud and meet legal obligations. We never sell personal data.</p>
        {!paymentsOn() && <p><b>Online payment is not switched on yet.</b> For now you give your contribution directly to the organizer or treasurer, who records it in Ahadi. Ahadi does not hold or move that money. The part below about payments applies once online payment is available.</p>}
        <p><b>Payments.</b> Card numbers are entered on the payment provider’s secure page and never reach Ahadi. Money is held by a licensed payment provider and paid out only to a mobile money number that Ahadi has checked with the organizer.</p>
        <p><b>Who sees what.</b> Organizers and their treasurers see the names, phone numbers and amounts of people who pledged to their event. <b>They may message or call you from their own WhatsApp or phone</b>, for example to confirm your pledge, thank you or remind you. Ahadi records who marked a message as sent and when. The public sees only totals, and names only if the organizer makes the list public and the pledger did not choose to stay anonymous. Medical and funeral details are shown only as the organizer chooses.</p>
        <p><b>Your rights.</b> You can ask Ahadi for a copy of your data, or to delete it, at any time (see Contact). If you do not want reminders, answer STOP to the organizer and they stop. If someone used your number for a pledge you did not make, tap “This is not me” on the link you receive and the pledge no longer counts. Amounts stay in the organizer’s ledger without your identity, because financial records must be kept.</p>
        <p><b>On your phone.</b> Your pledges can be kept on the phone you used, for 90 days, so that you can open them again. You can remove them under “My pledges”. Your private link opens your pledge, so do not share it.</p>
        <p><b>Security.</b> Data is encrypted in transit, organizer passwords are stored only in a scrambled form that cannot be read back, access is limited by role, and every money action is logged.</p>
        <p><b>Contact.</b> Questions or requests: contact the Ahadi data protection officer at {CONTACT.email}, call {CONTACT.phone}, or use the contact form on the <a className="underline" href="/help#contact">Help page</a>.</p>
      </article>
    </div>
  );
}
