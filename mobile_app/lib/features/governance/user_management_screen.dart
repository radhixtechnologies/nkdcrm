import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/common_widgets.dart';

class UserManagementScreen extends StatefulWidget {
  const UserManagementScreen({super.key});

  @override
  State<UserManagementScreen> createState() => _UserManagementScreenState();
}

class _UserManagementScreenState extends State<UserManagementScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _users = [];
  List<Map<String, dynamic>> _roles = [];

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
      final results = await Future.wait([
        ApiClient.instance.dio.get('/users'),
        ApiClient.instance.dio.get('/users/roles'),
      ]);
      _users = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _roles = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleStatus(int userId, bool currentlyActive) async {
    try {
      await ApiClient.instance.dio.put('/users/$userId/status', data: {'is_active': !currentlyActive});
      if (mounted) {
        showAppSnack(context, 'User status updated');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _resetPassword(int userId) async {
    try {
      final res = await ApiClient.instance.dio.post('/users/$userId/reset-password');
      final tempPass = res.data['data']?['temporary_password'] ?? 'Reset complete';
      if (mounted) {
        showDialog(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Temporary Password'),
            content: SelectableText(tempPass.toString()),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
          ),
        );
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _changeRoleDialog(int userId, int? currentRoleId) async {
    int? selected = currentRoleId;
    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Change User Role'),
          content: DropdownButtonFormField<int?>(
            initialValue: selected,
            decoration: const InputDecoration(labelText: 'Role'),
            items: _roles
                .map((r) => DropdownMenuItem(
                      value: r['id'] as int?,
                      child: Text((r['role_name'] ?? r['role_code'] ?? 'Role').toString()),
                    ))
                .toList(),
            onChanged: (v) => setS(() => selected = v),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                try {
                  await ApiClient.instance.dio.put('/users/$userId/role', data: {'role_id': selected});
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) {
                    showAppSnack(context, 'Role updated');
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
    return _loading
        ? const Center(child: CircularProgressIndicator())
        : _error != null
            ? ErrorRetryWidget(message: _error!, onRetry: _load)
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 80),
                  itemCount: _users.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (ctx, i) {
                    final u = _users[i];
                    final id = u['id'] as int;
                    final isActive = u['is_active'] == true;
                    return EnterpriseCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  (u['full_name'] ?? u['email'] ?? 'User').toString(),
                                  style: const TextStyle(fontWeight: FontWeight.w700),
                                ),
                              ),
                              StatusBadge(isActive ? 'ACTIVE' : 'INACTIVE'),
                            ],
                          ),
                          const SizedBox(height: 3),
                          Text('${u['email'] ?? ''} • Role: ${u['role_code'] ?? ''}',
                              style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            children: [
                              ActionChip(
                                label: const Text('Change Role'),
                                onPressed: () => _changeRoleDialog(id, u['role_id'] as int?),
                              ),
                              ActionChip(
                                label: const Text('Reset Password'),
                                onPressed: () => _resetPassword(id),
                              ),
                              ActionChip(
                                label: Text(isActive ? 'Disable' : 'Enable'),
                                onPressed: () => _toggleStatus(id, isActive),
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
}
