import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class EmployeesScreen extends StatefulWidget {
  const EmployeesScreen({super.key});

  @override
  State<EmployeesScreen> createState() => _EmployeesScreenState();
}

class _EmployeesScreenState extends State<EmployeesScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _employees = [];
  String _search = '';
  String _statusFilter = 'ALL';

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
      final res = await ApiClient.instance.dio.get('/employees');
      final List raw = (res.data['data'] ?? []) as List;
      _employees = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _importExcel() async {
    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['xlsx', 'xls'],
    );
    if (result == null || result.files.single.path == null) return;

    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(
          result.files.single.path!,
          filename: result.files.single.name,
        ),
      });
      await ApiClient.instance.dio.post('/statutory/import-register', data: formData);
      if (mounted) {
        showAppSnack(context, 'Statutory employee register imported');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _deleteEmployee(String code, String name) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete Employee',
      message: 'Move $name ($code) to Recycle Bin?',
      confirmLabel: 'Delete',
    );
    if (!ok) return;

    try {
      await ApiClient.instance.dio.delete('/employees/$code');
      if (mounted) {
        showAppSnack(context, 'Employee deleted');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  List<Map<String, dynamic>> get _filtered {
    return _employees.where((e) {
      final status = (e['status'] ?? 'ACTIVE').toString().toUpperCase();
      if (_statusFilter != 'ALL' && status != _statusFilter) return false;
      if (_search.isEmpty) return true;
      final q = _search.toLowerCase();
      return (e['full_name'] ?? '').toString().toLowerCase().contains(q) ||
          (e['employee_code'] ?? '').toString().toLowerCase().contains(q) ||
          (e['department'] ?? '').toString().toLowerCase().contains(q) ||
          (e['designation'] ?? '').toString().toLowerCase().contains(q);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canCreate = auth.hasPermission('EMPLOYEES', 'can_create');
    final canDelete = auth.hasPermission('EMPLOYEES', 'can_delete');

    return Scaffold(
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: () async {
                await context.push('/employees/new');
                _load();
              },
              icon: const Icon(Icons.person_add_rounded),
              label: const Text('Add Employee'),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        onChanged: (v) => setState(() => _search = v),
                        decoration: const InputDecoration(
                          hintText: 'Search name, NKD code, department...',
                          prefixIcon: Icon(Icons.search_rounded, size: 20),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    PopupMenuButton<String>(
                      icon: const Icon(Icons.more_vert_rounded),
                      onSelected: (val) {
                        if (val == 'template') {
                          FileDownloader.downloadAndOpen(
                            context,
                            endpoint: '/statutory/template/excel',
                            fileName: 'nkd_employee_template.xlsx',
                          );
                        } else if (val == 'import') {
                          _importExcel();
                        }
                      },
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'template', child: Text('Download Excel Template')),
                        PopupMenuItem(value: 'import', child: Text('Import Statutory Register')),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: ['ALL', 'ACTIVE', 'INACTIVE', 'TERMINATED'].map((s) {
                      final selected = _statusFilter == s;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(s),
                          selected: selected,
                          onSelected: (_) => setState(() => _statusFilter = s),
                        ),
                      );
                    }).toList(),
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
                    : _filtered.isEmpty
                        ? const EmptyStateWidget(
                            icon: Icons.people_outline_rounded,
                            title: 'No employees found',
                            message: 'Try adjusting your search or filter.',
                          )
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView.separated(
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 90),
                              itemCount: _filtered.length,
                              separatorBuilder: (_, _) => const SizedBox(height: 10),
                              itemBuilder: (ctx, i) {
                                final emp = _filtered[i];
                                final code = (emp['employee_code'] ?? emp['id'] ?? '').toString();
                                final name = (emp['full_name'] ?? 'Unnamed').toString();
                                return EnterpriseCard(
                                  onTap: () => context.push('/employees/$code'),
                                  child: Row(
                                    children: [
                                      CircleAvatar(
                                        radius: 22,
                                        backgroundColor: AppColors.primary100,
                                        child: Text(
                                          name.isNotEmpty ? name[0].toUpperCase() : 'E',
                                          style: const TextStyle(color: AppColors.primary700, fontWeight: FontWeight.w800),
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    name,
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                                                  ),
                                                ),
                                                StatusBadge((emp['status'] ?? 'ACTIVE').toString()),
                                              ],
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              '$code • ${emp['designation'] ?? 'Staff'}',
                                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              '${emp['department'] ?? 'General'} • ${emp['site_name'] ?? 'HQ'} • ${Formatters.currency(emp['gross_salary'] ?? emp['basic_salary'] ?? 0)}',
                                              style: const TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                                            ),
                                          ],
                                        ),
                                      ),
                                      if (canDelete)
                                        IconButton(
                                          icon: const Icon(Icons.delete_outline_rounded, color: AppColors.rose, size: 20),
                                          onPressed: () => _deleteEmployee(code, name),
                                        ),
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
