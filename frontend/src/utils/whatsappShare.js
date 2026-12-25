const formatInr = (val) =>
    `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const sanitizePhone = (raw) => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 12 && digits.startsWith('91')) return digits;
    if (digits.length >= 10) return digits;
    return '';
};

export const openWhatsAppMessage = (message, phone = '') => {
    const targetPhone = sanitizePhone(phone);
    const encoded = encodeURIComponent(String(message || '').trim());
    const url = targetPhone
        ? `https://wa.me/${targetPhone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
};

export const shareInvoiceOnWhatsApp = (inv) => {
    if (!inv) return;
    const netReceivable = Math.max(0, (Number(inv.total_amount) || 0) - (Number(inv.tds_amount) || 0));
    const received = Number(inv.received_in_bank) || 0;
    const balanceDue = Math.max(0, netReceivable - received);
    const clientName = inv.client_name || inv.company_name || 'Valued Client';
    const siteLine = inv.site_name ? `Site: ${inv.site_name}\n` : '';
    const dueLine = inv.due_date ? `Due Date: ${String(inv.due_date).slice(0, 10)}\n` : '';

    const msg =
        `*NKD POWER SOLUTIONS PVT. LTD.*\n` +
        `Invoice Summary & Payment Update\n\n` +
        `Dear ${clientName},\n` +
        `Invoice No: *${inv.invoice_number || `INV-${inv.invoice_id}`}*\n` +
        siteLine +
        `Gross Amount: ${formatInr(inv.total_amount)}\n` +
        `TDS Deducted: ${formatInr(inv.tds_amount)}\n` +
        `Net Receivable: ${formatInr(netReceivable)}\n` +
        `Received: ${formatInr(received)}\n` +
        `*Balance Due: ${formatInr(balanceDue)}*\n` +
        dueLine +
        `\nPlease share payment confirmation / UTR once processed.\n` +
        `Portal: https://nkdpowersolutions.in`;

    openWhatsAppMessage(msg, inv.client_phone || inv.phone || '');
};

export const shareDprOnWhatsApp = (dpr) => {
    if (!dpr) return;
    const dprDate = dpr.dpr_date ? String(dpr.dpr_date).slice(0, 10) : 'Today';
    const msg =
        `*NKD POWER SOLUTIONS — DAILY PROGRESS REPORT*\n` +
        `Report No: *${dpr.report_no || `DPR-${dpr.dpr_id}`}*\n` +
        `Site: *${dpr.site_name || 'Project Site'}*\n` +
        (dpr.end_client ? `Client: ${dpr.end_client}\n` : '') +
        `Date: ${dprDate}\n` +
        `Status: ${dpr.approval_status || 'APPROVED'}\n` +
        (dpr.work_done_summary ? `\nWork Highlight:\n${String(dpr.work_done_summary).slice(0, 300)}\n` : '') +
        `\nView full PDF & photos in NKD CRM: https://nkdpowersolutions.in/dpr`;

    openWhatsAppMessage(msg);
};
