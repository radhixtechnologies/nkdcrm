import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import aiService from '../../services/aiService';
import { useAuth } from '../../context/AuthContext';

const currency = n=>Number(n||0).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
export default function BusinessPulse({stats,trend}) {
    const { hasPermission } = useAuth();
    const [focus,setFocus] = useState(null);
    const [brief,setBrief] = useState('');
    const [busy,setBusy] = useState(false);
    const [source,setSource] = useState('');
    if (!stats) return <div className="shimmer-skeleton h-32" aria-label="Waiting for dashboard data"/>;
    const rate=Math.min(100,Math.max(0,Number(stats.attendanceRate)||0));
    const financial = hasPermission('INVOICES','can_view') && stats.invoiceStats;
    const workforce=hasPermission('ATTENDANCE','can_view');
    const pending = Number(stats.pendingLeaves||0)+Number(stats.pendingClaims||0);
    const facts = [
        workforce && (stats.presentToday+' of '+stats.totalEmployees+' employees present today ('+rate+'%).'),
        hasPermission('LEAVES','can_view') && (pending+' pending leave and claim approvals.'),
        financial && (currency(financial.pending_amount)+' outstanding, including '+currency(financial.overdue_amount)+' overdue.')
    ].filter(Boolean).join(' ');
    const peak=Math.max(1,...trend.flatMap(m=>[+m.billed,+m.expenses]));
    const current = trend[focus ?? trend.length-1];
    async function summarise() {
        setBusy(true);
        try {
            const res=await aiService.chat('Summarise these business metrics in two short sentences. Suggest one priority. Use only these facts, no other figures. '+facts);
            if(res.data?.data?.category!=='LIVE_AI') throw Error();
            setBrief(res.data.data.reply);
            setSource('AI summary');
        } catch {
            setBrief(facts);
            setSource('Dashboard summary · AI unavailable');
        } finally { setBusy(false); }
    }
    return <div className="pulse-grid">
        <section className="enterprise-card pulse-card">
            <div className="flex gap-4 items-center">
                {workforce && <svg viewBox="0 0 100 100" width="96" className="shrink-0" role="img" aria-label={rate+'% attendance'}>
                    <circle cx="50" cy="50" r="40" stroke="currentColor" opacity=".08" strokeWidth="9" fill="none"/>
                    <circle className="rate-ring" cx="50" cy="50" r="40" stroke="var(--accent)" strokeWidth="9" fill="none"
                        pathLength="100" strokeDasharray="100" strokeDashoffset={100-rate} strokeLinecap="round" transform="rotate(-90 50 50)"/>
                    <text x="50" y="56" textAnchor="middle" fontWeight="700" fontSize="19" fill="currentColor">{rate}%</text>
                </svg>}
                <div><h3>Daily briefing</h3><p>{facts || 'No metrics available for this role.'}</p></div>
            </div>
            {facts && <details><summary><Sparkles size={15}/> Business insights</summary>
                <p>Generate a summary using the configured AI service. Only the totals above are sent.</p>
                <button type="button" className="studio-primary" disabled={busy} onClick={summarise}>{busy?'Preparing...':'Generate summary'}</button>
                {brief && <p role="status"><strong>{source}</strong><br/>{brief}</p>}
            </details>}
        </section>
        {current && <section className="enterprise-card pulse-card">
            <h3>Billing and settled site expenses</h3>
            <p aria-live="polite">{current.label} · <span className="series-marker" /> Billed {currency(current.billed)} · <span className="series-marker settled" /> Settled {currency(current.expenses)}</p>
            <div className="pulse-bars">{trend.map((m,i)=>
                <button type="button" key={m.label} aria-label={m.label+' billed '+currency(m.billed)+' settled '+currency(m.expenses)}
                    aria-pressed={m===current} onMouseEnter={()=>setFocus(i)} onClick={()=>setFocus(i)} onFocus={()=>setFocus(i)}>
                    <span><i style={{height:(100*m.billed/peak)+'%'}}/><i style={{height:(100*m.expenses/peak)+'%'}}/></span>
                    {m.label.split(' ')[0]}
                </button>)}</div>
        </section>}
    </div>;
}
