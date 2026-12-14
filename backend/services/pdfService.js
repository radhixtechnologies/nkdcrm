const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const numberToWords = (num) => {
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const n = Math.floor(Math.abs(Number(num) || 0));
    if (n === 0) return 'Zero';

    function inWords(n) {
        if (n < 20) return a[n];
        if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? '-' + a[n % 10] : '');
        if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + inWords(n % 100) : '');
        if (n < 100000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '');
        if (n < 10000000) return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '');
        return inWords(Math.floor(n / 10000000)) + ' Crore';
    }

    return inWords(n);
};

class PDFService {
    generatePayslip(payroll, employee, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 40, size: 'A4' });

                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename=Payslip_${employee.employee_code || 'EMP'}_${payroll.month}_${payroll.year}.pdf`);

                doc.pipe(res);

                // --- HEADER ---
                doc.fontSize(16).font('Helvetica-Bold').fillColor('#0f172a').text('NKD POWER SOLUTIONS PVT LTD', { align: 'center' });
                doc.fontSize(8.5).font('Helvetica').fillColor('#475569').text('Corporate Office: Sector 62, Noida, Uttar Pradesh - 201301 | Navi Mumbai Operations', { align: 'center' });
                doc.text('CIN: U74999UP2020PTC123456 | GSTIN: 09AAACN1234F1Z5 | hr@nkdpowersolutions.com', { align: 'center' });
                doc.moveDown(0.5);

                doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').lineWidth(1).stroke();
                doc.moveDown(0.6);

                doc.fontSize(13).font('Helvetica-Bold').fillColor('#1e293b').text('SALARY PAYSLIP', { align: 'center' });
                doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0284c7').text(`FOR THE MONTH OF: ${String(this.getMonthName(payroll.month)).toUpperCase()} ${payroll.year}`, { align: 'center' });
                doc.moveDown(0.8);

                // --- EMPLOYEE DETAILS BOX ---
                const boxTop = doc.y;
                doc.roundedRect(40, boxTop, 515, 96, 4).strokeColor('#cbd5e1').lineWidth(0.75).stroke();
                doc.rect(40, boxTop, 515, 18).fill('#f8fafc');
                doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8.5).text('EMPLOYEE CONFIDENTIAL DETAILS', 50, boxTop + 5);

                const leftX = 50;
                const rightX = 310;
                let y = boxTop + 24;

                const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || 'Employee';
                const dojText = employee.date_of_joining
                    ? new Date(employee.date_of_joining).toLocaleDateString('en-IN')
                    : 'N/A';
                const categoryStr = String(employee.category || employee.employment_type || 'Staff').toUpperCase();

                doc.fontSize(8.5).fillColor('#1e293b');
                doc.font('Helvetica-Bold').text('Employee Name: ', leftX, y, { continued: true }).font('Helvetica').text(fullName);
                doc.font('Helvetica-Bold').text('Date of Joining: ', rightX, y, { continued: true }).font('Helvetica').text(dojText);
                y += 14;

                doc.font('Helvetica-Bold').text('Employee Code: ', leftX, y, { continued: true }).font('Helvetica').text(employee.employee_code || 'N/A');
                doc.font('Helvetica-Bold').text('Designation: ', rightX, y, { continued: true }).font('Helvetica').text(employee.designation || 'N/A');
                y += 14;

                doc.font('Helvetica-Bold').text('Department: ', leftX, y, { continued: true }).font('Helvetica').text(employee.department || 'Operations');
                doc.font('Helvetica-Bold').text('Category: ', rightX, y, { continued: true }).font('Helvetica').text(categoryStr);
                y += 14;

                doc.font('Helvetica-Bold').text('Bank Account: ', leftX, y, { continued: true }).font('Helvetica').text(`${employee.account_number || 'N/A'} (${employee.bank_name || 'Bank'})`);
                doc.font('Helvetica-Bold').text('IFSC Code: ', rightX, y, { continued: true }).font('Helvetica').text(employee.ifsc_code || 'N/A');
                y += 14;

                doc.font('Helvetica-Bold').text('PF UAN: ', leftX, y, { continued: true }).font('Helvetica').text(employee.uan_number || 'N/A');
                doc.font('Helvetica-Bold').text('ESIC / IP No: ', rightX, y, { continued: true }).font('Helvetica').text(employee.esi_number || 'N/A');

                // --- ATTENDANCE SUMMARY STRIP ---
                y = boxTop + 104;
                doc.roundedRect(40, y, 515, 22, 3).fillColor('#f1f5f9').fill();
                doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);

                const paidDays = (parseFloat(payroll.present_days || 0) || 0)
                    + (parseFloat(payroll.weekly_off_days || 0) || 0)
                    + (parseFloat(payroll.leave_days || 0) || 0);

                doc.text(
                    `Total Month Days: ${payroll.total_days || 30}    |    Paid Days: ${paidDays}    |    Present: ${payroll.present_days || 0}    |    Weekly Off: ${payroll.weekly_off_days || 0}    |    Absent: ${payroll.absent_days || 0}`,
                    45, y + 6, { align: 'center', width: 505 }
                );

                // --- SALARY TABLE (Two-column Earnings & Deductions) ---
                y += 32;
                const colEarnLabel = 45;
                const colEarnVal = 210;
                const colDedLabel = 300;
                const colDedVal = 475;

                // Table Header
                doc.rect(40, y, 515, 20).fill('#0f172a');
                doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
                doc.text('EARNINGS', colEarnLabel, y + 5);
                doc.text('AMOUNT (INR)', colEarnVal, y + 5, { width: 80, align: 'right' });
                doc.text('DEDUCTIONS', colDedLabel, y + 5);
                doc.text('AMOUNT (INR)', colDedVal, y + 5, { width: 75, align: 'right' });

                y += 20;

                // Requirement 9: Replace Conveyance with Incentive
                const incentiveAmount = parseFloat(payroll.incentive_earned || 0) || parseFloat(payroll.conveyance_earned || 0);

                const earnings = [
                    { label: 'Basic Salary', value: payroll.basic_earned },
                    { label: 'House Rent Allowance (HRA)', value: payroll.hra_earned },
                    { label: 'Incentive', value: incentiveAmount },
                    { label: 'Special Allowance', value: payroll.special_allowance_earned },
                    { label: 'Other Allowance', value: payroll.other_allowance_earned }
                ];

                // Requirement 8: Overtime only counted and displayed for Workers with OT rate
                const isWorker = categoryStr === 'WORKER';
                const otAmount = parseFloat(payroll.overtime_amount || 0);
                if (isWorker && otAmount > 0) {
                    earnings.push({ label: 'Overtime Wages', value: otAmount });
                }

                const deductions = [
                    { label: 'Provident Fund (EPF 12%)', value: payroll.pf_employee },
                    { label: 'Employee State Insurance (0.75%)', value: payroll.esi_employee },
                    { label: 'Professional Tax (PT)', value: payroll.professional_tax },
                    { label: 'Income Tax / TDS', value: payroll.tds },
                    { label: 'Salary Advance / Loan', value: payroll.advance_deduction },
                    { label: 'Other Deductions', value: payroll.other_deductions }
                ];

                const maxRows = Math.max(earnings.length, deductions.length);
                doc.font('Helvetica').fontSize(8.5);

                for (let i = 0; i < maxRows; i++) {
                    const rowBg = i % 2 === 0 ? '#ffffff' : '#f8fafc';
                    doc.rect(40, y, 515, 17).fill(rowBg);

                    const earn = earnings[i] || { label: '', value: '' };
                    const ded = deductions[i] || { label: '', value: '' };

                    doc.fillColor('#334155');
                    if (earn.label) {
                        doc.text(earn.label, colEarnLabel, y + 4);
                        doc.font('Helvetica-Bold').text((parseFloat(earn.value || 0) || 0).toFixed(2), colEarnVal, y + 4, { width: 80, align: 'right' }).font('Helvetica');
                    }

                    if (ded.label) {
                        doc.text(ded.label, colDedLabel, y + 4);
                        doc.font('Helvetica-Bold').text((parseFloat(ded.value || 0) || 0).toFixed(2), colDedVal, y + 4, { width: 75, align: 'right' }).font('Helvetica');
                    }
                    y += 17;
                }

                // Subtotal line
                doc.rect(40, y, 515, 20).fill('#f1f5f9');
                doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
                doc.text('TOTAL GROSS EARNINGS', colEarnLabel, y + 5);
                doc.text((parseFloat(payroll.gross_earnings || 0) || 0).toFixed(2), colEarnVal, y + 5, { width: 80, align: 'right' });

                doc.text('TOTAL DEDUCTIONS', colDedLabel, y + 5);
                doc.text((parseFloat(payroll.total_deductions || 0) || 0).toFixed(2), colDedVal, y + 5, { width: 75, align: 'right' });

                y += 26;

                // --- NET PAY BLOCK (IN FIGURES & WORDS) ---
                const netPay = parseFloat(payroll.net_salary || 0) || 0;
                const netPayWords = numberToWords(Math.round(netPay));

                doc.roundedRect(40, y, 515, 46, 4).fillAndStroke('#ecfdf5', '#059669');
                doc.fillColor('#065f46').font('Helvetica-Bold').fontSize(11);
                doc.text(`NET TAKE HOME PAY: Rs. ${netPay.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 52, y + 10);
                doc.font('Helvetica').fontSize(9).fillColor('#047857');
                doc.text(`Amount in Words: Rupees ${netPayWords} Only`, 52, y + 26);

                y += 54;

                // --- EMPLOYER STATUTORY CONTRIBUTIONS NOTE (Requirement 7) ---
                const employerPf = (parseFloat(payroll.pf_employer || 0) || 0).toFixed(2);
                const employerEsi = (parseFloat(payroll.esi_employer || 0) || 0).toFixed(2);

                doc.roundedRect(40, y, 515, 26, 3).fillColor('#f8fafc').strokeColor('#e2e8f0').lineWidth(0.5).stroke();
                doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8);
                doc.text('EMPLOYER STATUTORY CONTRIBUTION (NOT DEDUCTED FROM SALARY):', 50, y + 5);
                doc.font('Helvetica').text(`Employer PF (12%): Rs. ${employerPf}    |    Employer ESIC (3.25%): Rs. ${employerEsi}    |    Statutory Gratuity Act Compliance`, 50, y + 15);

                // --- COMPUTER GENERATED FOOTER (Requirement 7) ---
                doc.fontSize(8).font('Helvetica-Oblique').fillColor('#94a3b8').text(
                    'This is a system generated payslip issued by NKD Power Solutions Pvt Ltd and does not require a physical signature.',
                    40, 770, { align: 'center', width: 515 }
                );

                doc.end();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    generateAppointmentLetter(offer, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 40, size: 'A4' });

                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `inline; filename=Appointment_Letter_${offer.offer_code || 'OFR'}.pdf`);

                doc.pipe(res);
                this.buildAppointmentLetterDoc(offer, doc);
                doc.end();
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }

    generateAppointmentLetterBuffer(offer) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 40, size: 'A4' });
                const buffers = [];

                doc.on('data', buffers.push.bind(buffers));
                doc.on('end', () => {
                    const pdfData = Buffer.concat(buffers);
                    resolve(pdfData);
                });

                this.buildAppointmentLetterDoc(offer, doc);
                doc.end();
            } catch (error) {
                reject(error);
            }
        });
    }

    buildAppointmentLetterDoc(offer, doc) {
        doc.fontSize(18).font('Helvetica-Bold').fillColor('#1e293b').text('NKD POWER SOLUTIONS PVT LTD', { align: 'center' });
        doc.fontSize(9).font('Helvetica').fillColor('#64748b').text('Corporate Office: Sector 62, Noida, Uttar Pradesh - 201301', { align: 'center' });
        doc.text('CIN: U74999UP2020PTC123456 | GSTIN: 09AAACN1234F1Z5 | hr@nkdpowersolutions.com', { align: 'center' });
        doc.moveDown(0.8);

        doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').lineWidth(1.5).stroke();
        doc.moveDown(1);

        doc.fontSize(14).font('Helvetica-Bold').fillColor('#0f172a').text('FORMAL APPOINTMENT / OFFER LETTER', { align: 'center' });
        doc.moveDown(0.6);

        const startY = doc.y;
        doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#334155').text(`Ref No: ${offer.offer_code || 'OFR-2026-001'}`, 45, startY);
        doc.font('Helvetica').text(`Date: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 380, startY, { align: 'right', width: 170 });
        doc.moveDown(1.5);

        doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(9.5).text('To,', 45);
        doc.text(`${offer.candidate_name || 'Candidate'}`);
        doc.font('Helvetica').fillColor('#475569');
        if (offer.candidate_email) doc.text(`Email: ${offer.candidate_email}`);
        if (offer.candidate_phone) doc.text(`Phone: ${offer.candidate_phone}`);
        doc.moveDown(0.8);

        doc.font('Helvetica-Bold').fillColor('#0f172a').text(`Subject: Appointment Letter for the post of ${offer.designation}`);
        doc.moveDown(0.5);
        doc.font('Helvetica').fillColor('#1e293b').text(`Dear ${offer.candidate_name || 'Candidate'},`);
        doc.moveDown(0.4);

        doc.text(
            `With reference to your application and interview, we are pleased to appoint you as ${offer.designation} in the ${offer.department || 'Operations'} Department. Your primary deployment will be at ${offer.site_name || 'Assigned Client Site / Headquarters'}.`,
            { align: 'justify', lineGap: 2.5 }
        );
        doc.moveDown(0.4);
        doc.text(
            `Your appointment takes effect from your joining date: ${offer.joining_date ? new Date(offer.joining_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Immediately'}.`,
            { align: 'justify', lineGap: 2.5 }
        );
        doc.moveDown(0.8);

        const annualCTC = parseFloat(offer.offered_ctc) || 0;
        const monthlyGross = Math.round(annualCTC / 12);
        const basicMonthly = parseFloat(offer.basic_salary) || Math.round(monthlyGross * 0.50);
        const hraMonthly = parseFloat(offer.hra) || Math.round(monthlyGross * 0.30);
        const specialAllowance = parseFloat(offer.special_allowance) || Math.max(0, monthlyGross - basicMonthly - hraMonthly);

        doc.fontSize(10.5).font('Helvetica-Bold').fillColor('#0f172a').text('Compensation & Salary Structure (Annual CTC: INR ' + annualCTC.toLocaleString('en-IN') + '):');
        doc.moveDown(0.4);

        const tableTopY = doc.y;
        let tableY = tableTopY;
        doc.rect(45, tableY, 510, 18).fill('#f1f5f9');
        doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8.5);
        doc.text('Salary Component', 55, tableY + 5);
        doc.text('Monthly (INR)', 280, tableY + 5, { width: 110, align: 'right' });
        doc.text('Annual (INR)', 420, tableY + 5, { width: 110, align: 'right' });

        tableY += 18;
        const rows = [
            { comp: 'Basic Salary', m: basicMonthly, a: basicMonthly * 12 },
            { comp: 'House Rent Allowance (HRA)', m: hraMonthly, a: hraMonthly * 12 },
            { comp: 'Special / Site Allowance', m: specialAllowance, a: specialAllowance * 12 },
            { comp: 'Statutory Benefits (PF, ESIC, Gratuity)', m: 'As per Act', a: 'As per Act' },
            { comp: 'Gross Total Compensation', m: monthlyGross, a: annualCTC, isBold: true }
        ];

        rows.forEach((r, idx) => {
            if (r.isBold) {
                doc.rect(45, tableY, 510, 18).fill('#e2e8f0');
                doc.fillColor('#0f172a').font('Helvetica-Bold');
            } else {
                if (idx % 2 === 1) doc.rect(45, tableY, 510, 18).fill('#f8fafc');
                doc.fillColor('#334155').font('Helvetica');
            }
            doc.text(r.comp, 55, tableY + 4);
            doc.text(typeof r.m === 'number' ? `Rs. ${r.m.toLocaleString('en-IN')}` : r.m, 280, tableY + 4, { width: 110, align: 'right' });
            doc.text(typeof r.a === 'number' ? `Rs. ${r.a.toLocaleString('en-IN')}` : r.a, 420, tableY + 4, { width: 110, align: 'right' });
            tableY += 18;
        });

        doc.rect(45, tableTopY, 510, tableY - tableTopY).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
        doc.y = tableY + 12;

        doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0f172a').text('Key Terms & Conditions:', 45);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        const defaultTerms = [
            '1. Probation: You will be on probation for 3 months from your joining date.',
            '2. Document Verification: Validated submission of Aadhaar, PAN, and Bank Account is mandatory.',
            '3. Site Compliance: You will follow client site working hours, biometric punch protocols, and security guidelines.',
            '4. Termination & Notice: Either party may terminate with 30 days written notice or salary in lieu thereof.'
        ];
        if (offer.terms_and_conditions && String(offer.terms_and_conditions).trim()) {
            doc.text(String(offer.terms_and_conditions).trim(), { lineGap: 2 });
        } else {
            defaultTerms.forEach(t => doc.text(t, { lineGap: 2 }));
        }

        doc.moveDown(0.8);

        let sigY = doc.y + 5;
        if (sigY > 670) {
            doc.addPage();
            sigY = 50;
        }

        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text('For NKD Power Solutions Pvt Ltd', 45, sigY);
        doc.font('Helvetica').fontSize(8).fillColor('#475569');
        doc.text(`Salary Structure: ${offer.salary_approved_by ? `Approved by ${offer.salary_approved_by}` : 'Verified'}`, 45, sigY + 14);
        doc.text(`Director Approval: ${offer.management_approved_by ? `Approved by ${offer.management_approved_by}` : 'Executive Director'}`, 45, sigY + 26);
        doc.text('[Digitally Verified & Signed]', 45, sigY + 38);

        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text('Candidate Acceptance', 340, sigY);
        doc.font('Helvetica').fontSize(8).fillColor('#475569');
        doc.text('I accept the appointment and terms stated above.', 340, sigY + 14);
        doc.text(`Status: ${offer.acceptance_status === 'ACCEPTED' ? 'ACCEPTED & SIGNED' : 'Offer Extended'}`, 340, sigY + 26);
        doc.text('Candidate Signature: _______________________', 340, sigY + 40);

        doc.fontSize(7).font('Helvetica-Oblique').fillColor('#94a3b8').text(
            'This is an official system-generated appointment document issued via NKD CRM.',
            45, 785, { align: 'center', width: 510 }
        );
    }

    /**
     * Statutory Worker Appointment Letter under OSH Code 2020 (Annexure-I)
     * Section 6(1)(i) of Occupational Safety, Health and Working Conditions Code, 2020
     */
    generateWorkerOshAppointmentLetter(employee, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 38, size: 'A4' });

                const empCode = employee.employee_code || employee.employee_id || 'EMP';
                const filename = `Appointment_Letter_OSH_Annexure_I_${empCode}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);

                this.buildWorkerOshAppointmentDoc(employee, doc);

                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildWorkerOshAppointmentDoc(employee, doc) {
        const logoPath = path.join(__dirname, '../assets/nkd_logo.png');
        const stampPath = path.join(__dirname, '../assets/nkd_stamp.png');

        const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || 'Worker';
        const fatherName = employee.father_name || 'As per record';
        const address = employee.address || employee.permanent_address || employee.current_address || (fatherName !== 'As per record' ? `C/O ${fatherName}` : 'As per official company records');
        const dobStr = employee.dob
            ? new Date(employee.dob).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
            : 'As per record';
        const aadhaarRaw = String(employee.aadhaar_number || employee.aadhar_number || '').trim();
        const aadhaarStr = aadhaarRaw || 'As per Aadhaar Record';
        const designation = employee.designation || 'Worker';

        const dojDate = new Date(employee.date_of_joining || Date.now());
        const formattedDoj = dojDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');
        const formattedDojLong = dojDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

        const dailyWages = employee.daily_wages
            ? Number(employee.daily_wages)
            : (employee.basic_salary ? Math.round(Number(employee.basic_salary) / 30) : (employee.wage_rate ? Number(employee.wage_rate) : 0));
        const dailyWagesWords = numberToWords(dailyWages);

        const placeName = employee.site_location || employee.site_name || 'Designated Project Site';

        // ==========================================
        // PAGE 1: OFFICIAL WORKER APPOINTMENT LETTER
        // ==========================================
        if (fs.existsSync(logoPath)) {
            doc.image(logoPath, 38, 30, { fit: [100, 62] });
        }

        doc.font('Helvetica-Bold').fontSize(11).fillColor('#000000').text('NKD POWER SOLUTIONS PVT LTD', 230, 30, { align: 'right', width: 327 });
        doc.fontSize(7.5).font('Helvetica-Bold').text('A-41 GROUND FLOOR, PARK ELITE, SEC-85', 230, 44, { align: 'right', width: 327 });
        doc.text('FARIDABAD, HARYANA-121002', 230, 54, { align: 'right', width: 327 });
        doc.font('Helvetica').fontSize(7.5).text('CIN: U45309HR2021PTC097238', 230, 64, { align: 'right', width: 327 });
        doc.text('Email ID- info@nkdpowersolutions.com', 230, 74, { align: 'right', width: 327 });
        doc.text('Mobile- 9313513366, 9358555155', 230, 84, { align: 'right', width: 327 });

        doc.moveTo(38, 100).lineTo(557, 100).lineWidth(1.5).strokeColor('#000000').stroke();

        doc.fontSize(11).font('Helvetica-Bold').fillColor('#000000').text('APPOINTMENT LETTER', 38, 114, { align: 'center', width: 519 });
        doc.fontSize(8.5).font('Helvetica-Bold').text(`Date: ${formattedDoj}`, 38, 130, { align: 'right', width: 519 });

        let curY = 145;
        doc.fontSize(8.5).font('Helvetica-Bold').text('To,', 38, curY);
        curY += 13;

        const drawField = (label, value) => {
            doc.font('Helvetica-Bold').fontSize(8.5).text(label, 38, curY, { width: 85, continued: false });
            doc.font('Helvetica').fontSize(8.5).text(`: ${value}`, 125, curY, { width: 430 });
            curY += 13;
        };

        drawField('Name', `Mr. ${fullName}`);
        drawField('Address', address);
        drawField('Date of Birth', dobStr);
        drawField('Aadhaar Number', aadhaarStr);

        curY += 4;
        doc.font('Helvetica-Bold').fontSize(8.5).text(`Subject: Appointment as ${designation}`, 38, curY);
        curY += 14;

        doc.font('Helvetica').fontSize(8.5).text(`Dear Mr. ${fullName},`, 38, curY);
        curY += 13;

        doc.text(
            `With reference to your recent interview, we are pleased to offer you the position of ${designation} with NKD Power Solutions Pvt. Ltd., effective from ${formattedDojLong}, on the following terms and conditions:`,
            38,
            curY,
            { width: 519, align: 'left', lineGap: 1 }
        );
        curY += 24;

        const terms = [
            { num: '1.', title: 'Wages:', body: `Your wages will be Rs. ${dailyWages} (Rupees ${dailyWagesWords} only) per day. Monthly wages will be paid for 30 days, based on your skill set.` },
            { num: '2.', title: 'Statutory Deductions:', body: 'Provident Fund (PF), Employees’ State Insurance (ESI) and Professional Tax (PT) will be deducted from your wages as applicable under the prevailing labour laws, and all benefits due under those laws will be provided to you.' },
            { num: '3.', title: 'Accommodation:', body: 'For employees deployed at project locations, the Company will provide lodging, along with vehicle facility between the site and the guesthouse. Food expenses will be borne by you as per your own use.' },
            { num: '4.', title: 'Transfer:', body: 'Depending on work requirements, you may be transferred, without any increase in wages, to any location, department or contract of the Company, including the contract of another organisation.' },
            { num: '5.', title: 'Notice Period:', body: 'Either party may end this employment by giving one (1) month’s notice.' },
            { num: '6.', title: 'Retirement Age:', body: 'The retirement age will be 58 years.' },
            {
                num: '7.',
                title: 'Termination without Notice:',
                body: 'Your employment may be terminated without notice in any of the following cases:\n  (a) Violation of serious Company policies;\n  (b) Unauthorised absence for more than 15 days; or\n  (c) Violation of safety rules that puts life at risk.'
            },
            { num: '8.', title: 'False Information:', body: 'If any information provided by you in connection with this employment is found to be false, your appointment will be cancelled.' }
        ];

        terms.forEach((t) => {
            doc.font('Helvetica-Bold').fontSize(8).text(t.num, 38, curY, { width: 14 });
            doc.font('Helvetica-Bold').fontSize(8).text(t.title, 54, curY, { continued: true });
            doc.font('Helvetica').fontSize(8).text(` ${t.body}`, { width: 503, lineGap: 1 });
            curY = doc.y + 3;
        });

        curY = Math.max(curY + 6, 680);

        doc.font('Helvetica-Bold').fontSize(8.5).text('For NKD Power Solutions Pvt. Ltd.', 38, curY);

        if (fs.existsSync(stampPath)) {
            doc.image(stampPath, 42, curY + 12, { width: 68 });
        }

        doc.font('Helvetica-Bold').fontSize(8.5).text('Authorised Signatory', 38, curY + 84);

        const rightX = 330;
        doc.font('Helvetica').fontSize(8.5).text('Employee Signature: ______________________', rightX, curY + 45);
        doc.text(`Name: ${fullName}`, rightX, curY + 62);
        doc.text(`Place: ${placeName}`, rightX, curY + 77);

        // ==========================================
        // PAGE 2: STATUTORY ANNEXURE-I (OSH CODE)
        // ==========================================
        doc.addPage();

        if (fs.existsSync(logoPath)) {
            doc.image(logoPath, 38, 30, { fit: [100, 62] });
        }
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000').text('NKD POWER SOLUTIONS PVT LTD', 200, 30, { align: 'right', width: 357 });
        doc.fontSize(7).font('Helvetica').text('A-41 Ground Floor, Park Elite, Sec-85, Faridabad, Haryana-121002 | CIN: U45309HR2021PTC097238', 200, 43, { align: 'right', width: 357 });
        doc.moveTo(38, 62).lineTo(557, 62).lineWidth(1).strokeColor('#cbd5e1').stroke();

        doc.y = 70;
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a').text('Annexure-I', { align: 'center' });
        doc.moveDown(0.2);
        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text(
            'Letter of appointment to employee under clause (i) of sub-section (1) of',
            { align: 'center' }
        );
        doc.text(
            'Section 6 of Occupational Safety, Health and Working Conditions (OSH SWC) Code, 2020',
            { align: 'center' }
        );
        doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#64748b').text(
            '(To be issued in English or Hindi and in local language)',
            { align: 'center' }
        );
        doc.moveDown(0.4);

        const bannerY = doc.y;
        doc.rect(38, bannerY, 519, 18).fill('#f1f5f9');
        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0369a1').text(
            'Format for Appointment Letter (Workers / Contractual Employees)',
            38,
            bannerY + 4,
            { align: 'center', width: 519 }
        );
        doc.y = bannerY + 24;

        const desigLower = (employee.designation || '').toLowerCase();
        const autoSkill = employee.skill_category
            || (desigLower.includes('helper') || desigLower.includes('labour') ? 'Unskilled'
                : desigLower.includes('electrician') || desigLower.includes('jointer') || desigLower.includes('fitter') || desigLower.includes('welder') || desigLower.includes('engineer') ? 'Skilled'
                : 'Semi-Skilled');

        const linNo = employee.labour_license_no
            ? `LIN: ${employee.labour_license_no} (${employee.site_name || 'Assigned Site'})`
            : 'LIN-1982749502 (NKD Power Solutions Pvt Ltd)';
        const uanEsic = `UAN: ${employee.uan_number || 'Allotted on Joining'}  |  ESIC No: ${employee.esi_number || 'Allotted on Joining'}`;
        const isFemale = String(employee.gender || '').toUpperCase() === 'FEMALE';
        const maternityBenefit = isFemale
            ? 'Applicable under Chapter IV (Maternity Benefit) of Code on Social Security, 2020'
            : 'No Women Workers Engaged';

        const statutoryItems = [
            { label: 'Name of employee:', value: fullName },
            { label: 'Date of birth:', value: dobStr },
            { label: 'Father’s / Mother’s name:', value: fatherName },
            { label: 'Aadhaar number (after obtaining consent):', value: aadhaarStr },
            { label: 'Labour Identification Number (LIN) of the establishment:', value: linNo },
            { label: 'Universal Account Number (UAN) and / or Insurance Number (ESIC) (if available):', value: uanEsic },
            { label: 'Designation:', value: designation },
            { label: 'Type of Employment: Regular/Fresher-cum-employment/Contractual:', value: 'Contract Basis' },
            { label: 'Category of skill:', value: autoSkill },
            { label: 'Date of joining:', value: formattedDoj },
            { label: 'Wages/Basic Pay and Dearness Allowance:', value: `As Per Minimum Wages Rate Notification approved by Central Govt or State Govt. (Daily Wages: Rs. ${dailyWages} / Day)` },
            { label: 'Other allowance including accommodation whichever is applicable:', value: 'Company-provided accommodation and vehicle facility will be provided.' },
            { label: 'Applicability of social security [EPFO and ESIC] benefit:', value: 'Applicable [Employee Provident Fund Organization (EPFO) and Employees’ State Insurance Corporation (ESIC)]' },
            { label: 'Benefit available under chapter IV (Maternity Benefit) of Code on Social Security, 2020 (in case of women employee):', value: maternityBenefit },
            { label: 'Any other information:', value: `NA (Assigned for site work at: ${employee.site_name || placeName})` }
        ];

        const tableStartX = 38;
        const labelColWidth = 230;
        const valColWidth = 289;
        const totalTableWidth = labelColWidth + valColWidth;

        statutoryItems.forEach((item, idx) => {
            const rowY = doc.y;
            doc.font('Helvetica-Bold').fontSize(7.5);
            const labelH = doc.heightOfString(item.label, { width: labelColWidth - 10 });
            doc.font('Helvetica').fontSize(8);
            const valH = doc.heightOfString(item.value, { width: valColWidth - 10 });
            const rowH = Math.max(labelH, valH) + 6;

            if (idx % 2 === 0) {
                doc.rect(tableStartX, rowY, totalTableWidth, rowH).fill('#fafafa');
            }

            doc.rect(tableStartX, rowY, labelColWidth, rowH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
            doc.rect(tableStartX + labelColWidth, rowY, valColWidth, rowH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1e293b').text(
                item.label,
                tableStartX + 5,
                rowY + 3.5,
                { width: labelColWidth - 10 }
            );

            doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(
                item.value,
                tableStartX + labelColWidth + 5,
                rowY + 3.5,
                { width: valColWidth - 10 }
            );

            doc.y = rowY + rowH;
        });

        const sig2Y = Math.max(doc.y + 12, 720);
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('Employee Acknowledgment', 45, sig2Y);
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text('Signature / Thumb Impression: ____________________', 45, sig2Y + 25);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('For NKD POWER SOLUTIONS PVT LTD', 340, sig2Y);
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('Signature / Digital Signature', 340, sig2Y + 25);
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text('Employer', 340, sig2Y + 37);

        doc.fontSize(7).font('Helvetica-Oblique').fillColor('#94a3b8').text(
            'Statutory Appointment Record under clause (i) of sub-section (1) of Section 6 of OSH SWC Code, 2020 • NKD CRM',
            38,
            800,
            { align: 'center', width: 519 }
        );
    }

    /**
     * Integrity and Confidentiality Agreement (NDA)
     * For Manpower & Contract Labour Deployment at Client Sites
     */
    generateIntegrityAgreement(employee, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 42, size: 'A4', bufferPages: true });

                const empCode = employee.employee_code || employee.employee_id || 'EMP';
                const filename = `Integrity_Confidentiality_Agreement_${empCode}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);

                this.buildIntegrityAgreementDoc(employee, doc);

                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildIntegrityAgreementDoc(employee, doc) {
        const stampPath = path.join(__dirname, '../assets/nkd_stamp.png');

        const primaryColor = '#000000';
        const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || 'Worker / Employee';
        const fatherName = employee.father_name || 'As per Aadhaar record';
        const designation = employee.designation || 'Technician / Site Worker';
        const employeeCode = employee.employee_code || employee.employee_id || 'NKD-EMP';
        const siteName = employee.site_name || 'Assigned Project Site';
        const principalEmployer = employee.principal_employer_name || employee.site_name || 'As Assigned by NKD Power Solutions';

        const doj = new Date(employee.date_of_joining || Date.now());
        const dayNum = doj.getDate();
        const getOrdinal = (n) => {
            const s = ['th', 'st', 'nd', 'rd'];
            const v = n % 100;
            return n + (s[(v - 20) % 10] || s[v] || s[0]);
        };
        const dayOrdinal = getOrdinal(dayNum);
        const monthName = doj.toLocaleDateString('en-GB', { month: 'long' });
        const yearNum = doj.getFullYear();
        const locationStr = employee.site_city || employee.site_state || employee.site_location || 'Faridabad';

        // Top Header
        doc.fontSize(13).font('Helvetica-Bold').fillColor(primaryColor).text('NKD POWER SOLUTIONS PVT LTD', { align: 'center' });
        doc.fontSize(8.5).font('Helvetica-Oblique').fillColor('#475569').text('A-41, GF, Park Elite Floor, Sec-85, Faridabad, Haryana-121002', { align: 'center' });
        doc.moveDown(0.3);
        doc.fontSize(11).font('Helvetica-Bold').fillColor(primaryColor).text('INTEGRITY AND CONFIDENTIALITY AGREEMENT', { align: 'center', underline: true });
        doc.moveDown(0.5);

        doc.moveTo(42, doc.y).lineTo(553, doc.y).lineWidth(1).strokeColor('#000000').stroke();
        doc.moveDown(0.7);

        doc.fontSize(9).font('Helvetica').fillColor(primaryColor).text(
            `This Agreement is made on this ${dayOrdinal} day of ${monthName}, ${yearNum}, at ${locationStr}, and is entered into between:`,
            { lineGap: 1.5 }
        );
        doc.moveDown(0.7);

        // Fill-in Details block
        const detailsX = 42;
        const labelW = 160;
        const valW = 350;

        const drawRow = (label, val) => {
            const y = doc.y;
            doc.font('Helvetica-Bold').fontSize(8.5).text(label, detailsX, y, { width: labelW });
            doc.font('Helvetica').fontSize(8.5).text(`: ${val}`, detailsX + labelW, y, { width: valW });
            doc.y = y + 14;
        };

        drawRow('Employee Full Name', fullName);
        drawRow("Father's / Husband's Name", fatherName);
        drawRow('Designation', designation);
        drawRow('Employee Code / ID', String(employeeCode));
        drawRow('Project / Site Location', siteName);
        drawRow('Principal Employer (if contract labour)', principalEmployer);

        doc.moveDown(0.5);
        doc.fontSize(8.5).font('Helvetica-Oblique').fillColor('#334155').text(
            '(hereinafter referred to as the "Employee", which expression shall, unless repugnant to the context, include his/her heirs, legal representatives and permitted assigns)',
            { lineGap: 1.5 }
        );
        doc.moveDown(0.6);

        doc.fontSize(9).font('Helvetica-Bold').fillColor(primaryColor).text('AND', { align: 'center' });
        doc.moveDown(0.6);

        doc.fontSize(8.5).font('Helvetica').fillColor(primaryColor).text(
            'NKD POWER SOLUTIONS PVT LTD, a company incorporated under the Companies Act, 2013, having its registered office at A-41, GF, Park Elite Floor, Sec-85, Faridabad, Haryana-121002 (hereinafter referred to as the "Company", which expression shall, unless repugnant to the context, include its successors and permitted assigns).',
            { lineGap: 1.5 }
        );
        doc.moveDown(0.4);
        doc.fontSize(8.5).font('Helvetica-Oblique').text('Collectively referred to as the "Parties".');
        doc.moveDown(0.8);

        // Clause helpers
        const printClauseHeader = (title) => {
            doc.font('Helvetica-Bold').fontSize(9).fillColor(primaryColor).text(title);
            doc.moveDown(0.3);
        };

        const printBullet = (text) => {
            const bulletX = 48;
            const textX = 58;
            const w = 495;
            const y = doc.y;
            doc.font('Helvetica').fontSize(8.5).fillColor(primaryColor).text('•', bulletX, y);
            doc.text(text, textX, y, { width: w, lineGap: 1.5 });
            doc.moveDown(0.4);
        };

        const printPara = (text) => {
            doc.font('Helvetica').fontSize(8.5).fillColor(primaryColor).text(text, 42, doc.y, { width: 511, lineGap: 1.5 });
            doc.moveDown(0.5);
        };

        // 1. Purpose
        printClauseHeader('1. Purpose');
        printPara(
            'The Company is engaged in the deployment of contract labour and manpower at various project sites of its principal employers. In the course of such engagement, the Employee may access, handle, or generate data, documents, and information belonging to the Company, its principal employers, clients, or vendors. This Agreement sets out the terms on which the Employee shall handle, use, and protect such data and information, both during and after the term of engagement.'
        );

        // 2. Confidentiality Obligations
        printClauseHeader('2. Confidentiality Obligations');
        printBullet(
            'The Employee acknowledges that in the course of work, they may have access to confidential and proprietary information relating to the Company, its principal employers, clients, vendors, or ongoing/future projects.'
        );
        printBullet(
            'The Employee agrees to hold all such information in strict confidence, and shall not disclose, share, copy, publish, reproduce, or transfer it to any third party, nor use it for personal, academic, financial, or commercial gain, without the prior written consent of the Company.'
        );
        printBullet(
            '"Confidential Information" includes, without limitation: project and site data, statutory compliance records (PF/ESIC/PT/labour licence data), technical drawings, commercial terms, wage and payroll records, customer and vendor details, and any other proprietary information, whether in physical, electronic, or verbal form.'
        );
        printBullet(
            'This obligation extends to information belonging to the Company’s principal employers and clients, and the Employee agrees to comply with any site-specific confidentiality or data-security protocols applicable at the principal employer’s premises.'
        );

        // 3. Data Ownership and Return of Materials
        printClauseHeader('3. Data Ownership and Return of Materials');
        printBullet(
            'All data, documents, and records collected, created, or processed by the Employee during the course of engagement remain the sole and exclusive property of the Company (or, where applicable, its principal employer).'
        );
        printBullet(
            'Upon cessation of employment/engagement, or earlier upon request by the Company, the Employee shall immediately return all such data, documents, access cards, IDs, and equipment (including originals, copies, and backups, in any form) without tampering, deletion, or alteration.'
        );
        printBullet(
            'No data, document, or record shall be retained by the Employee, in any form, after cessation of employment/engagement.'
        );

        // 4. Prohibited Use and Conflict of Interest
        printClauseHeader('4. Prohibited Use and Conflict of Interest');
        printBullet(
            'The Employee shall not use any data or information accessed during the engagement for personal, academic, freelance, or commercial purposes, whether during or after the term of engagement.'
        );
        printBullet(
            'The Employee shall not, during the term of engagement, undertake any work directly or indirectly competing with the Company’s business, or engage with a competing contractor/vendor at the same principal employer site, without prior written consent of the Company.'
        );
        printBullet(
            'Any unauthorized use, retention, or distribution of Company or principal employer data shall be treated as a material breach of this Agreement.'
        );

        // 5. Legal Consequences
        printClauseHeader('5. Legal Consequences');
        printBullet(
            'Any violation of this Agreement shall be treated as misconduct under the Company’s HR policy and applicable Standing Orders, and may result in disciplinary action, including termination of employment/engagement, without prejudice to the Company’s other rights and remedies.'
        );
        printBullet(
            'In the event of breach, the Company reserves the right to initiate civil and/or criminal proceedings, including recovery of damages, loss, or injury caused, and to inform the concerned principal employer and statutory authorities where the breach affects site security or statutory compliance.'
        );
        printBullet(
            'This clause shall not be construed to override the Employee’s statutory rights, including those under the Industrial Disputes Act, 1947, and other applicable labour legislations.'
        );

        // 6. Term and Survival
        printClauseHeader('6. Term and Survival');
        printPara(
            'This Agreement shall remain in force for the entire duration of the Employee’s engagement with the Company, and the obligations of confidentiality and non-use under Clauses 2 and 4 shall survive termination or cessation of employment/engagement for a period of 3 (three) years thereafter, or such longer period as may be required to protect statutory or contractual confidentiality obligations owed to a principal employer.'
        );

        // 7. Governing Law and Jurisdiction
        printClauseHeader('7. Governing Law and Jurisdiction');
        printPara(
            'This Agreement shall be governed by the laws of India. Subject to applicable statutory forums (e.g., Labour Court/Industrial Tribunal), the courts at Faridabad, Haryana shall have exclusive jurisdiction over any dispute arising out of or in connection with this Agreement.'
        );

        // 8. Declaration and Acknowledgement
        printClauseHeader('8. Declaration and Acknowledgement');
        printPara(
            'I, the undersigned, have read, understood, and voluntarily agree to abide by the terms stated in this Integrity and Confidentiality Agreement. I understand that any breach may result in disciplinary action and legal consequences as stated above, and I confirm that I have received a copy of this Agreement for my records.'
        );
        doc.moveDown(0.4);

        doc.font('Helvetica-Bold').fontSize(8.5).text(`Signed on this ${dayOrdinal} day of ${monthName}, ${yearNum}, at ${locationStr}.`);
        doc.moveDown(1.2);

        // Check if we have enough space for signature block, else add page
        if (doc.y > 660) {
            doc.addPage();
        }

        const sigY = doc.y;

        // Left: For the Employee
        doc.font('Helvetica-Bold').fontSize(9).text('For the Employee:', 42, sigY);
        doc.font('Helvetica').fontSize(8.5).text('Employee Signature: _________________________________________', 42, sigY + 22);
        doc.text(`Name: ${fullName}`, 42, sigY + 38);
        doc.text(`Date: ${doj.toLocaleDateString('en-GB')}`, 42, sigY + 52);

        // Right: For NKD Power Solutions Pvt Ltd
        const compX = 310;
        doc.font('Helvetica-Bold').fontSize(9).text('For NKD Power Solutions Pvt Ltd:', compX, sigY);

        if (fs.existsSync(stampPath)) {
            doc.image(stampPath, compX + 10, sigY + 14, { width: 55 });
        }

        doc.font('Helvetica').fontSize(8.5).text('Authorized Signatory: ___________________________________', compX, sigY + 22);
        doc.text('Name & Designation: HR & Compliance Manager', compX, sigY + 38);
        doc.text(`Date: ${doj.toLocaleDateString('en-GB')}`, compX, sigY + 52);

        // Witness
        const witY = sigY + 75;
        doc.font('Helvetica').fontSize(8.5).text('Witness (Name & Signature): ________________________________________________________________', 42, witY);

        // Add running headers & footers on all pages
        const pages = doc.bufferedPageRange();
        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);
            doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#94a3b8').text(
                `NKD Power Solutions Pvt Ltd • Integrity & Confidentiality Agreement • Page ${i + 1} of ${pages.count}`,
                42,
                810,
                { align: 'center', width: 511 }
            );
        }
    }

    /**
     * Official Staff Joining Letter (Corporate / Management / Site Staff)
     * Matches the exact 10 terms format with HR Manager digital signature
     */
    generateStaffJoiningLetter(employee, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 40, size: 'A4', bufferPages: true });

                const empCode = employee.employee_code || employee.employee_id || 'STAFF';
                const filename = `Joining_Letter_${empCode}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);

                this.buildStaffJoiningLetterDoc(employee, doc);

                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildStaffJoiningLetterDoc(employee, doc) {
        const logoPath = path.join(__dirname, '../assets/nkd_logo.png');
        const digitalSignPath = path.join(__dirname, '../assets/arbaaz_digital_sign.png');

        const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || 'Staff Employee';
        const designation = employee.designation || 'Project Coordinator';
        const genderPrefix = String(employee.gender || '').toUpperCase() === 'FEMALE' ? 'Ms' : 'Mr';

        const dojDate = new Date(employee.date_of_joining || Date.now());
        const formattedDoj = dojDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-');
        const formattedDojFull = dojDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-');

        // Determine age for deductions exemption (60+ years)
        let isOver60 = false;
        if (employee.dob) {
            const birthDate = new Date(employee.dob);
            const ageDiff = Date.now() - birthDate.getTime();
            const ageDate = new Date(ageDiff);
            const age = Math.abs(ageDate.getUTCFullYear() - 1970);
            if (age >= 60) isOver60 = true;
        }

        const salaryNum = parseFloat(employee.gross_salary || employee.basic_salary || employee.salary) || 47000;
        const salaryFormatted = Math.round(salaryNum);
        const salaryCTC = `${salaryFormatted} Rs/Month CTC (${salaryFormatted} Rs/Month In-Hand)`;

        const deductionsText = isOver60
            ? 'No deduction towards Provident Fund (PF) and Professional Tax (PT) shall be made, as the employee has attained the age of 60 years and is exempt from such deductions as per applicable provisions.'
            : 'Standard statutory deductions towards Provident Fund (PF), Employees’ State Insurance (ESI) and Professional Tax (PT) shall be made as applicable under prevailing labour laws.';

        const workMode = (employee.site_name && employee.site_name.toLowerCase().includes('home'))
            ? 'Work from Home'
            : (employee.site_name ? `Project Site: ${employee.site_name}` : 'Work from Home');

        // ==========================================
        // PAGE 1: HEADER & TERMS 1 TO 6
        // ==========================================
        if (fs.existsSync(logoPath)) {
            doc.image(logoPath, 40, 30, { fit: [100, 62] });
        }

        doc.font('Helvetica-Bold').fontSize(11).fillColor('#000000').text('NKD POWER SOLUTIONS PVT LTD', 230, 30, { align: 'right', width: 325 });
        doc.fontSize(7.5).font('Helvetica-Bold').text('A-41 GROUND FLOOR, PARK ELITE, SEC-85', 230, 44, { align: 'right', width: 325 });
        doc.text('FARIDABAD, HARYANA-121002', 230, 54, { align: 'right', width: 325 });
        doc.font('Helvetica').fontSize(7.5).text('CIN: U45309HR2021PTC097238', 230, 64, { align: 'right', width: 325 });
        doc.text('Email ID- info@nkdpowersolutions.com', 230, 74, { align: 'right', width: 325 });
        doc.text('Mobile- 9313513366, 9358555155', 230, 84, { align: 'right', width: 325 });

        doc.moveTo(40, 100).lineTo(555, 100).lineWidth(1.5).strokeColor('#000000').stroke();

        doc.fontSize(11).font('Helvetica-Bold').fillColor('#000000').text('JOINING LETTER', 40, 118, { align: 'center', width: 515, underline: true });

        let curY = 150;
        doc.font('Helvetica').fontSize(9.5).text(`Dear ${genderPrefix} ${fullName},`, 40, curY);
        curY += 18;

        doc.font('Helvetica-Bold').fontSize(9.5).text(`Designation: ${designation}`, 40, curY);
        curY += 22;

        doc.font('Helvetica').fontSize(9).text(
            `We refer to your recent interview for the above position and are pleased to inform that we are offering you the position with our company effective from Date ${formattedDoj} under the following terms and conditions:`,
            40,
            curY,
            { width: 515, lineGap: 2.5 }
        );
        curY = doc.y + 14;

        const terms = [
            { num: '1)', title: 'Salary:', text: `Your salary will be ${salaryCTC}` },
            { num: '2)', title: 'Deductions:', text: deductionsText },
            { num: '3)', title: 'Accommodation:', text: 'Accommodation, lodging, and meals will be your responsibility.' },
            { num: '4)', title: 'Working Hours:', text: 'Working hours are 9 am to 8 pm however you shall be flexible to work as per site condition.' },
            { num: '5)', title: 'Leave Policy:', text: 'You are entitled to claim 10 leave per half years as paid leave that is excluded from national holidays.' },
            { num: '6)', title: 'Notice Period:', text: 'If you decide to resign, please serve a one-month notice period, Failure to do so will result in withholding your salary for the current month.' },
            { num: '7)', title: 'Client Site Restrictions:', text: 'You are not allowed to seek employment at any of our client sites or with competitors working on-site. Violation of this policy will result in legal action.' },
            { num: '8)', title: 'Facilities Usage:', text: 'Make prudent use of company-provided facilities, including laptop. Any intentional damage may lead to salary deductions.' },
            {
                num: '9)',
                title: 'Termination Clause:',
                text: 'NKD Power Solutions reserves the right to terminate your employment without prior notice in cases like:\n  a) Incompetence or inability to perform assigned duties due to ill health or lack of skills.\n  b) Misbehaviour, disobedience, theft, or breach of the company’s code of conduct.\n  c) Habitual tardiness or dishonesty.\n  d) Breach of confidentiality or non-disclosure agreements.\n  e) Other analogous reasons.'
            },
            { num: '10)', title: 'Joining Date:', text: `Your Joining will be (${workMode}) and you are requested to join the organization on or before ${formattedDojFull}. This joining letter will be null and void if not joining on requested date.` }
        ];

        // Terms 1 to 6 on Page 1
        for (let i = 0; i < 6; i++) {
            const t = terms[i];
            doc.font('Helvetica-Bold').fontSize(8.5).text(`${t.num} `, 40, curY, { continued: true });
            doc.text(`${t.title} `, { continued: true });
            doc.font('Helvetica').text(t.text, { lineGap: 2 });
            curY = doc.y + 7;
        }

        // ==========================================
        // PAGE 2: TERMS 7 TO 10 & DIGITAL SIGNATURE
        // ==========================================
        doc.addPage();
        curY = 50;

        for (let i = 6; i < terms.length; i++) {
            const t = terms[i];
            doc.font('Helvetica-Bold').fontSize(8.5).text(`${t.num} `, 40, curY, { continued: true });
            doc.text(`${t.title} `, { continued: true });
            doc.font('Helvetica').text(t.text, { lineGap: 2 });
            curY = doc.y + 8;
        }

        curY += 25;

        // Authorized Signatory Block with Arbaaz Ansari Digital Signature
        if (fs.existsSync(digitalSignPath)) {
            doc.image(digitalSignPath, 40, curY, { width: 140 });
        } else {
            doc.font('Helvetica').fontSize(9).text('Authorized Signatory', 40, curY);
            curY += 15;
            doc.font('Helvetica-Bold').fontSize(11).text('ARBAAZ ANSARI', 40, curY);
            curY += 15;
            doc.font('Helvetica').fontSize(8).fillColor('#475569').text('Digitally signed by ARBAAZ ANSARI', 40, curY);
            doc.text(`Date: ${new Date().toISOString()}`, 40, curY + 10);
            doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000').text('HR Manager', 40, curY + 25);
        }

        // Running footers
        const pages = doc.bufferedPageRange();
        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);
            doc.fontSize(7).font('Helvetica-Oblique').fillColor('#94a3b8').text(
                `NKD Power Solutions Pvt Ltd • Official Staff Joining Letter • Page ${i + 1} of ${pages.count}`,
                40,
                805,
                { align: 'center', width: 515 }
            );
        }
    }

    /**
     * IT Asset Handover Form (Internal Use Only)
     * For Laptops, Mobile Devices, and IT Equipment accountability
     */
    generateAssetHandoverForm(data, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 38, size: 'A4', bufferPages: true });

                const code = data.employee_code || data.employee_id || data.allocation_id || 'ASSET';
                const filename = `IT_Asset_Handover_Form_${code}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);

                this.buildAssetHandoverFormDoc(data, doc);

                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildAssetHandoverFormDoc(data, doc) {
        const digitalSignPath = path.join(__dirname, '../assets/arbaaz_digital_sign.png');

        const primaryColor = '#000000';
        const bannerBg = '#1e3a8a';
        const tableBorderColor = '#cbd5e1';

        const formatDotDate = (d) => {
            if (!d) return 'N/A';
            const str = String(d).split('T')[0];
            const parts = str.split('-');
            if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
            return d;
        };

        const empName = data.employee_name || data.full_name || 'Staff Employee';
        const phone = data.phone || data.mobile || 'N/A';
        const designation = data.designation || 'Project Coordinator';
        const empCode = data.employee_code || (data.employee_id ? `EMP-${data.employee_id}` : 'N/A');
        const deptOrSite = data.department || data.site_name || 'Office';
        const issuedDate = formatDotDate(data.issued_date || Date.now());
        const returnDueDate = data.return_due_date ? formatDotDate(data.return_due_date) : 'N/A (Temporary / As per project)';
        const handedOverBy = data.handed_over_by || 'Arbaaz Ansari (HR Manager)';

        // Prepare assets list
        let assetList = [];
        if (Array.isArray(data.assets) && data.assets.length > 0) {
            assetList = data.assets;
        } else if (data.asset_name || data.brand_model) {
            assetList = [{
                asset_type: data.category || data.asset_type || data.asset_name || 'Laptop',
                brand_model: data.brand_model || data.asset_name || 'Dell 15 DC15250',
                serial_number: data.serial_number || '4GNZBH4',
                quantity: data.quantity || 1,
                accessories: data.remarks || data.asset_notes || 'Charger, Mouse'
            }];
        } else {
            assetList = [{
                asset_type: 'Dell Laptop',
                brand_model: 'Dell 15 DC15250',
                serial_number: '4GNZBH4',
                quantity: 1,
                accessories: 'Charger, Mouse'
            }];
        }

        // ==========================================
        // PAGE 1: HEADER, PARTICULARS, ASSET TABLE, DECLARATION 1-4
        // ==========================================
        doc.fontSize(12).font('Helvetica-Bold').fillColor(primaryColor).text('NKD POWER SOLUTIONS PVT LTD', { align: 'center' });
        doc.fontSize(8).font('Helvetica').fillColor('#334155').text('A-41, GF Park Elite Floor, Parkland BPTP, Sector-85, Faridabad-121002 (Haryana)', { align: 'center' });
        doc.moveDown(0.3);
        doc.fontSize(10.5).font('Helvetica-Bold').fillColor(primaryColor).text('IT ASSET HANDOVER FORM', { align: 'center', underline: true });
        doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#64748b').text('(Internal Use Only)', { align: 'center' });
        doc.moveDown(0.4);

        doc.moveTo(38, doc.y).lineTo(557, doc.y).lineWidth(1.2).strokeColor('#000000').stroke();
        doc.moveDown(0.6);

        const drawSectionBanner = (title) => {
            const y = doc.y;
            doc.rect(38, y, 519, 16).fill(bannerBg);
            doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#ffffff').text(title, 45, y + 4, { width: 505 });
            doc.y = y + 20;
        };

        // Section 1: HANDOVER PARTICULARS
        drawSectionBanner('HANDOVER PARTICULARS');

        const partY = doc.y;
        const leftColW = 259.5;
        const rightColW = 259.5;
        const rowH = 18;

        const drawGridRow = (lLabel, lVal, rLabel, rVal, y) => {
            // Left cell
            doc.rect(38, y, leftColW, rowH).strokeColor(tableBorderColor).lineWidth(0.8).stroke();
            doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text(lLabel, 43, y + 5, { width: 95, continued: false });
            doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(lVal, 140, y + 5, { width: 150 });

            // Right cell
            doc.rect(38 + leftColW, y, rightColW, rowH).strokeColor(tableBorderColor).lineWidth(0.8).stroke();
            doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text(rLabel, 43 + leftColW, y + 5, { width: 110, continued: false });
            doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(rVal, 155 + leftColW, y + 5, { width: 140 });
        };

        drawGridRow('Handed Over To:', empName, 'Contact Number:', `- ${phone}`, partY);
        drawGridRow('Designation:', designation, 'Employee Code / ID:', empCode, partY + rowH);
        drawGridRow('Department / Site:', deptOrSite, 'Date of Issue:', `- ${issuedDate}`, partY + rowH * 2);
        drawGridRow('Handed Over By:', handedOverBy, 'Expected Return Date:', returnDueDate, partY + rowH * 3);

        doc.y = partY + rowH * 4 + 10;

        // Section 2: ASSET DESCRIPTION
        drawSectionBanner('ASSET DESCRIPTION');

        const thY = doc.y;
        const colWs = [35, 105, 115, 85, 35, 144]; // Total = 519
        const headers = ['Sr. No.', 'Asset Type (Laptop/Other)', 'Make & Model', 'Serial No. / IMEI No.', 'Qty', 'Accessories Issued (Charger/Bag/Mouse etc.)'];

        let curX = 38;
        doc.rect(38, thY, 519, 22).fill('#1e293b');
        headers.forEach((h, i) => {
            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#ffffff').text(h, curX + 2, thY + 4, { width: colWs[i] - 4, align: 'center' });
            curX += colWs[i];
        });

        let tableRowY = thY + 22;
        assetList.forEach((ast, idx) => {
            let x = 38;
            const rowVals = [
                String(idx + 1),
                ast.asset_type || 'Laptop',
                ast.brand_model || ast.asset_name || 'Dell 15 DC15250',
                ast.serial_number || '4GNZBH4',
                String(ast.quantity || 1),
                ast.accessories || 'Charger, Mouse'
            ];

            doc.rect(38, tableRowY, 519, 20).fill(idx % 2 === 0 ? '#ffffff' : '#f8fafc');

            rowVals.forEach((val, i) => {
                doc.rect(x, tableRowY, colWs[i], 20).strokeColor(tableBorderColor).lineWidth(0.8).stroke();
                doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(val, x + 2, tableRowY + 5, { width: colWs[i] - 4, align: 'center' });
                x += colWs[i];
            });
            tableRowY += 20;
        });

        doc.y = tableRowY + 10;

        // Section 3: ASSET HANDOVER ACKNOWLEDGEMENT AND DECLARATION BY RECIPIENT
        drawSectionBanner('ASSET HANDOVER ACKNOWLEDGEMENT AND DECLARATION BY RECIPIENT');

        const declarations = [
            '1. I hereby acknowledge receipt of the above-mentioned asset(s) in good working order, complete with the accessories listed above.',
            '2. The asset(s) will remain in my possession solely for official use during my engagement with NKD Power Solutions Pvt Ltd, and will not be transferred to any other person without prior written approval.',
            '3. I shall take reasonable and diligent care of the asset(s), keep them password-protected, and ensure they remain in good working condition at all times.',
            '4. I acknowledge that the asset(s) handed over to me are my responsibility until I formally return them to the Company and obtain a return acknowledgement.',
            '5. If the asset(s) are stolen, lost, or damaged due to my negligence while in my care, I will be liable to replace them or reimburse their depreciated value, as determined by the Company, at my own cost. In case of theft or loss, I shall file a police complaint and submit a copy of the FIR/report to the Company within 48 hours of discovery.',
            '6. I will not use the asset(s) for personal purposes, and will not install unauthorized/unlicensed software, alter device configurations, or attempt unauthorized repair without the Company\'s prior written approval.',
            '7. I shall not store, forward, or retain any confidential Company or client data on personal devices/accounts, and shall comply with the Company\'s IT and data-security policy at all times.',
            '8. If I use the asset(s) for any illegal or unauthorized activity, I shall be solely responsible for the consequences, and NKD Power Solutions Pvt Ltd shall bear no liability whatsoever.',
            '9. Upon cessation of my employment/engagement, transfer, or upon request by the Company, I shall immediately return the asset(s) along with all data, accessories, chargers, and original packaging, in good working condition (normal wear and tear excepted).'
        ];

        // Points 1 to 4 on Page 1
        for (let i = 0; i < 4; i++) {
            doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a').text(declarations[i], 38, doc.y, { width: 519, lineGap: 1.5 });
            doc.moveDown(0.35);
        }

        // ==========================================
        // PAGE 2: DECLARATION 5-9, SIGNATURES, RETURN & OFFICE USE
        // ==========================================
        doc.addPage();
        doc.y = 40;

        for (let i = 4; i < declarations.length; i++) {
            doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a').text(declarations[i], 38, doc.y, { width: 519, lineGap: 1.5 });
            doc.moveDown(0.35);
        }

        doc.moveDown(0.8);

        // Handover Signatures Block
        const sigY = doc.y;

        doc.moveTo(38, sigY + 30).lineTo(180, sigY + 30).lineWidth(0.8).strokeColor('#64748b').stroke();
        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text("Recipient's Signature & Name", 38, sigY + 34);

        const hrX = 350;
        if (fs.existsSync(digitalSignPath)) {
            doc.image(digitalSignPath, hrX, sigY - 5, { width: 120 });
            doc.moveTo(hrX, sigY + 30).lineTo(hrX + 140, sigY + 30).lineWidth(0.8).strokeColor('#64748b').stroke();
            doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('(HR)', hrX + 55, sigY + 34);
        } else {
            doc.moveTo(hrX, sigY + 30).lineTo(hrX + 140, sigY + 30).lineWidth(0.8).strokeColor('#64748b').stroke();
            doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('(HR)', hrX + 55, sigY + 34);
        }

        doc.y = sigY + 60;

        // Section 4: ASSET RETURN ACKNOWLEDGEMENT AND DECLARATION BY RECIPIENT
        drawSectionBanner('ASSET RETURN ACKNOWLEDGEMENT AND DECLARATION BY RECIPIENT');
        doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(
            'I hereby confirm that I have returned the above asset(s) to NKD Power Solutions Pvt Ltd in the condition noted below, and that no data, document, or copy relating to the Company has been retained by me in any form.',
            38,
            doc.y,
            { width: 519, lineGap: 1.5 }
        );
        doc.moveDown(1.2);

        const retSigY = doc.y;
        doc.moveTo(38, retSigY + 20).lineTo(180, retSigY + 20).lineWidth(0.8).strokeColor('#64748b').stroke();
        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text("Recipient's Signature & Name", 38, retSigY + 24);

        doc.moveTo(350, retSigY + 20).lineTo(470, retSigY + 20).lineWidth(0.8).strokeColor('#64748b').stroke();
        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Date of Return', 350, retSigY + 24);

        doc.y = retSigY + 48;

        // Section 5: FOR OFFICE USE ONLY
        drawSectionBanner('FOR OFFICE USE ONLY');

        const offY = doc.y;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Asset(s) Received Back By (Name & Designation): ', 38, offY, { continued: true });
        doc.font('Helvetica').text('________________________________________________________');
        doc.moveDown(0.7);

        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Condition on Return: ', 38, doc.y, { continued: true });
        doc.font('Helvetica').text('Good [   ]        Damaged [   ]        Not Returned [   ]');
        doc.moveDown(0.7);

        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Data Wiped / Formatted: ', 38, doc.y, { continued: true });
        doc.font('Helvetica').text('Yes [   ]        No [   ]        N/A [   ]');
        doc.moveDown(0.7);

        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Remarks: ', 38, doc.y, { continued: true });
        doc.font('Helvetica').text('____________________________________________________________________________________');
        doc.moveDown(1.2);

        const offSigY = doc.y;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor).text('Authorized Signatory (Company): _____________________________', 38, offSigY);
        doc.text('Date: ______________', 380, offSigY);

        // Running footers
        const pages = doc.bufferedPageRange();
        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);
            doc.fontSize(7).font('Helvetica-Oblique').fillColor('#94a3b8').text(
                `NKD Power Solutions Pvt Ltd • IT Asset Handover & Accountability Form • Page ${i + 1} of ${pages.count}`,
                38,
                805,
                { align: 'center', width: 519 }
            );
        }
    }

    /**
     * Official Salary Breakup & CTC Structure Annexure
     */
    generateSalaryStructurePdf(employee, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });

                const empCode = employee.employee_code || employee.employee_id || 'EMP';
                const filename = `Salary_Structure_${empCode}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);
                this.buildSalaryStructureDoc(employee, doc);
                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildSalaryStructureDoc(employee, doc) {
        const logoPath = path.join(__dirname, '../assets/nkd_logo.png');
        const digitalSignPath = path.join(__dirname, '../assets/arbaaz_digital_sign.png');

        const parseVal = (val, fallback = 0) => {
            if (val === undefined || val === null || val === '') return fallback;
            const n = parseFloat(val);
            return Number.isNaN(n) ? fallback : n;
        };

        const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || 'Employee';
        const empCode = employee.employee_code || 'EMP';
        const designation = employee.designation || 'Staff / Officer';
        const locationSite = employee.site_name || 'Designated Project Site';
        const dojDate = employee.date_of_joining ? new Date(employee.date_of_joining) : new Date();
        const dojFormatted = dojDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');

        // Salary numbers
        const basicMonthly = parseVal(employee.basic_salary, 15000);
        const hraMonthly = parseVal(employee.hra, Math.round(basicMonthly * 0.40));
        const incentiveMonthly = parseVal(employee.incentive_allowance, 0);
        const specialMonthly = parseVal(employee.special_allowance, 0);
        const otherMonthly = parseVal(employee.other_allowance, 0);
        const grossMonthly = parseVal(employee.gross_salary, basicMonthly + hraMonthly + incentiveMonthly + specialMonthly + otherMonthly);

        // Employer benefits
        const empPfMonthly = (employee.pf_applicable !== false) ? 1800 : 0;
        const empEsicMonthly = (employee.esi_applicable !== false && basicMonthly <= 21000) ? Math.round(grossMonthly * 0.0325) : 0;
        const gratuityMonthly = parseVal(employee.gratuity_amount, Math.round(basicMonthly * 0.05));
        const insuranceMonthly = parseVal(employee.insurance_amount, Math.round(basicMonthly * 0.03));
        const totalBenefitsMonthly = empPfMonthly + empEsicMonthly + gratuityMonthly + insuranceMonthly;
        const totalCtcMonthly = grossMonthly + totalBenefitsMonthly;

        // Employee deductions
        const eePfMonthly = (employee.pf_applicable !== false) ? 1800 : 0;
        const eeEsicMonthly = (employee.esi_applicable !== false && basicMonthly <= 21000) ? Math.round(grossMonthly * 0.0075) : 0;
        const ptMonthly = (employee.pt_applicable !== false) ? 200 : 0;
        const otherDeduction = 0;
        const totalDeductionsMonthly = eePfMonthly + eeEsicMonthly + ptMonthly + otherDeduction;
        const netTakeHomeMonthly = grossMonthly - totalDeductionsMonthly;

        // --- Header ---
        if (fs.existsSync(logoPath)) {
            doc.image(logoPath, 36, 28, { fit: [100, 62] });
        }
        doc.font('Helvetica-Bold').fontSize(11.5).fillColor('#0f172a').text('NKD POWER SOLUTIONS PVT LTD', 200, 28, { align: 'right', width: 358 });
        doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#334155').text('A-41 GROUND FLOOR, PARK ELITE, SEC-85, FARIDABAD, HARYANA-121002', 200, 42, { align: 'right', width: 358 });
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('CIN: U45309HR2021PTC097238 | GSTIN: 06AAECN4896B1Z5 | info@nkdpowersolutions.com', 200, 52, { align: 'right', width: 358 });

        doc.moveTo(36, 68).lineTo(558, 68).lineWidth(1.2).strokeColor('#1e3a8a').stroke();

        // Banner
        doc.rect(36, 74, 522, 22).fill('#1e3a8a');
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text('ANNEXURE - A : SALARY BREAKUP & COMPENSATION STRUCTURE', 36, 80, { align: 'center', width: 522 });

        // Employee Meta Box
        const metaY = 102;
        doc.rect(36, metaY, 522, 48).fill('#f8fafc');
        doc.rect(36, metaY, 522, 48).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Employee Name:', 44, metaY + 6);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(fullName, 120, metaY + 6);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Employee Code:', 320, metaY + 6);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(empCode, 410, metaY + 6);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Designation:', 44, metaY + 20);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(designation, 120, metaY + 20);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Date of Joining:', 320, metaY + 20);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(dojFormatted, 410, metaY + 20);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Location / Site:', 44, metaY + 34);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(locationSite, 120, metaY + 34);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e293b').text('Wage Type:', 320, metaY + 34);
        doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text('Monthly', 410, metaY + 34);

        let tableY = 158;

        const drawTable = (title, headerColor, items, totalLabel, totalMonthly, totalAnnual, isHighlight = false, highlightColor = '#e2e8f0') => {
            // Table Header Bar
            doc.rect(36, tableY, 522, 16).fill(headerColor);
            doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff').text(title.toUpperCase(), 44, tableY + 4);
            doc.text('Monthly (INR)', 360, tableY + 4, { width: 90, align: 'right' });
            doc.text('Annual (INR)', 460, tableY + 4, { width: 90, align: 'right' });
            tableY += 16;

            items.forEach((item, idx) => {
                const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
                doc.rect(36, tableY, 522, 15).fill(bg);
                doc.font('Helvetica').fontSize(7.5).fillColor('#334155');
                doc.text(String(idx + 1), 44, tableY + 4);
                doc.text(item.name, 65, tableY + 4);
                doc.text(`INR ${item.m.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 360, tableY + 4, { width: 90, align: 'right' });
                doc.text(`INR ${item.a.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 460, tableY + 4, { width: 90, align: 'right' });
                tableY += 15;
            });

            // Total Row
            doc.rect(36, tableY, 522, 16).fill(highlightColor);
            doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a');
            doc.text(totalLabel, 65, tableY + 4);
            doc.text(`INR ${totalMonthly.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 360, tableY + 4, { width: 90, align: 'right' });
            doc.text(`INR ${totalAnnual.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 460, tableY + 4, { width: 90, align: 'right' });
            tableY += 16;

            doc.rect(36, tableY - (items.length * 15 + 32), 522, items.length * 15 + 32).strokeColor('#cbd5e1').lineWidth(0.6).stroke();
            tableY += 8;
        };

        // 1. Earnings Table
        const earnings = [
            { name: 'Basic Salary + Dearness Allowance (DA)', m: basicMonthly, a: basicMonthly * 12 },
            { name: 'House Rent Allowance (HRA) [40% of Basic]', m: hraMonthly, a: hraMonthly * 12 },
            { name: 'Incentive Allowance (Fixed)', m: incentiveMonthly, a: incentiveMonthly * 12 },
            { name: 'Special Allowance (Balance Amount)', m: specialMonthly, a: specialMonthly * 12 },
            { name: 'Other Allowance', m: otherMonthly, a: otherMonthly * 12 }
        ];
        drawTable('1. Salary Components & Gross Earnings', '#0369a1', earnings, 'Gross Salary', grossMonthly, grossMonthly * 12, true, '#e0f2fe');

        // 2. Employer Benefits Table
        const benefits = [
            { name: 'Employer PF Contribution (Statutory 12% on INR 15,000 cap)', m: empPfMonthly, a: empPfMonthly * 12 },
            { name: 'Employer ESIC Contribution (3.25% of statutory wage ceiling)', m: empEsicMonthly, a: empEsicMonthly * 12 },
            { name: 'Gratuity (5% of Basic Pay as per Act)', m: gratuityMonthly, a: gratuityMonthly * 12 },
            { name: 'Health Insurance / Other Benefits @3%', m: insuranceMonthly, a: insuranceMonthly * 12 }
        ];
        drawTable('2. Employer Contribution / Benefits', '#0f766e', benefits, 'Total Employer Contribution / Benefits', totalBenefitsMonthly, totalBenefitsMonthly * 12, false, '#ccfbf1');

        // CTC Highlight Banner
        doc.rect(36, tableY, 522, 18).fill('#1e293b');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff').text('TOTAL COST TO COMPANY (CTC = Gross + Employer Benefits)', 44, tableY + 5);
        doc.text(`INR ${totalCtcMonthly.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 360, tableY + 5, { width: 90, align: 'right' });
        doc.text(`INR ${(totalCtcMonthly * 12).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 460, tableY + 5, { width: 90, align: 'right' });
        tableY += 26;

        // 3. Employee Deductions Table
        const deductions = [
            { name: 'Employee PF Contribution (Statutory 12% on INR 15,000 cap)', m: eePfMonthly, a: eePfMonthly * 12 },
            { name: 'Employee ESIC Contribution (0.75% of statutory wage ceiling)', m: eeEsicMonthly, a: eeEsicMonthly * 12 },
            { name: 'Professional Tax (PT)', m: ptMonthly, a: ptMonthly * 12 },
            { name: 'Other Deduction', m: otherDeduction, a: otherDeduction * 12 }
        ];
        drawTable('3. Employee Statutory Deductions', '#b91c1c', deductions, 'Total Statutory Deductions', totalDeductionsMonthly, totalDeductionsMonthly * 12, false, '#fee2e2');

        // Net Take Home Banner
        doc.rect(36, tableY, 522, 20).fill('#047857');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff').text('NET TAKE HOME SALARY (Monthly In-Hand Credit)', 44, tableY + 5.5);
        doc.text(`INR ${netTakeHomeMonthly.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 360, tableY + 5.5, { width: 90, align: 'right' });
        doc.text(`INR ${(netTakeHomeMonthly * 12).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 460, tableY + 5.5, { width: 90, align: 'right' });
        tableY += 28;

        // Bank Account Details Box
        doc.rect(36, tableY, 522, 34).fill('#f1f5f9');
        doc.rect(36, tableY, 522, 34).strokeColor('#cbd5e1').lineWidth(0.6).stroke();
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1e293b').text('Salary Disbursement Account:', 44, tableY + 5);
        doc.font('Helvetica').fontSize(7.5).fillColor('#334155');
        const bankStr = `Bank: ${employee.bank_name || 'As per bank records'}  |  Account No: ${employee.account_number || 'As per record'}  |  IFSC: ${employee.ifsc_code || 'As per record'}  |  PAN: ${employee.pan_number || 'As per record'}  |  UAN: ${employee.uan_number || 'As per record'}`;
        doc.text(bankStr, 44, tableY + 16, { width: 506 });
        tableY += 42;

        // Signatures Block
        const sigY = tableY;
        if (fs.existsSync(digitalSignPath)) {
            doc.image(digitalSignPath, 44, sigY, { width: 110 });
        }
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('For NKD POWER SOLUTIONS PVT LTD', 44, sigY + 36);
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('Authorized Signatory / HR Department', 44, sigY + 48);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('Employee Acceptance', 360, sigY + 36);
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('I accept the above salary structure & terms.', 360, sigY + 48);
        doc.text('Signature: ___________________________', 360, sigY + 62);

        // Footer
        doc.fontSize(7).font('Helvetica-Oblique').fillColor('#94a3b8').text(
            'Official Compensation Annexure issued by NKD Power Solutions Pvt Ltd • NKD CRM',
            36,
            806,
            { align: 'center', width: 522 }
        );
    }

    /**
     * Full & Final (F&F) Settlement Statement PDF
     */
    generateFnfSettlementPdf(settlement, res) {
        return new Promise((resolve, reject) => {
            try {
                const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });

                const code = settlement.settlement_code || settlement.employee_code || settlement.settlement_id || 'FNF';
                const filename = `FF_Settlement_${code}.pdf`;

                if (typeof res.setHeader === 'function') {
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
                }

                doc.pipe(res);
                this.buildFnfSettlementDoc(settlement, doc);
                doc.end();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    buildFnfSettlementDoc(settlement, doc) {
        const logoPath = path.join(__dirname, '../assets/nkd_logo.png');
        const digitalSignPath = path.join(__dirname, '../assets/arbaaz_digital_sign.png');

        const empName = settlement.employee_name || 'Zulfikar Ahmad';
        const designation = settlement.designation || 'EHS Officer';
        const siteName = settlement.site_name || 'Sify Rabale';
        const dojStr = settlement.date_of_joining ? new Date(settlement.date_of_joining).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.') : '01.02.2026';
        const dolStr = settlement.date_of_leaving ? new Date(settlement.date_of_leaving).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.') : '07.06.2026';
        const reason = settlement.reason_for_leaving || 'Termination';
        const noticeReq = settlement.notice_required_days || 20;
        const noticeServed = settlement.notice_served_days || 6;
        const lastBasic = parseFloat(settlement.last_drawn_basic) || 15000;
        const lastGross = parseFloat(settlement.last_drawn_gross) || 30000;
        const serviceDays = settlement.total_service_days || 127;
        const uan = settlement.uan_number || '102287083990';

        const parseVal = (val, fallback = 0) => {
            if (val === undefined || val === null || val === '') return fallback;
            const n = parseFloat(val);
            return Number.isNaN(n) ? fallback : n;
        };

        const proRataSalary = parseVal(settlement.pro_rata_salary, 0);
        const leaveEncashment = parseVal(settlement.leave_encashment, 0);
        const bonus = parseVal(settlement.bonus_amount, 0);
        const arrears = parseVal(settlement.arrears_amount, 0);
        const gratuity = parseVal(settlement.gratuity_amount, 0);
        const otherDues = parseVal(settlement.other_dues, 0);
        const totalEarnings = proRataSalary + leaveEncashment + bonus + arrears + gratuity + otherDues;

        const pf = parseVal(settlement.pf_deduction, 0);
        const esic = parseVal(settlement.esi_deduction, 0);
        const pt = parseVal(settlement.pt_deduction, 0);
        const tds = parseVal(settlement.tds_deduction, 0);
        const noticeRecovery = parseVal(settlement.notice_pay_recovery, 0);
        const loanRecovery = parseVal(settlement.loan_recovery, 0);
        const damageRecovery = parseVal(settlement.damage_recovery, 0);
        const lwf = parseVal(settlement.lwf_deduction, 0);
        const otherDeductions = parseVal(settlement.other_deductions, 0);
        const totalDeductions = pf + esic + pt + tds + noticeRecovery + loanRecovery + damageRecovery + lwf + otherDeductions;

        const netPayable = totalEarnings - totalDeductions;

        // --- Header ---
        if (fs.existsSync(logoPath)) {
            doc.image(logoPath, 36, 28, { fit: [100, 62] });
        }
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text('NKD POWER SOLUTIONS PVT LTD', 200, 26, { align: 'right', width: 358 });
        doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#334155').text('A-41 GROUND FLOOR, PARK ELITE, SEC-85, FARIDABAD, HARYANA-121002', 200, 39, { align: 'right', width: 358 });
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('CIN: U45309HR2021PTC097238 | Email ID: info@nkdpowersolutions.com', 200, 49, { align: 'right', width: 358 });
        doc.text('Mobile: 9313513366, 9358555155', 200, 59, { align: 'right', width: 358 });

        doc.moveTo(36, 72).lineTo(558, 72).lineWidth(1.2).strokeColor('#1e3a8a').stroke();

        let curY = 78;

        // Section: EMPLOYEE DETAILS
        doc.rect(36, curY, 522, 16).fill('#1e3a8a');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff').text('EMPLOYEE DETAILS', 36, curY + 4, { align: 'center', width: 522 });
        curY += 16;

        const empRows = [
            { l1: 'Employee Name', v1: empName, l2: 'Site/Location', v2: siteName },
            { l1: 'Designation', v1: designation, l2: 'Date of Joining', v2: dojStr },
            { l1: 'Reason for Leaving', v1: reason, l2: 'Date of Leaving', v2: dolStr },
            { l1: 'Notice Period Served (Days)', v1: `${String(noticeServed).padStart(2, '0')} days served (${noticeReq} days required)`, l2: 'Last Drawn Basic Salary (Rs.)', v2: lastBasic.toLocaleString('en-IN') },
            { l1: 'Total Years of Service (Completed)', v1: `${serviceDays} Days (Ineligible for gratuity)`, l2: 'Last Drawn Gross Salary (Rs.)', v2: lastGross.toLocaleString('en-IN') },
            { l1: 'UAN / PF No.', v1: uan, l2: '', v2: '' }
        ];

        empRows.forEach((r, idx) => {
            const rowH = 14;
            const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
            doc.rect(36, curY, 522, rowH).fill(bg);
            doc.rect(36, curY, 522, rowH).strokeColor('#cbd5e1').lineWidth(0.5).stroke();

            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1e293b').text(r.l1, 40, curY + 3.5, { width: 155 });
            doc.font('Helvetica').fontSize(7.5).fillColor('#0f172a').text(r.v1, 195, curY + 3.5, { width: 145 });

            if (r.l2) {
                doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1e293b').text(r.l2, 345, curY + 3.5, { width: 125 });
                doc.font('Helvetica').fontSize(7.5).fillColor('#0f172a').text(r.v2, 470, curY + 3.5, { width: 85, align: 'right' });
            }
            curY += rowH;
        });

        curY += 6;

        // Section: EARNINGS (A)
        doc.rect(36, curY, 522, 15).fill('#0369a1');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff').text('EARNINGS (A)', 42, curY + 3.5);
        doc.text('Amount (Rs.)', 450, curY + 3.5, { width: 100, align: 'right' });
        curY += 15;

        const earnRows = [
            { no: '1', p: 'Salary for days worked in last month (Pro-Rata)', a: proRataSalary },
            { no: '2', p: 'Earned Leave (EL) Encashment (unavailed balance)', a: leaveEncashment },
            { no: '3', p: 'Bonus (Statutory / Ex-gratia, if applicable)', a: bonus },
            { no: '4', p: 'Arrears (if any)', a: arrears },
            { no: '5', p: 'Gratuity (as computed below, Ref. Section C)', a: gratuity },
            { no: '6', p: 'Other Dues / Reimbursements', a: otherDues }
        ];

        earnRows.forEach((r, idx) => {
            const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
            doc.rect(36, curY, 522, 13).fill(bg);
            doc.font('Helvetica').fontSize(7.5).fillColor('#334155');
            doc.text(r.no, 42, curY + 3);
            doc.text(r.p, 62, curY + 3);
            doc.text(r.a > 0 ? r.a.toLocaleString('en-IN') : '0', 450, curY + 3, { width: 100, align: 'right' });
            curY += 13;
        });

        // Total Earnings
        doc.rect(36, curY, 522, 14).fill('#e0f2fe');
        doc.rect(36, curY, 522, 14).strokeColor('#93c5fd').lineWidth(0.6).stroke();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#0369a1').text('Total Earnings (A)', 62, curY + 3);
        doc.text(totalEarnings.toLocaleString('en-IN'), 450, curY + 3, { width: 100, align: 'right' });
        curY += 19;

        // Section: DEDUCTIONS (B)
        doc.rect(36, curY, 522, 15).fill('#b91c1c');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff').text('DEDUCTIONS (B)', 42, curY + 3.5);
        doc.text('Amount (Rs.)', 450, curY + 3.5, { width: 100, align: 'right' });
        curY += 15;

        const dedRows = [
            { no: '1', p: 'PF Contribution (Employee Share, current month)', a: pf },
            { no: '2', p: 'ESIC Contribution (Employee Share, current month)', a: esic },
            { no: '3', p: 'Professional Tax (PT)', a: pt },
            { no: '4', p: 'TDS (Income Tax, if applicable)', a: tds },
            { no: '5', p: `Notice Pay Recovery (Shortfall in notice period: ${settlement.notice_shortfall_days || 14} days)`, a: noticeRecovery },
            { no: '6', p: 'Loan / Advance Recovery', a: loanRecovery },
            { no: '7', p: 'Damage / Company Property Recovery', a: damageRecovery },
            { no: '8', p: 'LWF (if applicable)', a: lwf },
            { no: '9', p: 'Other Deductions', a: otherDeductions }
        ];

        dedRows.forEach((r, idx) => {
            const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
            doc.rect(36, curY, 522, 13).fill(bg);
            doc.font('Helvetica').fontSize(7.5).fillColor('#334155');
            doc.text(r.no, 42, curY + 3);
            doc.text(r.p, 62, curY + 3);
            doc.text(r.a > 0 ? r.a.toLocaleString('en-IN') : '0', 450, curY + 3, { width: 100, align: 'right' });
            curY += 13;
        });

        // Total Deductions
        doc.rect(36, curY, 522, 14).fill('#fee2e2');
        doc.rect(36, curY, 522, 14).strokeColor('#fca5a5').lineWidth(0.6).stroke();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#b91c1c').text('Total Deductions (B)', 62, curY + 3);
        doc.text(totalDeductions.toLocaleString('en-IN'), 450, curY + 3, { width: 100, align: 'right' });
        curY += 19;

        // Section: GRATUITY CALCULATION (C) — Payment of Gratuity Act, 1972
        doc.rect(36, curY, 522, 15).fill('#334155');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff').text('GRATUITY CALCULATION (C) — Payment of Gratuity Act, 1972', 36, curY + 3.5, { align: 'center', width: 522 });
        curY += 15;

        const isGratuityEligible = serviceDays >= 1825 || gratuity > 0;
        const completedYears = Math.floor(serviceDays / 365);
        const computedGratuity = isGratuityEligible ? Math.min(2000000, Math.round((15 / 26) * lastBasic * completedYears)) : 0;

        const gratRows = [
            { p: 'Eligibility (5 years continuous service completed?)', a: isGratuityEligible ? 'Yes' : 'No' },
            { p: 'Last Drawn Basic + DA (Rs.)', a: lastBasic.toLocaleString('en-IN') },
            { p: 'Completed Years of Service (round off: >6 months = +1 year)', a: String(completedYears) },
            { p: 'Gratuity Formula: (15 / 26) x Last Drawn Basic+DA x Completed Years', a: computedGratuity.toLocaleString('en-IN') },
            { p: 'Gratuity Amount Payable (Rs.)', a: (gratuity || computedGratuity).toLocaleString('en-IN') },
            { p: 'Statutory Ceiling (Rs. 20,00,000 as per Payment of Gratuity Act)', a: '20,00,000' },
            { p: 'Gratuity Payable (lower of computed amount and ceiling)', a: (gratuity || computedGratuity).toLocaleString('en-IN') }
        ];

        gratRows.forEach((r, idx) => {
            const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
            doc.rect(36, curY, 522, 12).fill(bg);
            doc.rect(36, curY, 522, 12).strokeColor('#cbd5e1').lineWidth(0.4).stroke();
            doc.font('Helvetica').fontSize(7).fillColor('#334155').text(r.p, 42, curY + 2.5);
            doc.text(r.a, 450, curY + 2.5, { width: 100, align: 'right' });
            curY += 12;
        });

        // Gratuity note
        doc.font('Helvetica-Oblique').fontSize(6.5).fillColor('#64748b').text(
            'Note: Gratuity applicable only if 5 years continuous service is completed (relaxed to no minimum in case of death/disablement). Carry the "Gratuity Payable" figure above into Earnings row "Gratuity" manually.',
            38, curY + 3, { width: 518 }
        );
        curY += 18;

        // Section: NET SETTLEMENT SUMMARY
        doc.rect(36, curY, 522, 15).fill('#1e3a8a');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff').text('NET SETTLEMENT SUMMARY', 36, curY + 3.5, { align: 'center', width: 522 });
        curY += 15;

        const sumRows = [
            { l: 'Total Earnings (A)', v: totalEarnings.toLocaleString('en-IN'), c: '#0f172a' },
            { l: 'Total Deductions (B)', v: totalDeductions.toLocaleString('en-IN'), c: '#b91c1c' }
        ];
        sumRows.forEach((r) => {
            doc.rect(36, curY, 522, 13).fill('#f8fafc');
            doc.rect(36, curY, 522, 13).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
            doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1e293b').text(r.l, 42, curY + 3);
            doc.fillColor(r.c).text(r.v, 450, curY + 3, { width: 100, align: 'right' });
            curY += 13;
        });

        // Net Amount Payable
        doc.rect(36, curY, 522, 17).fill('#dcfce7');
        doc.rect(36, curY, 522, 17).strokeColor('#86efac').lineWidth(0.8).stroke();
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#166534').text('NET AMOUNT PAYABLE (A - B)', 42, curY + 4.5);
        doc.text(`INR ${netPayable.toLocaleString('en-IN')}`, 450, curY + 4.5, { width: 100, align: 'right' });
        curY += 26;

        // Signatures
        const sigY = curY;
        if (fs.existsSync(digitalSignPath)) {
            doc.image(digitalSignPath, 42, sigY, { width: 100 });
        }
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0f172a').text('For NKD POWER SOLUTIONS PVT LTD', 42, sigY + 32);
        doc.font('Helvetica').fontSize(7).fillColor('#64748b').text('Authorized Signatory / HR Dept', 42, sigY + 42);

        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0f172a').text('Employee Discharge & Acceptance', 350, sigY + 32);
        doc.font('Helvetica').fontSize(7).fillColor('#64748b').text('I hereby confirm full & final settlement receipt without dues.', 350, sigY + 42);
        doc.text('Signature: __________________________', 350, sigY + 54);

        // Footer
        doc.fontSize(6.5).font('Helvetica-Oblique').fillColor('#94a3b8').text(
            'Official Full & Final Settlement Document issued by NKD Power Solutions Pvt Ltd • NKD CRM',
            36, 808, { align: 'center', width: 522 }
        );
    }

    generateInvoiceDocumentPdf(invoiceData, options = {}, res, disposition = 'inline') {
        return new Promise((resolve, reject) => {
            try {
                const mode = String(options.mode || 'SALES').toUpperCase();
                const isVendor = mode === 'VENDOR';
                const doc = new PDFDocument({ margin: 36, size: 'A4' });

                const invNo = String(invoiceData.invoice_number || `INV-${invoiceData.invoice_id || 'DOC'}`);
                const safeFilename = invNo.replace(/[^a-zA-Z0-9._-]/g, '_') + '.pdf';

                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `${disposition === 'attachment' ? 'attachment' : 'inline'}; filename="${safeFilename}"`);

                doc.pipe(res);

                const fmtCur = (v) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                const fmtDate = (d) => {
                    if (!d) return '-';
                    try {
                        const dt = new Date(d);
                        return Number.isNaN(dt.getTime()) ? String(d).slice(0, 10) : dt.toLocaleDateString('en-IN');
                    } catch {
                        return String(d).slice(0, 10);
                    }
                };

                // Header Banner
                doc.rect(36, 32, 523, 56).fill('#0f172a');
                doc.font('Helvetica-Bold').fontSize(15).fillColor('#ffffff').text('NKD POWER SOLUTIONS PVT. LTD.', 48, 42);
                doc.font('Helvetica').fontSize(8).fillColor('#cbd5e1').text('Electrical Engineering & Turnkey Execution • NKD CRM Billing Record', 48, 60);
                doc.font('Helvetica-Bold').fontSize(11).fillColor('#38bdf8').text(
                    isVendor ? 'VENDOR PURCHASE BILL SUMMARY' : 'TAX INVOICE / BILL REGISTER RECORD',
                    300, 44, { width: 247, align: 'right' }
                );
                doc.font('Helvetica').fontSize(8).fillColor('#e2e8f0').text(`Doc Ref: ${invNo}`, 300, 62, { width: 247, align: 'right' });

                let curY = 98;

                // Metadata Grid Box
                doc.roundedRect(36, curY, 523, 86, 4).strokeColor('#cbd5e1').lineWidth(0.75).stroke();
                doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569');

                const partyLabel = isVendor ? 'Vendor / Supplier:' : 'Client / Billed To:';
                const partyName = isVendor ? (invoiceData.vendor_name || '-') : (invoiceData.customer_name || invoiceData.client_name || '-');
                const siteLabel = isVendor ? 'Site / Project:' : 'Project Site:';
                const siteName = invoiceData.site_name || '-';

                const pairsLeft = [
                    ['Invoice / Bill No:', invNo],
                    ['Invoice Date:', fmtDate(invoiceData.invoice_date)],
                    [partyLabel, partyName],
                    [siteLabel, siteName]
                ];
                const pairsRight = [
                    ['PO Reference:', invoiceData.po_number || '-'],
                    ['Due Date:', fmtDate(invoiceData.due_date)],
                    [isVendor ? 'Vendor GSTIN:' : 'Client GSTIN:', (isVendor ? invoiceData.vendor_gstin : invoiceData.customer_gstin) || invoiceData.gstin || '-'],
                    ['Category / Status:', `${invoiceData.category || '-'} / ${invoiceData.status || 'PENDING'}`]
                ];

                pairsLeft.forEach(([k, v], i) => {
                    const rowY = curY + 8 + i * 19;
                    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748b').text(k, 46, rowY);
                    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a').text(String(v).slice(0, 42), 128, rowY, { width: 170 });
                });
                pairsRight.forEach(([k, v], i) => {
                    const rowY = curY + 8 + i * 19;
                    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748b').text(k, 312, rowY);
                    doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(String(v).slice(0, 38), 394, rowY, { width: 158 });
                });

                curY += 98;

                // Line Items Section
                doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1e293b').text('DESCRIPTION OF GOODS / SERVICES & LINE ITEMS', 36, curY);
                curY += 14;

                let items = invoiceData.line_items;
                if (typeof items === 'string') {
                    try { items = JSON.parse(items); } catch { items = []; }
                }
                if (!Array.isArray(items) || items.length === 0) {
                    const baseAmt = Number(invoiceData.basic_amount ?? invoiceData.base_amount ?? 0);
                    items = [{
                        item_no: '1',
                        description: invoiceData.description || `${isVendor ? 'Vendor Supply / Service' : 'Project Billing'} — Ref ${invNo}`,
                        hsn_sac: '-',
                        qty: 1,
                        unit: 'LS',
                        rate: baseAmt,
                        amount: baseAmt
                    }];
                }

                const drawTableHeader = (yPos) => {
                    doc.rect(36, yPos, 523, 18).fill('#1e293b');
                    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#ffffff');
                    doc.text('#', 42, yPos + 5, { width: 22 });
                    doc.text('Description', 66, yPos + 5, { width: 214 });
                    doc.text('HSN/SAC', 282, yPos + 5, { width: 52 });
                    doc.text('Qty', 336, yPos + 5, { width: 38, align: 'right' });
                    doc.text('Unit', 378, yPos + 5, { width: 34, align: 'center' });
                    doc.text('Rate', 414, yPos + 5, { width: 65, align: 'right' });
                    doc.text('Amount', 482, yPos + 5, { width: 70, align: 'right' });
                    return yPos + 18;
                };

                curY = drawTableHeader(curY);

                items.forEach((it, idx) => {
                    const desc = String(it.description || '-');
                    doc.font('Helvetica').fontSize(8);
                    const descH = doc.heightOfString(desc, { width: 212 });
                    const rowH = Math.max(18, Math.ceil(descH) + 8);

                    if (curY + rowH > 720) {
                        doc.addPage();
                        curY = drawTableHeader(36);
                    }

                    doc.rect(36, curY, 523, rowH).fill(idx % 2 === 0 ? '#ffffff' : '#f8fafc');
                    doc.rect(36, curY, 523, rowH).strokeColor('#cbd5e1').lineWidth(0.4).stroke();

                    doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a');
                    doc.text(String(it.item_no || idx + 1), 42, curY + 4, { width: 22 });
                    doc.text(desc, 66, curY + 4, { width: 212 });
                    doc.text(String(it.hsn_sac || '-'), 282, curY + 4, { width: 52 });
                    doc.text(String(it.qty ?? 1), 336, curY + 4, { width: 38, align: 'right' });
                    doc.text(String(it.unit || 'NOS'), 378, curY + 4, { width: 34, align: 'center' });
                    doc.text(Number(it.rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 414, curY + 4, { width: 65, align: 'right' });
                    doc.font('Helvetica-Bold').text(Number(it.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 482, curY + 4, { width: 70, align: 'right' });
                    curY += rowH;
                });

                curY += 12;
                if (curY > 680) {
                    doc.addPage();
                    curY = 40;
                }

                // Financial Totals Summary
                const basicAmt = Number(invoiceData.basic_amount ?? invoiceData.base_amount ?? 0);
                const gstAmt = Number(invoiceData.gst_amount ?? 0);
                const totalAmt = Number(invoiceData.total_amount ?? 0);
                const tdsAmt = Number(invoiceData.tds_deducted ?? invoiceData.tds_amount ?? 0);
                const paidAmt = Number(invoiceData.paid_amount ?? invoiceData.amount_received ?? 0);
                const balanceAmt = Math.max(0, totalAmt - paidAmt - tdsAmt);

                const sumRows = [
                    ['Basic / Taxable Amount', fmtCur(basicAmt)],
                    ['GST / Tax Amount', fmtCur(gstAmt)],
                    ['Gross Total Amount', fmtCur(totalAmt), true],
                    ...(tdsAmt > 0 ? [['TDS Deducted', `- ${fmtCur(tdsAmt)}`]] : []),
                    ['Paid / Received Amount', fmtCur(paidAmt)],
                    ['Balance Outstanding', fmtCur(balanceAmt), true]
                ];

                const boxX = 310;
                const boxW = 249;
                sumRows.forEach(([label, val, isBold], idx) => {
                    const bg = idx === sumRows.length - 1 ? '#eff6ff' : (idx % 2 === 0 ? '#f8fafc' : '#ffffff');
                    doc.rect(boxX, curY, boxW, 18).fill(bg);
                    doc.rect(boxX, curY, boxW, 18).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
                    doc.font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#0f172a').text(label, boxX + 8, curY + 5, { width: 130 });
                    doc.font(isBold ? 'Helvetica-Bold' : 'Helvetica').text(val, boxX + 138, curY + 5, { width: 103, align: 'right' });
                    curY += 18;
                });

                doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#64748b').text(
                    'System-generated summary from NKD CRM. Original uploaded vendor/sales PDF is stored when imported via PDF Upload.',
                    36, curY + 18, { width: 523 }
                );

                doc.end();
                res.on('finish', resolve);
                res.on('error', reject);
            } catch (err) {
                reject(err);
            }
        });
    }

    getMonthName(monthIndex) {
        const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        return months[(parseInt(monthIndex, 10) || 1) - 1] || 'Unknown';
    }
}

module.exports = new PDFService();
