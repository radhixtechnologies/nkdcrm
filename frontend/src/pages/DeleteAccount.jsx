import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ArrowLeft, CheckCircle2 } from 'lucide-react';

export default function DeleteAccount() {
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 text-slate-800 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-10">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-50 text-red-600">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Account Deletion Request</h1>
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

        <div className="space-y-4 text-sm text-slate-700 mb-6">
          <p>
            Users of <strong>NKD CRM</strong> can request permanent deletion of their app account and associated
            personal profile data.
          </p>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <p className="font-semibold text-slate-900">What happens when you request deletion:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Your login credentials, active sessions, and app access are deactivated and removed.</li>
              <li>Personal contact details and uploaded KYC documents are deleted within 7–14 business days.</li>
              <li>
                Certain statutory payroll, tax, or attendance audit records may be retained only where required by
                applicable Indian labor and tax laws.
              </li>
            </ul>
          </div>
        </div>

        {submitted ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-sm text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-emerald-800">
              <CheckCircle2 className="w-5 h-5" />
              Deletion Request Recorded
            </div>
            <p>
              To complete verification, please also send a confirmation email from{' '}
              <strong>{email}</strong> to{' '}
              <a
                href={`mailto:support@nkdpowersolutions.in?subject=Account%20Deletion%20Request%20(${encodeURIComponent(
                  email
                )})&body=Registered%20Email:%20${encodeURIComponent(
                  email
                )}%0AEmployee%20ID:%20${encodeURIComponent(
                  employeeId || 'N/A'
                )}%0AReason:%20${encodeURIComponent(reason || 'N/A')}`}
                className="underline font-medium"
              >
                support@nkdpowersolutions.in
              </a>{' '}
              or contact your HR / Super Admin. Requests are processed within 7–14 business days.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Registered Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Employee ID (Optional)
              </label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="e.g. NKD-102"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Reason for Deletion (Optional)
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional details..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              Submit Account Deletion Request
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <span>NKD Power Solutions / Radhix Technologies</span>
          <Link to="/privacy-policy" className="text-blue-600 hover:underline">
            View Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
