import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../widgets/common_widgets.dart';

class AssetsScreen extends StatefulWidget {
  const AssetsScreen({super.key});

  @override
  State<AssetsScreen> createState() => _AssetsScreenState();
}

class _AssetsScreenState extends State<AssetsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _assets = [];
  List<Map<String, dynamic>> _allocations = [];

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
        ApiClient.instance.dio.get('/assets'),
        ApiClient.instance.dio.get('/assets/allocations'),
      ]);
      _assets = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _allocations = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        TabBar(
          controller: _tabCtrl,
          labelColor: AppColors.primary600,
          unselectedLabelColor: AppColors.textMuted,
          tabs: const [
            Tab(text: 'Asset Inventory'),
            Tab(text: 'Allocations'),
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
                        _assets.isEmpty
                            ? const EmptyStateWidget(icon: Icons.inventory_2_outlined, title: 'No assets')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _assets.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final a = _assets[i];
                                    return EnterpriseCard(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((a['asset_name'] ?? a['name'] ?? 'Asset').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('${a['asset_code'] ?? ''} • ${a['category'] ?? ''}',
                                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          StatusBadge((a['status'] ?? 'AVAILABLE').toString()),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                        _allocations.isEmpty
                            ? const EmptyStateWidget(icon: Icons.assignment_ind_outlined, title: 'No allocations')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _allocations.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final al = _allocations[i];
                                    final id = al['id'];
                                    return EnterpriseCard(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((al['asset_name'] ?? 'Asset #$id').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('Issued to: ${al['employee_name'] ?? al['employee_code'] ?? ''}',
                                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          IconButton(
                                            tooltip: 'Handover PDF',
                                            icon: const Icon(Icons.picture_as_pdf_rounded, color: AppColors.rose),
                                            onPressed: () => FileDownloader.downloadAndOpen(
                                              context,
                                              endpoint: '/assets/allocations/$id/handover-form',
                                              fileName: 'handover_$id.pdf',
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                      ],
                    ),
          ),
        ],

    );
  }
}
