import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../widgets/common_widgets.dart';

class ProcurementTrackerScreen extends StatefulWidget {
  const ProcurementTrackerScreen({super.key});

  @override
  State<ProcurementTrackerScreen> createState() => _ProcurementTrackerScreenState();
}

class _ProcurementTrackerScreenState extends State<ProcurementTrackerScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = [];
  String _search = '';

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
      final res = await ApiClient.instance.dio.get('/procurement');
      _items = ((res.data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _importExcel() async {
    final result = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['xlsx', 'xls']);
    if (result == null || result.files.single.path == null) return;
    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(result.files.single.path!, filename: result.files.single.name),
      });
      await ApiClient.instance.dio.post('/procurement/import-excel', data: formData);
      if (mounted) {
        showAppSnack(context, 'GTPL procurement imported');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _addItemDialog() async {
    final nameCtrl = TextEditingController();
    final qtyCtrl = TextEditingController(text: '1');
    final stageCtrl = TextEditingController(text: 'ORDERED');

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add GTPL Material'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Material / Item Name')),
            const SizedBox(height: 10),
            TextField(controller: qtyCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Quantity')),
            const SizedBox(height: 10),
            TextField(controller: stageCtrl, decoration: const InputDecoration(labelText: 'Stage / Status')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/procurement', data: {
                  'item_name': nameCtrl.text.trim(),
                  'quantity': num.tryParse(qtyCtrl.text) ?? 1,
                  'status': stageCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Procurement item added');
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
    final filtered = _items.where((it) {
      if (_search.isEmpty) return true;
      final q = _search.toLowerCase();
      return it.values.any((v) => v.toString().toLowerCase().contains(q));
    }).toList();

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addItemDialog,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Add Material'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    onChanged: (v) => setState(() => _search = v),
                    decoration: const InputDecoration(
                      hintText: 'Search GTPL items, PO, status...',
                      prefixIcon: Icon(Icons.search_rounded),
                    ),
                  ),
                ),
                PopupMenuButton<String>(
                  icon: const Icon(Icons.more_vert_rounded),
                  onSelected: (v) {
                    if (v == 'pdf') {
                      FileDownloader.downloadAndOpen(context, endpoint: '/procurement/export-pdf', fileName: 'gtpl_procurement.pdf');
                    } else if (v == 'template') {
                      FileDownloader.downloadAndOpen(context, endpoint: '/procurement/template/excel', fileName: 'procurement_template.xlsx');
                    } else if (v == 'import') {
                      _importExcel();
                    }
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'pdf', child: Text('Export PDF')),
                    PopupMenuItem(value: 'template', child: Text('Download Excel Template')),
                    PopupMenuItem(value: 'import', child: Text('Import Excel')),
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
                    : filtered.isEmpty
                        ? const EmptyStateWidget(icon: Icons.local_shipping_outlined, title: 'No procurement items')
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView.separated(
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 90),
                              itemCount: filtered.length,
                              separatorBuilder: (_, _) => const SizedBox(height: 10),
                              itemBuilder: (ctx, i) {
                                final item = filtered[i];
                                return EnterpriseCard(
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              (item['item_name'] ?? item['material_name'] ?? 'Material').toString(),
                                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              'Qty: ${item['quantity'] ?? '—'} • PO: ${item['po_number'] ?? '—'} • ${item['site_name'] ?? ''}',
                                              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                                            ),
                                          ],
                                        ),
                                      ),
                                      StatusBadge((item['status'] ?? 'PENDING').toString()),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}
