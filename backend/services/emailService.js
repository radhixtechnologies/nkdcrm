const nodemailer = require('nodemailer');

class EmailService {
    constructor() {
        this.transporter = null;
        this.initTransporter();
    }

    initTransporter() {
        const host = process.env.SMTP_HOST;
        const port = parseInt(process.env.SMTP_PORT || '587', 10);
        const user = process.env.SMTP_USER;
        const pass = process.env.SMTP_PASS;

        if (host && user && pass) {
            this.transporter = nodemailer.createTransport({
                host,
                port,
                secure: port === 465,
                auth: { user, pass }
            });
            console.log('📧 SMTP Email Transporter initialized for:', host);
        } else {
            console.log('📧 SMTP credentials not found in .env; emailService operating in Smart Simulated Dispatch mode');
        }
    }

    async sendAppointmentLetterEmail(offer, pdfBuffer) {
        const recipientEmail = offer.candidate_email;
        const candidateName = offer.candidate_name;
        const designation = offer.designation;
        const offerCode = offer.offer_code;
        const companyName = 'NKD Power Solutions Pvt Ltd';

        const subject = `Offer & Appointment Letter: ${designation} - ${companyName} (${offerCode})`;

        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
                <div style="background-color: #1e3a8a; color: white; padding: 16px; border-radius: 6px; text-align: center;">
                    <h2 style="margin: 0; font-size: 20px;">${companyName}</h2>
                    <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Official Appointment & Offer Notification</p>
                </div>
                <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
                    <p>Dear <strong>${candidateName}</strong>,</p>
                    <p>Congratulations! We are delighted to formally offer you the position of <strong>${designation}</strong> in the <strong>${offer.department || 'Operations'}</strong> team at ${companyName}.</p>
                    
                    <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
                        <p style="margin: 4px 0;"><strong>Offer Reference:</strong> ${offerCode}</p>
                        <p style="margin: 4px 0;"><strong>Offered Annual CTC:</strong> ₹${Number(offer.offered_ctc || 0).toLocaleString('en-IN')}</p>
                        <p style="margin: 4px 0;"><strong>Date of Joining:</strong> ${offer.joining_date ? new Date(offer.joining_date).toLocaleDateString('en-IN') : 'Immediately'}</p>
                        <p style="margin: 4px 0;"><strong>Deployment Site:</strong> ${offer.site_name || 'Assigned Client Site'}</p>
                    </div>

                    <p>Your detailed appointment letter with salary components, statutory benefits (PF, ESIC), and service terms is attached as a PDF with this email.</p>
                    <p>Please review and confirm your acceptance to complete your onboarding.</p>
                    
                    <p style="margin-top: 24px;">Warm Regards,<br/>
                    <strong>HR Operations Team</strong><br/>
                    ${companyName}</p>
                </div>
                <div style="font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px;">
                    This is an automated communication generated via NKD CRM.
                </div>
            </div>
        `;

        if (this.transporter && recipientEmail) {
            try {
                const info = await this.transporter.sendMail({
                    from: `"NKD HR Team" <${process.env.SMTP_FROM || process.env.SMTP_USER || 'hr@nkdpowersolutions.com'}>`,
                    to: recipientEmail,
                    subject,
                    html,
                    attachments: pdfBuffer ? [{
                        filename: `Appointment_Letter_${offerCode}.pdf`,
                        content: pdfBuffer,
                        contentType: 'application/pdf'
                    }] : []
                });
                return {
                    success: true,
                    mode: 'SMTP_DISPATCHED',
                    messageId: info.messageId,
                    recipient: recipientEmail,
                    dispatchedAt: new Date().toISOString()
                };
            } catch (err) {
                console.error('SMTP send error, falling back to simulated dispatch:', err.message);
            }
        }

        return {
            success: true,
            mode: 'SIMULATED_DISPATCH',
            recipient: recipientEmail || 'candidate@example.com',
            subject,
            dispatchedAt: new Date().toISOString(),
            note: 'Simulated dispatch recorded (configure SMTP_HOST, SMTP_USER, SMTP_PASS in backend .env for real email delivery).'
        };
    }

    async sendGenericEmail({ to, subject, html, text = '' }) {
        const recipientEmail = String(to || '').trim();
        if (!recipientEmail) {
            return { success: false, mode: 'NO_RECIPIENT', note: 'Missing recipient email' };
        }

        if (this.transporter) {
            try {
                const info = await this.transporter.sendMail({
                    from: `"NKD Power Solutions CRM" <${process.env.SMTP_FROM || process.env.SMTP_USER || 'hr@nkdpowersolutions.com'}>`,
                    to: recipientEmail,
                    subject,
                    html,
                    text: text || undefined
                });
                return {
                    success: true,
                    mode: 'SMTP_DISPATCHED',
                    messageId: info.messageId,
                    recipient: recipientEmail,
                    dispatchedAt: new Date().toISOString()
                };
            } catch (err) {
                console.error('SMTP generic send error:', err.message);
            }
        }

        return {
            success: true,
            mode: 'SIMULATED_DISPATCH',
            recipient: recipientEmail,
            subject,
            dispatchedAt: new Date().toISOString(),
            note: 'SMTP credentials not configured in backend .env.'
        };
    }

    async sendOtpEmail({ to, otp, purposeLabel = 'Account Verification', expiresMinutes = 10, recipientName = 'User' }) {
        const safeName = recipientName || 'Team Member';
        const subject = `${otp} is your NKD CRM ${purposeLabel} OTP`;
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <div style="background: #0f172a; color: #fff; padding: 16px 20px; border-radius: 8px; text-align: center;">
                    <h2 style="margin: 0; font-size: 18px;">NKD Power Solutions CRM</h2>
                    <p style="margin: 4px 0 0 0; font-size: 12px; color: #94a3b8;">${purposeLabel}</p>
                </div>
                <div style="padding: 20px 4px; color: #334155; line-height: 1.6;">
                    <p>Hello <strong>${safeName}</strong>,</p>
                    <p>Use the one-time verification code below to complete <strong>${purposeLabel}</strong>:</p>
                    <div style="background: #f1f5f9; border: 1px dashed #2563eb; border-radius: 10px; padding: 16px; text-align: center; margin: 18px 0;">
                        <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 8px; color: #0f172a;">${otp}</span>
                    </div>
                    <p style="font-size: 12px; color: #64748b;">This OTP is valid for <strong>${expiresMinutes} minutes</strong>. Never share this code with anyone.</p>
                </div>
            </div>
        `;
        return this.sendGenericEmail({ to, subject, html, text: `Your NKD CRM ${purposeLabel} OTP is ${otp}. Valid for ${expiresMinutes} minutes.` });
    }

    async sendSetPasswordInviteEmail({ to, fullName = 'Employee', employeeCode = '', inviteUrl, expiresHours = 48 }) {
        const subject = `Set Your NKD CRM Password — Account Onboarding`;
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <div style="background: #0f172a; color: #fff; padding: 16px 20px; border-radius: 8px;">
                    <h2 style="margin: 0; font-size: 18px;">Welcome to NKD Power Solutions CRM</h2>
                </div>
                <div style="padding: 20px 4px; color: #334155; line-height: 1.6;">
                    <p>Hello <strong>${fullName}</strong>${employeeCode ? ` (${employeeCode})` : ''},</p>
                    <p>Your CRM portal account has been created. For security, please set your own private password using the secure link below:</p>
                    <p style="margin: 20px 0;">
                        <a href="${inviteUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 22px; border-radius: 8px;">
                            Set My Password
                        </a>
                    </p>
                    <p style="font-size: 12px; color: #64748b;">If the button doesn't work, copy this link: ${inviteUrl}<br/>Link expires in ${expiresHours} hours.</p>
                </div>
            </div>
        `;
        return this.sendGenericEmail({ to, subject, html, text: `Set your NKD CRM password here: ${inviteUrl}` });
    }

    async sendRegistrationDecisionEmail({ to, fullName = 'Employee', decision = 'APPROVED', employeeCode = '', reason = '' }) {
        const isApproved = String(decision).toUpperCase() === 'APPROVED';
        const subject = isApproved
            ? `NKD CRM Registration Approved — Employee ID ${employeeCode}`
            : `NKD CRM Registration Update`;
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <div style="background: ${isApproved ? '#065f46' : '#9f1239'}; color: #fff; padding: 16px 20px; border-radius: 8px;">
                    <h2 style="margin: 0; font-size: 18px;">NKD Power Solutions CRM</h2>
                </div>
                <div style="padding: 20px 4px; color: #334155; line-height: 1.6;">
                    <p>Hello <strong>${fullName}</strong>,</p>
                    ${isApproved
                        ? `<p>Your self-registration has been <strong>approved</strong> by the Administrator.</p>
                           <p><strong>Assigned Employee ID:</strong> ${employeeCode}</p>
                           <p>You can now sign in to NKD CRM using your verified Email ID or Mobile Number.</p>`
                        : `<p>Your self-registration request was not approved.${reason ? ` Reason: <em>${reason}</em>` : ''}</p>
                           <p>Please contact HR / Super Admin for clarification.</p>`}
                </div>
            </div>
        `;
        return this.sendGenericEmail({ to, subject, html });
    }
}

module.exports = new EmailService();
