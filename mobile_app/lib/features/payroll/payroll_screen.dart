import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class PayrollScreen extends StatefulWidget {
  const PayrollScreen({super.key});

  @override
  State<PayrollScreen> createState() => _PayrollScreenState();
}

class _PayrollScreenState extends State<PayrollScreen> {
  bool _loading = true;
  String? _error;
  int _month = DateTime.now().month;
  int _year = DateTime.now().year;
  List<Map<String, dynamic>> _records = [];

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
      final auth = context.read<AuthProvider>();
      final res = auth.isEmployee
          ? await ApiClient.instance.dio.get('/payroll/my-history', queryParameters: {'year': _year})
          : await ApiClient.instance.dio.get('/payroll/list', queryParameters: {'month': _month, 'year': _year});
      final List raw = (res.data['data'] ?? []) as List;
      _records = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _generatePayroll() async {
    try {
      await ApiClient.instance.dio.post('/payroll/generate', data: {'month': _month, 'year': _year});
      if (mounted) {
        showAppSnack(context, 'Payroll generated for $_month/$_year');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _finalizeAll() async {
    final ids = _records.where((r) => (r['status'] ?? '').toString().toUpperCase() != 'PAID').map((r) => r['id']).toList();
    if (ids.isEmpty) {
      showAppSnack(context, 'All payroll records are already finalized');
      return;
    }
    try {
      await ApiClient.instance.dio.post('/payroll/finalize', data: {'payroll_ids': ids});
      if (mounted) {
        showAppSnack(context, 'Payroll finalized');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canCreate = auth.hasPermission('PAYROLL', 'can_create');
    final canExport = auth.hasPermission('PAYROLL', 'can_export');

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Row(
            children: [
              if (!auth.isEmployee) ...[
                Expanded(
                  child: DropdownButtonFormField<int>(
                    initialValue: _month,
                    decoration: const InputDecoration(labelText: 'Month'),
                    items: List.generate(12, (i) => i + 1)
                        .map((m) => DropdownMenuItem(value: m, child: Text('Month $m')))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) {
                        setState(() => _month = v);
                        _load();
                      }
                    },
                  ),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: DropdownButtonFormField<int>(
                  initialValue: _year,
                  decoration: const InputDecoration(labelText: 'Year'),
                  items: [2025, 2026, 2027].map((y) => DropdownMenuItem(value: y, child: Text('$y'))).toList(),
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _year = v);
                      _load();
                    }
                  },
                ),
              ),
              if (canCreate || canExport)
                PopupMenuButton<String>(
                  icon: const Icon(Icons.more_vert_rounded),
                  onSelected: (val) {
                    if (val == 'generate') _generatePayroll();
                    if (val == 'finalize') _finalizeAll();
                    if (val == 'excel') {
                      FileDownloader.downloadAndOpen(
                        context,
                        endpoint: '/payroll/export/excel?month=$_month&year=$_year',
                        fileName: 'payroll_${_month}_$_year.xlsx',
                      );
                    }
                    if (val == 'neft') {
                      FileDownloader.downloadAndOpen(
                        context,
                        endpoint: '/payroll/export/bank-neft?month=$_month&year=$_year',
                        fileName: 'bank_neft_${_month}_$_year.xlsx',
                      );
                    }
                    if (val == 'wage') {
                      FileDownloader.downloadAndOpen(
                        context,
                        endpoint: '/payroll/export/client-wage-sheet?month=$_month&year=$_year',
                        fileName: 'client_wage_sheet_${_month}_$_year.xlsx',
                      );
                    }
                  },
                  itemBuilder: (_) => [
                    if (canCreate) const PopupMenuItem(value: 'generate', child: Text('Generate Payroll')),
                    if (canCreate) const PopupMenuItem(value: 'finalize', child: Text('Finalize & Mark Paid')),
                    if (canExport) const PopupMenuItem(value: 'excel', child: Text('Export Payroll Excel')),
                    if (canExport) const PopupMenuItem(value: 'neft', child: Text('Export Bank NEFT')),
                    if (canExport) const PopupMenuItem(value: 'wage', child: Text('Export Client Wage Sheet')),
                  ],
                ),
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
                  ? ErrorRetryWidget(message: _error!, onRetry: _load)
                  : _records.isEmpty
                      ? const EmptyStateWidget(
                          icon: Icons.payments_outlined,
                          title: 'No payroll records',
                          message: 'Generate payroll for this period or select another month.',
                        )
                      : RefreshIndicator(
                          onRefresh: _load,
                          child: ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 80),
                            itemCount: _records.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (ctx, i) {
                              final p = _records[i];
                              final id = p['id'];
                              return EnterpriseCard(
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            (p['full_name'] ?? p['employee_name'] ?? p['employee_code'] ?? 'Employee').toString(),
                                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                                          ),
                                          const SizedBox(height: 3),
                                          Text(
                                            'Gross: ${Formatters.currency(p['gross_earnings'] ?? p['gross_salary'] ?? 0)} • Deductions: ${Formatters.currency(p['total_deductions'] ?? 0)}',
                                            style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                          ),
                                          const SizedBox(height: 4),
                                          Text(
                                            'Net Pay: ${Formatters.currency(p['net_salary'] ?? p['net_pay'] ?? 0)}',
                                            style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.emerald, fontSize: 14),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Column(
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      children: [
                                        StatusBadge((p['status'] ?? 'DRAFT').toString()),
                                        const SizedBox(height: 6),
                                        IconButton(
                                          tooltip: 'Download Payslip PDF',
                                          icon: const Icon(Icons.picture_as_pdf_rounded, color: AppColors.rose),
                                          onPressed: () => FileDownloader.downloadAndOpen(
                                            context,
                                            endpoint: '/payroll/payslip/$id/pdf',
                                            fileName: 'payslip_$id.pdf',
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                        ),
        ),
      ],
    );
  }
}
