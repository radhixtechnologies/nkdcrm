import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../widgets/common_widgets.dart';

class InvoicesScreen extends StatefulWidget {
  const InvoicesScreen({super.key});

  @override
  State<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends State<InvoicesScreen> {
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
        ApiClient.instance.dio.get('/invoices'),
        ApiClient.instance.dio.get('/invoices/stats'),
      ]);
      _invoices = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _stats = Map<String, dynamic>.from((results[1].data['data'] ?? {}) as Map);
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _recordPayment(int id) async {
    final amountCtrl = TextEditingController();
    final refCtrl = TextEditingController();
    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Record Invoice Payment'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (₹)')),
            const SizedBox(height: 10),
            TextField(controller: refCtrl, decoration: const InputDecoration(labelText: 'UTR / Reference')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/invoices/$id/payment', data: {
                  'amount': num.tryParse(amountCtrl.text) ?? 0,
                  'reference_number': refCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Payment recorded');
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
                  label: 'Total Billed',
                  value: Formatters.currency(_stats['totalBilled'] ?? _stats['total_billed'] ?? 0),
                  icon: Icons.receipt_long_rounded,
                  accentColor: AppColors.primary600,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: KpiCard(
                  label: 'Received',
                  value: Formatters.currency(_stats['totalReceived'] ?? _stats['total_received'] ?? 0),
                  icon: Icons.check_circle_outline_rounded,
                  accentColor: AppColors.emerald,
                ),
              ),
              IconButton(
                tooltip: 'Export Excel',
                icon: const Icon(Icons.download_rounded),
                onPressed: () => FileDownloader.downloadAndOpen(
                  context,
                  endpoint: '/invoices/export/excel',
                  fileName: 'sales_bill_register.xlsx',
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
                      ? const EmptyStateWidget(icon: Icons.receipt_long_outlined, title: 'No invoices found')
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
                                            '${inv['invoice_number'] ?? 'INV-$id'} • ${inv['client_name'] ?? ''}',
                                            style: const TextStyle(fontWeight: FontWeight.w700),
                                          ),
                                        ),
                                        StatusBadge((inv['status'] ?? 'PENDING').toString()),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      'Total: ${Formatters.currency(inv['total_amount'] ?? 0)} • Date: ${Formatters.date(inv['invoice_date'])}',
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
                                            endpoint: '/invoices/$id/pdf',
                                            fileName: 'invoice_$id.pdf',
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        ActionChip(
                                          avatar: const Icon(Icons.payments_rounded, size: 15, color: AppColors.emerald),
                                          label: const Text('Record Payment'),
                                          onPressed: () => _recordPayment(id),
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
