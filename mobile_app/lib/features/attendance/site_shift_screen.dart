import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/common_widgets.dart';

class SiteShiftScreen extends StatefulWidget {
  const SiteShiftScreen({super.key});

  @override
  State<SiteShiftScreen> createState() => _SiteShiftScreenState();
}

class _SiteShiftScreenState extends State<SiteShiftScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _shifts = [];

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
      final res = await ApiClient.instance.dio.get('/shifts');
      _shifts = ((res.data['data'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _showCreateShiftDialog() async {
    final nameCtrl = TextEditingController();
    final startCtrl = TextEditingController(text: '09:00');
    final endCtrl = TextEditingController(text: '18:00');

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Shift'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Shift Name')),
            const SizedBox(height: 10),
            TextField(controller: startCtrl, decoration: const InputDecoration(labelText: 'Start Time (HH:MM)')),
            const SizedBox(height: 10),
            TextField(controller: endCtrl, decoration: const InputDecoration(labelText: 'End Time (HH:MM)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                await ApiClient.instance.dio.post('/shifts', data: {
                  'shift_name': nameCtrl.text.trim(),
                  'start_time': startCtrl.text.trim(),
                  'end_time': endCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Shift created');
                  _load();
                }
              } catch (e) {
                if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
              }
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _showCreateShiftDialog,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Add Shift'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ErrorRetryWidget(message: _error!, onRetry: _load)
              : _shifts.isEmpty
                  ? const EmptyStateWidget(icon: Icons.schedule_rounded, title: 'No shifts configured')
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                        itemCount: _shifts.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (ctx, i) {
                          final s = _shifts[i];
                          return EnterpriseCard(
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(color: AppColors.primary50, borderRadius: BorderRadius.circular(12)),
                                  child: const Icon(Icons.access_time_filled_rounded, color: AppColors.primary600),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text((s['shift_name'] ?? s['name'] ?? 'Shift').toString(),
                                          style: const TextStyle(fontWeight: FontWeight.w700)),
                                      Text('${s['start_time'] ?? ''} - ${s['end_time'] ?? ''}',
                                          style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted)),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}
