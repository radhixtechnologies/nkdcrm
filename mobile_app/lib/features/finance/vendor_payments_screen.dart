import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../widgets/common_widgets.dart';

class VendorPaymentsScreen extends StatefulWidget {
  const VendorPaymentsScreen({super.key});

  @override
  State<VendorPaymentsScreen> createState() => _VendorPaymentsScreenState();
}

class _VendorPaymentsScreenState extends State<VendorPaymentsScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _invoices = [];
  Map<String, dynamic> _stats = {};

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
      final results = await Future.wait([
        ApiClient.instance.dio.get('/vendor-payments/invoices'),
        ApiClient.instance.dio.get('/vendor-payments/stats'),
      ]);
      _invoices = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _stats = Map<String, dynamic>.from((results[1].data['data'] ?? {}) as Map);
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _payVendor(int id) async {
    final amountCtrl = TextEditingController();
    final refCtrl = TextEditingController();
    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Record Vendor Payment'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (₹)')),
            const SizedBox(height: 10),
            TextField(controller: refCtrl, decoration: const InputDecoration(labelText: 'UTR / Payment Ref')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/vendor-payments/invoices/$id/payments', data: {
                  'amount': num.tryParse(amountCtrl.text) ?? 0,
                  'reference_number': refCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Vendor payment recorded');
                  _load();
                }
              } catch (e) {
                if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: KpiCard(
                  label: 'Total Payable',
                  value: Formatters.currency(_stats['totalPayable'] ?? _stats['total_payable'] ?? 0),
                  icon: Icons.account_balance_wallet_rounded,
                  accentColor: AppColors.amber,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: KpiCard(
                  label: 'Paid',
                  value: Formatters.currency(_stats['totalPaid'] ?? _stats['total_paid'] ?? 0),
                  icon: Icons.check_circle_rounded,
                  accentColor: AppColors.emerald,
                ),
              ),
              IconButton(
                tooltip: 'Export Excel',
                icon: const Icon(Icons.download_rounded),
                onPressed: () => FileDownloader.downloadAndOpen(
                  context,
                  endpoint: '/vendor-payments/export/excel',
                  fileName: 'vendor_payments_fy26_27.xlsx',
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
                  ? ErrorRetryWidget(message: _error!, onRetry: _load)
                  : _invoices.isEmpty
                      ? const EmptyStateWidget(icon: Icons.account_balance_wallet_outlined, title: 'No vendor bills')
                      : RefreshIndicator(
                          onRefresh: _load,
                          child: ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 80),
                            itemCount: _invoices.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (ctx, i) {
                              final inv = _invoices[i];
                              final id = inv['id'] as int;
                              return EnterpriseCard(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Expanded(
                                          child: Text(
                                            '${inv['vendor_name'] ?? 'Vendor'} • ${inv['invoice_number'] ?? '#$id'}',
                                            style: const TextStyle(fontWeight: FontWeight.w700),
                                          ),
                                        ),
                                        StatusBadge((inv['status'] ?? 'PENDING').toString()),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      'Amount: ${Formatters.currency(inv['total_amount'] ?? inv['amount'] ?? 0)} • Due: ${Formatters.date(inv['due_date'])}',
                                      style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                    ),
                                    const SizedBox(height: 8),
                                    Row(
                                      children: [
                                        ActionChip(
                                          avatar: const Icon(Icons.picture_as_pdf_rounded, size: 15, color: AppColors.rose),
                                          label: const Text('PDF'),
                                          onPressed: () => FileDownloader.downloadAndOpen(
                                            context,
                                            endpoint: '/vendor-payments/invoices/$id/pdf',
                                            fileName: 'vendor_bill_$id.pdf',
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        ActionChip(
                                          avatar: const Icon(Icons.payments_rounded, size: 15, color: AppColors.emerald),
                                          label: const Text('Pay'),
                                          onPressed: () => _payVendor(id),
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
