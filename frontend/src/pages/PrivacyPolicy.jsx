import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowLeft } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="h-full overflow-y-auto bg-slate-50 text-slate-800 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Privacy Policy</h1>
              <p className="text-sm text-slate-500">NKD CRM (com.radhixtechnologies.nkdcrm)</p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Login
          </Link>
        </div>

        <p className="text-xs text-slate-500 mb-6">Last updated: December 26, 2026</p>

        <div className="space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">1. Overview</h2>
            <p>
              NKD CRM is an enterprise workforce, attendance, Daily Progress Report (DPR), site operations,
              and HR management application operated for NKD Power Solutions and developed by Radhix Technologies.
              This Privacy Policy explains how we collect, use, store, and protect information when you use the
              NKD CRM mobile application and web portal.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">2. Information We Collect</h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Personal &amp; Employee Information:</strong> Name, email address, phone number, residential
                address, employee ID, and employment details used for account authentication, HR records, leave
                management, and payroll processing.
              </li>
              <li>
                <strong>Location Data (Approximate &amp; Precise):</strong> Collected strictly in the foreground when
                you actively perform a GPS geofence attendance check-in or check-out. We do not track your location
                in the background and do not share location data with third-party advertising networks.
              </li>
              <li>
                <strong>Photos, Camera &amp; Documents:</strong> Files and images you intentionally upload, such as
                KYC documents, site DPR photos, and site expense receipts/bills.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">3. How We Use Your Information</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Verify site attendance and geofence compliance during check-in/check-out.</li>
              <li>Manage employee profiles, leave requests, payroll, and site operations (DPR, expenses, assets).</li>
              <li>Maintain account security, audit logs, and role-based access control.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">4. Data Sharing &amp; Security</h2>
            <p>
              We do not sell or rent user data to third parties, and we do not use third-party advertising SDKs.
              All communication between the NKD CRM app and our servers is encrypted in transit using HTTPS/TLS.
              Access to employee and operational data is restricted to authorized HR and management personnel.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">5. Data Retention &amp; Account Deletion</h2>
            <p>
              We retain account data for as long as your account is active or as required for statutory HR, payroll,
              and tax compliance. You may request deletion of your account and personal data at any time via our{' '}
              <Link to="/delete-account" className="text-blue-600 underline hover:text-blue-700">
                Account Deletion Request page
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900 mb-2">6. Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy or your personal data, please contact your HR
              administrator or reach out to NKD Power Solutions / Radhix Technologies via{' '}
              <a
                href="mailto:support@nkdpowersolutions.in"
                className="text-blue-600 underline hover:text-blue-700"
              >
                support@nkdpowersolutions.in
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
