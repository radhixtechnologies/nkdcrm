import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/common_widgets.dart';

class SitesScreen extends StatefulWidget {
  const SitesScreen({super.key});

  @override
  State<SitesScreen> createState() => _SitesScreenState();
}

class _SitesScreenState extends State<SitesScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _sites = [];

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
      final res = await ApiClient.instance.dio.get('/sites');
      _sites = ((res.data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addSiteDialog() async {
    final nameCtrl = TextEditingController();
    final codeCtrl = TextEditingController();
    final locCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Site / Branch'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Site Name')),
            const SizedBox(height: 10),
            TextField(controller: codeCtrl, decoration: const InputDecoration(labelText: 'Site Code')),
            const SizedBox(height: 10),
            TextField(controller: locCtrl, decoration: const InputDecoration(labelText: 'Location / City')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/sites', data: {
                  'site_name': nameCtrl.text.trim(),
                  'site_code': codeCtrl.text.trim(),
                  'location': locCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Site created');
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
        onPressed: _addSiteDialog,
        icon: const Icon(Icons.add_location_alt_rounded),
        label: const Text('Add Site'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ErrorRetryWidget(message: _error!, onRetry: _load)
              : _sites.isEmpty
                  ? const EmptyStateWidget(icon: Icons.location_city_rounded, title: 'No sites found')
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                        itemCount: _sites.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (ctx, i) {
                          final s = _sites[i];
                          return EnterpriseCard(
                            child: ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: Container(
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(color: AppColors.primary50, borderRadius: BorderRadius.circular(12)),
                                child: const Icon(Icons.location_city_rounded, color: AppColors.primary600),
                              ),
                              title: Text((s['site_name'] ?? s['name'] ?? 'Site').toString(),
                                  style: const TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: Text('${s['site_code'] ?? ''} • ${s['location'] ?? s['address'] ?? '—'}'),
                              trailing: StatusBadge((s['status'] ?? 'ACTIVE').toString()),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}
