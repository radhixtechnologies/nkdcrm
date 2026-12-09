import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/common_widgets.dart';

class VendorsScreen extends StatefulWidget {
  const VendorsScreen({super.key});

  @override
  State<VendorsScreen> createState() => _VendorsScreenState();
}

class _VendorsScreenState extends State<VendorsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _vendors = [];
  List<Map<String, dynamic>> _agreements = [];

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 2, vsync: this);
    _load();
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ApiClient.instance.dio.get('/vendors'),
        ApiClient.instance.dio.get('/vendors/agreements'),
      ]);
      _vendors = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _agreements = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addVendorDialog() async {
    final nameCtrl = TextEditingController();
    final gstCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Vendor'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Vendor Name')),
            const SizedBox(height: 10),
            TextField(controller: gstCtrl, decoration: const InputDecoration(labelText: 'GSTIN')),
            const SizedBox(height: 10),
            TextField(controller: phoneCtrl, decoration: const InputDecoration(labelText: 'Phone')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/vendors', data: {
                  'vendor_name': nameCtrl.text.trim(),
                  'gstin': gstCtrl.text.trim().toUpperCase(),
                  'phone': phoneCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Vendor added');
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
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addVendorDialog,
        icon: const Icon(Icons.add_business_rounded),
        label: const Text('Add Vendor'),
      ),
      body: Column(
        children: [
          TabBar(
            controller: _tabCtrl,
            labelColor: AppColors.primary600,
            unselectedLabelColor: AppColors.textMuted,
            tabs: const [
              Tab(text: 'Vendors'),
              Tab(text: 'Agreements'),
            ],
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? ErrorRetryWidget(message: _error!, onRetry: _load)
                    : TabBarView(
                        controller: _tabCtrl,
                        children: [
                          _vendors.isEmpty
                              ? const EmptyStateWidget(icon: Icons.storefront_rounded, title: 'No vendors')
                              : RefreshIndicator(
                                  onRefresh: _load,
                                  child: ListView.separated(
                                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                                    itemCount: _vendors.length,
                                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                                    itemBuilder: (ctx, i) {
                                      final v = _vendors[i];
                                      return EnterpriseCard(
                                        child: ListTile(
                                          contentPadding: EdgeInsets.zero,
                                          title: Text((v['vendor_name'] ?? v['name'] ?? 'Vendor').toString(),
                                              style: const TextStyle(fontWeight: FontWeight.w700)),
                                          subtitle: Text('GST: ${v['gstin'] ?? '—'} • ${v['phone'] ?? v['mobile'] ?? ''}'),
                                          trailing: StatusBadge((v['status'] ?? 'ACTIVE').toString()),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                          _agreements.isEmpty
                              ? const EmptyStateWidget(icon: Icons.handshake_outlined, title: 'No agreements')
                              : ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _agreements.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final a = _agreements[i];
                                    return EnterpriseCard(
                                      child: ListTile(
                                        contentPadding: EdgeInsets.zero,
                                        title: Text((a['agreement_title'] ?? a['vendor_name'] ?? 'Agreement').toString(),
                                            style: const TextStyle(fontWeight: FontWeight.w700)),
                                        subtitle: Text((a['scope'] ?? a['description'] ?? '').toString()),
                                        trailing: StatusBadge((a['status'] ?? 'ACTIVE').toString()),
                                      ),
                                    );
                                  },
                                ),
                        ],
                      ),
          ),
        ],
      ),
    );
  }
}
