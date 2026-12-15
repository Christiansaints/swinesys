import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { loadPrivacyNotice, type PrivacyNoticeDetails } from '@/services/api';

export default function PrivacyNotice() {
  const { user } = useAuth();
  const [details, setDetails] = useState<PrivacyNoticeDetails>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void loadPrivacyNotice(controller.signal).then(setDetails).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  const email = details?.contact;
  const validEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return <main className="mx-auto max-w-3xl space-y-6 px-5 py-10 text-sm leading-relaxed">
    <Link className="text-primary underline" to={user ? '/settings' : '/login'}>
      {user ? 'Back to Settings' : 'Back to sign in'}
    </Link>
    <header className="space-y-2">
      <h1 className="text-3xl font-bold tracking-tight">SwineSys data privacy notice</h1>
      <p>SwineSys processes personal information for the organization operating this installation. This notice describes that processing under the Philippine Data Privacy Act of 2012, Republic Act No. 10173.</p>
    </header>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Information collected and why</h2>
      <p>Account information can include your name, username, email, role, and optional phone number and address. SwineSys stores password hashes, session records, and sign-in rate-limit records to authenticate users, assign access, and protect accounts.</p>
      <p>Farm forms can contain names, contact details, or notes about staff, buyers, and veterinarians. Authorized users enter and use this information to maintain farm, sales, and treatment records. Include only information needed for the task.</p>
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Access, storage, and retention</h2>
      <p>SwineSys stores submitted records on the server. Farm staff and administrators access records according to their permissions. Authorized hosting or technical support providers may process records to operate this installation.</p>
      <p>Sign-in uses cookies and time-limited access credentials. On supported devices, the browser can retain cached farm views and pending drafts. A draft stays on the device until it syncs or is removed. Use a trusted device for farm records.</p>
      {details?.retention ? <p>{details.retention}</p> :
        <p>Ask your farm administrator for the applicable server and backup retention periods. This installation has no published retention schedule in SwineSys.</p>}
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Batch assessment</h2>
      <p>Automated health assessments summarize animal batch measurements. When AI is enabled, the inference service receives dated batch measurements for mortality, feed, and weight. The inference request excludes names, account identifiers, and free-text notes. The scores support farm review and do not determine access, employment, or other decisions about people.</p>
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Your rights and whom to contact</h2>
      <p>Subject to applicable conditions, you may request access or correction, object to processing, and request erasure or blocking or data portability. You may also lodge a complaint with the National Privacy Commission.</p>
      {details?.controller && <p>Personal information controller — {details.controller}</p>}
      <p>{validEmail ? <>For privacy requests, email <a className="text-primary underline" href={'mailto:' + encodeURIComponent(email)}>{email}</a>.</>
        : 'For privacy requests and the operator’s contact details, contact the farm administrator who issued your SwineSys account.'}</p>
      {failed && <p role="status">Installation-specific contact information could not be loaded.</p>}
      <p className="flex flex-wrap gap-x-4 gap-y-2">
        <a className="text-primary underline" href="https://privacy.gov.ph/data-privacy-act/">Data Privacy Act of 2012</a>
        <a className="text-primary underline" href="https://privacy.gov.ph/data-subject-rights/">National Privacy Commission guidance</a>
      </p>
    </section>
  </main>;
}
