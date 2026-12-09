import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key});

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _logs = [];
  DateTime _startDate = DateTime.now().subtract(const Duration(days: 7));
  DateTime _endDate = DateTime.now();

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
      final df = DateFormat('yyyy-MM-dd');
      final res = await ApiClient.instance.dio.get(
        '/daily-attendance/list',
        queryParameters: {
          'startDate': df.format(_startDate),
          'endDate': df.format(_endDate),
        },
      );
      final List raw = (res.data['data'] ?? []) as List;
      _logs = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickDateRange() async {
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2024),
      lastDate: DateTime(2030),
      initialDateRange: DateTimeRange(start: _startDate, end: _endDate),
    );
    if (picked != null) {
      setState(() {
        _startDate = picked.start;
        _endDate = picked.end;
      });
      _load();
    }
  }

  Future<void> _importExcel(String endpoint, String label) async {
    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['xlsx', 'xls', 'csv'],
    );
    if (result == null || result.files.single.path == null) return;
    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(result.files.single.path!, filename: result.files.single.name),
      });
      await ApiClient.instance.dio.post(endpoint, data: formData);
      if (mounted) {
        showAppSnack(context, '$label imported successfully');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _showManualEntryDialog() async {
    final empIdCtrl = TextEditingController();
    final dateCtrl = TextEditingController(text: DateFormat('yyyy-MM-dd').format(DateTime.now()));
    final inCtrl = TextEditingController(text: '09:30');
    final outCtrl = TextEditingController(text: '18:30');
    final remarksCtrl = TextEditingController();
    String status = 'PRESENT';

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text('Manual Attendance Entry', style: TextStyle(fontWeight: FontWeight.w700)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: empIdCtrl, decoration: const InputDecoration(labelText: 'Employee ID / Code')),
                const SizedBox(height: 10),
                TextField(controller: dateCtrl, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)')),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: status,
                  decoration: const InputDecoration(labelText: 'Status'),
                  items: ['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE']
                      .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                      .toList(),
                  onChanged: (v) => setS(() => status = v ?? 'PRESENT'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: TextField(controller: inCtrl, decoration: const InputDecoration(labelText: 'Check In'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: outCtrl, decoration: const InputDecoration(labelText: 'Check Out'))),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(controller: remarksCtrl, decoration: const InputDecoration(labelText: 'Remarks')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                try {
                  await ApiClient.instance.dio.post('/daily-attendance/manual', data: {
                    'employee_id': int.tryParse(empIdCtrl.text.trim()) ?? empIdCtrl.text.trim(),
                    'date': dateCtrl.text.trim(),
                    'status': status,
                    'check_in': inCtrl.text.trim(),
                    'check_out': outCtrl.text.trim(),
                    'remarks': remarksCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) {
                    showAppSnack(context, 'Attendance recorded');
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
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canCreate = auth.hasPermission('ATTENDANCE', 'can_create');
    final df = DateFormat('dd MMM');

    return Scaffold(
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: _showManualEntryDialog,
              icon: const Icon(Icons.edit_calendar_rounded),
              label: const Text('Manual Entry'),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _pickDateRange,
                    icon: const Icon(Icons.date_range_rounded, size: 18),
                    label: Text('${df.format(_startDate)} - ${df.format(_endDate)}'),
                  ),
                ),
                if (canCreate) ...[
                  const SizedBox(width: 8),
                  PopupMenuButton<String>(
                    icon: const Icon(Icons.upload_file_rounded),
                    onSelected: (v) {
                      if (v == 'muster') _importExcel('/daily-attendance/import', 'Muster Roll');
                      if (v == 'bio') _importExcel('/biometric/import', 'Biometric Logs');
                    },
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: 'muster', child: Text('Import Excel Muster')),
                      PopupMenuItem(value: 'bio', child: Text('Import Biometric Logs')),
                    ],
                  ),
                ],
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? ErrorRetryWidget(message: _error!, onRetry: _load)
                    : _logs.isEmpty
                        ? const EmptyStateWidget(
                            icon: Icons.event_busy_rounded,
                            title: 'No attendance records',
                            message: 'No logs found for the selected date range.',
                          )
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView.separated(
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 90),
                              itemCount: _logs.length,
                              separatorBuilder: (_, _) => const SizedBox(height: 10),
                              itemBuilder: (ctx, i) {
                                final log = _logs[i];
                                return EnterpriseCard(
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              (log['full_name'] ?? log['employee_code'] ?? 'Employee').toString(),
                                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              '${Formatters.date(log['date'])} • In: ${log['check_in'] ?? '—'} • Out: ${log['check_out'] ?? '—'}',
                                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                            ),
                                          ],
                                        ),
                                      ),
                                      StatusBadge((log['status'] ?? 'PRESENT').toString()),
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
