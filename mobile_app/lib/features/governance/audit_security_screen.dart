import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class AuditSecurityScreen extends StatefulWidget {
  const AuditSecurityScreen({super.key});

  @override
  State<AuditSecurityScreen> createState() => _AuditSecurityScreenState();
}

class _AuditSecurityScreenState extends State<AuditSecurityScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _logs = [];
  List<Map<String, dynamic>> _trash = [];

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
        ApiClient.instance.dio.get('/audit-logs', queryParameters: {'limit': 50}),
        ApiClient.instance.dio.get('/recycle-bin', queryParameters: {'limit': 50}),
      ]);
      _logs = ((results[0].data['data'] ?? results[0].data['logs'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      _trash = ((results[1].data['data'] ?? results[1].data['items'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _restore(int id) async {
    try {
      await ApiClient.instance.dio.post('/recycle-bin/$id/restore');
      if (mounted) {
        showAppSnack(context, 'Item restored');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _permanentDelete(int id) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Permanent Delete',
      message: 'This item will be permanently erased and cannot be recovered.',
      confirmLabel: 'Erase Forever',
    );
    if (!ok) return;
    try {
      await ApiClient.instance.dio.delete('/recycle-bin/$id/permanent');
      if (mounted) {
        showAppSnack(context, 'Permanently deleted');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    return Column(
      children: [
        TabBar(
          controller: _tabCtrl,
          labelColor: AppColors.primary600,
          unselectedLabelColor: AppColors.textMuted,
          tabs: const [
            Tab(text: 'Forensic Audit Trail'),
            Tab(text: 'Recycle Bin'),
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
                        _logs.isEmpty
                            ? const EmptyStateWidget(icon: Icons.security_rounded, title: 'No audit logs')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _logs.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                                  itemBuilder: (ctx, i) {
                                    final l = _logs[i];
                                    return EnterpriseCard(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                            children: [
                                              StatusBadge((l['action'] ?? 'EVENT').toString()),
                                              Text(Formatters.dateTime(l['created_at']),
                                                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                                            ],
                                          ),
                                          const SizedBox(height: 6),
                                          Text(
                                            '${l['module'] ?? ''} • ${l['user_email'] ?? l['actor_name'] ?? ''}',
                                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                                          ),
                                          if (l['description'] != null)
                                            Text(l['description'].toString(),
                                                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                        _trash.isEmpty
                            ? const EmptyStateWidget(icon: Icons.delete_sweep_outlined, title: 'Recycle Bin is empty')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _trash.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final t = _trash[i];
                                    final id = t['id'] as int;
                                    return EnterpriseCard(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((t['title'] ?? t['record_label'] ?? '${t['module']} #$id').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('Deleted: ${Formatters.dateTime(t['deleted_at'])}',
                                                    style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          IconButton(
                                            tooltip: 'Restore',
                                            icon: const Icon(Icons.restore_from_trash_rounded, color: AppColors.emerald),
                                            onPressed: () => _restore(id),
                                          ),
                                          if (auth.isSuperAdmin)
                                            IconButton(
                                              tooltip: 'Permanent Delete',
                                              icon: const Icon(Icons.delete_forever_rounded, color: AppColors.rose),
                                              onPressed: () => _permanentDelete(id),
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
