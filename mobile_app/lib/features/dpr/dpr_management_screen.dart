import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class DprManagementScreen extends StatefulWidget {
  const DprManagementScreen({super.key});

  @override
  State<DprManagementScreen> createState() => _DprManagementScreenState();
}

class _DprManagementScreenState extends State<DprManagementScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _dprs = [];
  List<Map<String, dynamic>> _trenchLogs = [];
  List<Map<String, dynamic>> _concerns = [];
  List<Map<String, dynamic>> _sites = [];

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 3, vsync: this);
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
        ApiClient.instance.dio.get('/dpr'),
        ApiClient.instance.dio.get('/dpr/trench-logs'),
        ApiClient.instance.dio.get('/site-operations/concerns'),
        ApiClient.instance.dio.get('/sites'),
      ]);
      _dprs = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _trenchLogs = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _concerns = ((results[2].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _sites = ((results[3].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createDprDialog() async {
    int? siteId = _sites.isNotEmpty ? _sites.first['id'] as int? : null;
    final dateCtrl = TextEditingController(text: DateTime.now().toIso8601String().split('T').first);
    final summaryCtrl = TextEditingController();
    final manpowerCtrl = TextEditingController(text: '0');

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Create DPR'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_sites.isNotEmpty)
                  DropdownButtonFormField<int?>(
                    initialValue: siteId,
                    decoration: const InputDecoration(labelText: 'Site'),
                    items: _sites
                        .map((s) => DropdownMenuItem(
                              value: s['id'] as int?,
                              child: Text((s['site_name'] ?? s['name'] ?? 'Site').toString()),
                            ))
                        .toList(),
                    onChanged: (v) => setS(() => siteId = v),
                  ),
                const SizedBox(height: 10),
                TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'DPR Date (YYYY-MM-DD)')),
                const SizedBox(height: 10),
                TextField(controller: manpowerCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Total Manpower')),
                const SizedBox(height: 10),
                TextField(controller: summaryCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Work Summary / Progress')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                try {
                  await ApiClient.instance.dio.post('/dpr', data: {
                    'site_id': siteId,
                    'dpr_date': dateCtrl.text.trim(),
                    'total_manpower': int.tryParse(manpowerCtrl.text) ?? 0,
                    'work_summary': summaryCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) {
                    showAppSnack(context, 'DPR created');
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
      ),
    );
  }

  Future<void> _uploadSitePhoto() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.camera, imageQuality: 80);
    if (picked == null) return;
    try {
      final formData = FormData.fromMap({
        'photo': await MultipartFile.fromFile(picked.path, filename: picked.name),
      });
      await ApiClient.instance.dio.post('/dpr/upload-photo', data: formData);
      if (mounted) showAppSnack(context, 'Site photo uploaded');
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _dprAction(int id, String action) async {
    try {
      if (action == 'lock') {
        await ApiClient.instance.dio.patch('/dpr/$id/lock');
      } else {
        await ApiClient.instance.dio.post('/dpr/$id/$action');
      }
      if (mounted) {
        showAppSnack(context, 'DPR $action successful');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canCreate = auth.hasPermission('DPR', 'can_create');
    final canApprove = auth.hasPermission('DPR', 'can_approve');

    return Scaffold(
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: _createDprDialog,
              icon: const Icon(Icons.add_rounded),
              label: const Text('New DPR'),
            )
          : null,
      body: Column(
        children: [
          TabBar(
            controller: _tabCtrl,
            labelColor: AppColors.primary600,
            unselectedLabelColor: AppColors.textMuted,
            tabs: const [
              Tab(text: 'DPR Hub'),
              Tab(text: 'Trench Logs'),
              Tab(text: 'Site Concerns'),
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
                          _buildDprTab(auth, canApprove),
                          _buildTrenchTab(),
                          _buildConcernsTab(),
                        ],
                      ),
          ),
        ],
      ),
    );
  }

  Widget _buildDprTab(AuthProvider auth, bool canApprove) {
    if (_dprs.isEmpty) {
      return const EmptyStateWidget(icon: Icons.assignment_rounded, title: 'No DPRs yet');
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
        itemCount: _dprs.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (ctx, i) {
          final d = _dprs[i];
          final id = d['id'] as int;
          final status = (d['status'] ?? 'SUBMITTED').toString().toUpperCase();
          return EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        '${d['site_name'] ?? 'Site'} • ${Formatters.date(d['dpr_date'])}',
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                      ),
                    ),
                    StatusBadge(status),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  (d['work_summary'] ?? d['remarks'] ?? 'Daily Progress Report').toString(),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    ActionChip(
                      avatar: const Icon(Icons.picture_as_pdf_rounded, size: 15, color: AppColors.rose),
                      label: const Text('PDF'),
                      onPressed: () => FileDownloader.downloadAndOpen(context, endpoint: '/dpr/$id/pdf', fileName: 'dpr_$id.pdf'),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.table_chart_rounded, size: 15, color: AppColors.emerald),
                      label: const Text('Excel'),
                      onPressed: () => FileDownloader.downloadAndOpen(context, endpoint: '/dpr/$id/excel', fileName: 'dpr_$id.xlsx'),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.camera_alt_rounded, size: 15, color: AppColors.primary600),
                      label: const Text('Photo'),
                      onPressed: _uploadSitePhoto,
                    ),
                    if (canApprove && status != 'APPROVED')
                      ActionChip(
                        label: const Text('Approve'),
                        onPressed: () => _dprAction(id, 'approve'),
                      ),
                    if (auth.isSuperAdmin)
                      ActionChip(
                        label: const Text('Lock'),
                        onPressed: () => _dprAction(id, 'lock'),
                      ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildTrenchTab() {
    if (_trenchLogs.isEmpty) {
      return const EmptyStateWidget(icon: Icons.water_drop_outlined, title: 'No trench dewatering logs');
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
        itemCount: _trenchLogs.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (ctx, i) {
          final t = _trenchLogs[i];
          return EnterpriseCard(
            child: ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('${t['site_name'] ?? 'Site'} • ${Formatters.date(t['log_date'] ?? t['date'])}',
                  style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text('Location: ${t['location'] ?? '—'} • Pumps: ${t['pump_count'] ?? 0}'),
              trailing: StatusBadge((t['status'] ?? 'ACTIVE').toString()),
            ),
          );
        },
      ),
    );
  }

  Widget _buildConcernsTab() {
    if (_concerns.isEmpty) {
      return const EmptyStateWidget(icon: Icons.warning_amber_rounded, title: 'No site concerns');
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
        itemCount: _concerns.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (ctx, i) {
          final c = _concerns[i];
          return EnterpriseCard(
            child: ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text((c['title'] ?? c['concern'] ?? 'Site Concern').toString(),
                  style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text('${c['site_name'] ?? ''} • ${c['description'] ?? ''}'),
              trailing: StatusBadge((c['status'] ?? 'OPEN').toString()),
            ),
          );
        },
      ),
    );
  }
}
