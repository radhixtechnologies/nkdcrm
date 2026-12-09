import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class EmployeeDetailsScreen extends StatefulWidget {
  final String employeeId;
  const EmployeeDetailsScreen({super.key, required this.employeeId});

  @override
  State<EmployeeDetailsScreen> createState() => _EmployeeDetailsScreenState();
}

class _EmployeeDetailsScreenState extends State<EmployeeDetailsScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic> _emp = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ApiClient.instance.dio.get('/employees/${widget.employeeId}');
      _emp = Map<String, dynamic>.from((res.data['data'] ?? {}) as Map);
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _resetPassword() async {
    final code = (_emp['employee_code'] ?? widget.employeeId).toString();
    try {
      final res = await ApiClient.instance.dio.post('/employees/$code/reset-password');
      final tempPass = res.data['data']?['temporary_password'] ?? 'Updated';
      if (mounted) {
        showDialog(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Password Reset'),
            content: SelectableText('Temporary Password: $tempPass'),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
          ),
        );
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final id = (_emp['id'] ?? widget.employeeId).toString();
    final code = (_emp['employee_code'] ?? widget.employeeId).toString();

    return Scaffold(
      appBar: AppBar(
        title: Text((_emp['full_name'] ?? widget.employeeId).toString()),
        actions: [
          if (auth.hasPermission('EMPLOYEES', 'can_update'))
            IconButton(
              icon: const Icon(Icons.edit_rounded),
              onPressed: () async {
                await context.push('/employees/$code/edit');
                _load();
              },
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ErrorRetryWidget(message: _error!, onRetry: _load)
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    HeroBanner(
                      badge: _emp['status']?.toString() ?? 'ACTIVE',
                      title: (_emp['full_name'] ?? 'Employee').toString(),
                      subtitle: '$code • ${_emp['designation'] ?? ''} • ${_emp['department'] ?? ''}',
                      actions: [
                        if (auth.isAdmin)
                          OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: Colors.white,
                              side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
                            ),
                            onPressed: _resetPassword,
                            icon: const Icon(Icons.key_rounded, size: 16),
                            label: const Text('Reset Password'),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    EnterpriseCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Employment & Compensation', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                          const Divider(height: 20),
                          _row('Site', (_emp['site_name'] ?? '—').toString()),
                          _row('Category', (_emp['category'] ?? '—').toString()),
                          _row('Salary Type', (_emp['salary_type'] ?? 'MONTHLY').toString()),
                          _row('Basic Salary', Formatters.currency(_emp['basic_salary'] ?? 0)),
                          _row('HRA', Formatters.currency(_emp['hra'] ?? 0)),
                          _row('Gross Salary', Formatters.currency(_emp['gross_salary'] ?? 0)),
                          _row('DOJ', Formatters.date(_emp['doj'])),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    EnterpriseCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Contact, Bank & KYC', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                          const Divider(height: 20),
                          _row('Email', (_emp['email'] ?? '—').toString()),
                          _row('Mobile', (_emp['mobile'] ?? '—').toString()),
                          _row('Bank', (_emp['bank_name'] ?? '—').toString()),
                          _row('Account No', (_emp['account_number'] ?? '—').toString()),
                          _row('IFSC', (_emp['ifsc_code'] ?? '—').toString()),
                          _row('PAN', (_emp['pan_number'] ?? '—').toString()),
                          _row('Aadhaar', (_emp['aadhaar_number'] ?? '—').toString()),
                          _row('UAN', (_emp['uan_number'] ?? '—').toString()),
                          _row('ESI', (_emp['esi_number'] ?? '—').toString()),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    EnterpriseCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Official Letters & PDFs', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _pdfBtn(context, 'OSH Appointment', '/employees/$id/osh-appointment-letter', '${code}_osh_appointment.pdf'),
                              _pdfBtn(context, 'Integrity NDA', '/employees/$id/integrity-agreement', '${code}_integrity.pdf'),
                              _pdfBtn(context, 'Joining Letter', '/employees/$id/staff-joining-letter', '${code}_joining.pdf'),
                              _pdfBtn(context, 'Salary Structure', '/employees/$id/salary-structure-pdf', '${code}_salary_structure.pdf'),
                              _pdfBtn(context, 'Asset Handover', '/employees/$id/asset-handover-form', '${code}_asset_handover.pdf'),
                              _pdfBtn(context, 'F&F Settlement', '/employees/$id/fnf-settlement-pdf', '${code}_fnf.pdf'),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 40),
                  ],
                ),
    );
  }

  Widget _pdfBtn(BuildContext context, String label, String endpoint, String fileName) {
    return OutlinedButton.icon(
      onPressed: () => FileDownloader.downloadAndOpen(context, endpoint: endpoint, fileName: fileName),
      icon: const Icon(Icons.picture_as_pdf_rounded, size: 16, color: AppColors.rose),
      label: Text(label, style: const TextStyle(fontSize: 12)),
    );
  }

  Widget _row(String k, String v) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(k, style: const TextStyle(color: AppColors.textMuted, fontSize: 13)),
          Flexible(child: Text(v, textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13))),
        ],
      ),
    );
  }
}
