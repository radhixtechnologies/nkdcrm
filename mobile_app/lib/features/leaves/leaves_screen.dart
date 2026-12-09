import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class LeavesScreen extends StatefulWidget {
  const LeavesScreen({super.key});

  @override
  State<LeavesScreen> createState() => _LeavesScreenState();
}

class _LeavesScreenState extends State<LeavesScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _types = [];
  List<Map<String, dynamic>> _balances = [];
  List<Map<String, dynamic>> _requests = [];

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
      final auth = context.read<AuthProvider>();
      final code = auth.employeeCode;
      final year = DateTime.now().year;

      final futures = <Future>[
        ApiClient.instance.dio.get('/leave-types'),
        ApiClient.instance.dio.get('/leaves/all-requests'),
        if (code.isNotEmpty)
          ApiClient.instance.dio.get('/leaves/balance/$code', queryParameters: {'year': year}),
      ];

      final results = await Future.wait(futures);
      _types = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _requests = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      if (results.length > 2) {
        _balances = ((results[2].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      }
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _applyLeaveDialog() async {
    if (_types.isEmpty) {
      showAppSnack(context, 'No leave types available', isError: true);
      return;
    }
    int? selectedTypeId = _types.first['id'] as int?;
    final fromCtrl = TextEditingController(text: DateFormat('yyyy-MM-dd').format(DateTime.now()));
    final toCtrl = TextEditingController(text: DateFormat('yyyy-MM-dd').format(DateTime.now()));
    final reasonCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text('Apply for Leave', style: TextStyle(fontWeight: FontWeight.w700)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<int?>(
                  initialValue: selectedTypeId,
                  decoration: const InputDecoration(labelText: 'Leave Type'),
                  items: _types
                      .map((t) => DropdownMenuItem(
                            value: t['id'] as int?,
                            child: Text((t['leave_name'] ?? t['name'] ?? 'Leave').toString()),
                          ))
                      .toList(),
                  onChanged: (v) => setS(() => selectedTypeId = v),
                ),
                const SizedBox(height: 10),
                TextField(controller: fromCtrl, decoration: const InputDecoration(labelText: 'From Date (YYYY-MM-DD)')),
                const SizedBox(height: 10),
                TextField(controller: toCtrl, decoration: const InputDecoration(labelText: 'To Date (YYYY-MM-DD)')),
                const SizedBox(height: 10),
                TextField(controller: reasonCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Reason')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                try {
                  final auth = context.read<AuthProvider>();
                  await ApiClient.instance.dio.post('/leaves/apply', data: {
                    if (auth.employeeCode.isNotEmpty) 'employee_code': auth.employeeCode,
                    'leave_type_id': selectedTypeId,
                    'from_date': fromCtrl.text.trim(),
                    'to_date': toCtrl.text.trim(),
                    'reason': reasonCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) {
                    showAppSnack(context, 'Leave application submitted');
                    _load();
                  }
                } catch (e) {
                  if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
                }
              },
              child: const Text('Submit'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _actionLeave(int id, String action) async {
    try {
      await ApiClient.instance.dio.post('/leaves/$id/$action');
      if (mounted) {
        showAppSnack(context, 'Leave $action successful');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canApprove = auth.hasPermission('LEAVES', 'can_approve');

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _applyLeaveDialog,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Apply Leave'),
      ),
      body: Column(
        children: [
          TabBar(
            controller: _tabCtrl,
            labelColor: AppColors.primary600,
            unselectedLabelColor: AppColors.textMuted,
            tabs: const [
              Tab(text: 'Leave Requests'),
              Tab(text: 'My Balances'),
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
                          _requests.isEmpty
                              ? const EmptyStateWidget(icon: Icons.beach_access_rounded, title: 'No leave requests')
                              : RefreshIndicator(
                                  onRefresh: _load,
                                  child: ListView.separated(
                                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                                    itemCount: _requests.length,
                                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                                    itemBuilder: (ctx, i) {
                                      final r = _requests[i];
                                      final status = (r['status'] ?? 'PENDING').toString().toUpperCase();
                                      final id = r['id'] as int;
                                      return EnterpriseCard(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    (r['employee_name'] ?? r['leave_name'] ?? 'Leave Request').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                                                  ),
                                                ),
                                                StatusBadge(status),
                                              ],
                                            ),
                                            const SizedBox(height: 4),
                                            Text(
                                              '${r['leave_name'] ?? ''} • ${Formatters.date(r['from_date'])} → ${Formatters.date(r['to_date'])} (${r['total_days'] ?? 1}d)',
                                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                            ),
                                            if (r['reason'] != null && r['reason'].toString().isNotEmpty) ...[
                                              const SizedBox(height: 4),
                                              Text(r['reason'].toString(), style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                            ],
                                            if (status == 'PENDING' && canApprove) ...[
                                              const SizedBox(height: 10),
                                              Row(
                                                children: [
                                                  OutlinedButton.icon(
                                                    onPressed: () => _actionLeave(id, 'approve'),
                                                    icon: const Icon(Icons.check_rounded, size: 16, color: AppColors.emerald),
                                                    label: const Text('Approve', style: TextStyle(color: AppColors.emerald)),
                                                  ),
                                                  const SizedBox(width: 8),
                                                  OutlinedButton.icon(
                                                    onPressed: () => _actionLeave(id, 'reject'),
                                                    icon: const Icon(Icons.close_rounded, size: 16, color: AppColors.rose),
                                                    label: const Text('Reject', style: TextStyle(color: AppColors.rose)),
                                                  ),
                                                ],
                                              ),
                                            ],
                                          ],
                                        ),
                                      );
                                    },
                                  ),
                                ),
                          _balances.isEmpty
                              ? const EmptyStateWidget(icon: Icons.account_balance_rounded, title: 'No balance records')
                              : ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _balances.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final b = _balances[i];
                                    return EnterpriseCard(
                                      child: Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text((b['leave_name'] ?? 'Leave').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                                              Text('Opening: ${b['opening_balance'] ?? 0} • Taken: ${b['taken'] ?? 0}',
                                                  style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                            ],
                                          ),
                                          Text(
                                            '${b['available_balance'] ?? b['balance'] ?? 0} left',
                                            style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary600, fontSize: 16),
                                          ),
                                        ],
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
