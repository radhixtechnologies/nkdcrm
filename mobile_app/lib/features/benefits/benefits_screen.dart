import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class BenefitsScreen extends StatefulWidget {
  const BenefitsScreen({super.key});

  @override
  State<BenefitsScreen> createState() => _BenefitsScreenState();
}

class _BenefitsScreenState extends State<BenefitsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _reimbursements = [];
  List<Map<String, dynamic>> _policies = [];
  List<Map<String, dynamic>> _perks = [];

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
      final auth = context.read<AuthProvider>();
      final code = auth.employeeCode;
      final results = await Future.wait([
        auth.isEmployee && code.isNotEmpty
            ? ApiClient.instance.dio.get('/reimbursements/my/$code')
            : ApiClient.instance.dio.get('/reimbursements/all'),
        ApiClient.instance.dio.get('/insurance/policies'),
        ApiClient.instance.dio.get('/perks'),
      ]);
      _reimbursements = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _policies = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _perks = ((results[2].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _applyClaimDialog() async {
    final titleCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    final descCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Submit Reimbursement Claim'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Category / Title')),
            const SizedBox(height: 10),
            TextField(controller: amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (₹)')),
            const SizedBox(height: 10),
            TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Description')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              try {
                final auth = context.read<AuthProvider>();
                await ApiClient.instance.dio.post('/reimbursements/apply', data: {
                  'employee_code': auth.employeeCode,
                  'category': titleCtrl.text.trim(),
                  'amount': num.tryParse(amountCtrl.text) ?? 0,
                  'description': descCtrl.text.trim(),
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) {
                  showAppSnack(context, 'Claim submitted');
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
    );
  }

  Future<void> _claimAction(int id, String action) async {
    try {
      await ApiClient.instance.dio.post('/reimbursements/$action', data: {'id': id, 'claim_id': id});
      if (mounted) {
        showAppSnack(context, 'Claim updated');
        _load();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final canApprove = auth.hasPermission('BENEFITS', 'can_approve');

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _applyClaimDialog,
        icon: const Icon(Icons.add_rounded),
        label: const Text('New Claim'),
      ),
      body: Column(
        children: [
          TabBar(
            controller: _tabCtrl,
            labelColor: AppColors.primary600,
            unselectedLabelColor: AppColors.textMuted,
            tabs: const [
              Tab(text: 'Reimbursements'),
              Tab(text: 'Insurance'),
              Tab(text: 'Perks'),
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
                          _reimbursements.isEmpty
                              ? const EmptyStateWidget(icon: Icons.receipt_rounded, title: 'No reimbursement claims')
                              : RefreshIndicator(
                                  onRefresh: _load,
                                  child: ListView.separated(
                                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                                    itemCount: _reimbursements.length,
                                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                                    itemBuilder: (ctx, i) {
                                      final c = _reimbursements[i];
                                      final status = (c['status'] ?? 'PENDING').toString().toUpperCase();
                                      return EnterpriseCard(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Expanded(
                                                  child: Text((c['category'] ?? c['title'] ?? 'Claim').toString(),
                                                      style: const TextStyle(fontWeight: FontWeight.w700)),
                                                ),
                                                StatusBadge(status),
                                              ],
                                            ),
                                            const SizedBox(height: 4),
                                            Text('${c['employee_name'] ?? ''} • ${Formatters.currency(c['amount'] ?? 0)}',
                                                style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.primary700)),
                                            if (status == 'PENDING' && canApprove) ...[
                                              const SizedBox(height: 8),
                                              Row(
                                                children: [
                                                  OutlinedButton(
                                                    onPressed: () => _claimAction(c['id'] as int, 'approve'),
                                                    child: const Text('Approve'),
                                                  ),
                                                  const SizedBox(width: 8),
                                                  OutlinedButton(
                                                    onPressed: () => _claimAction(c['id'] as int, 'reject'),
                                                    child: const Text('Reject'),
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
                          _policies.isEmpty
                              ? const EmptyStateWidget(icon: Icons.health_and_safety_rounded, title: 'No insurance policies')
                              : ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _policies.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final p = _policies[i];
                                    return EnterpriseCard(
                                      child: ListTile(
                                        contentPadding: EdgeInsets.zero,
                                        leading: const Icon(Icons.shield_rounded, color: AppColors.emerald),
                                        title: Text((p['policy_name'] ?? p['name'] ?? 'Policy').toString(),
                                            style: const TextStyle(fontWeight: FontWeight.w700)),
                                        subtitle: Text('${p['provider'] ?? ''} • Cover: ${Formatters.currency(p['coverage_amount'] ?? 0)}'),
                                      ),
                                    );
                                  },
                                ),
                          _perks.isEmpty
                              ? const EmptyStateWidget(icon: Icons.card_giftcard_rounded, title: 'No perks configured')
                              : ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _perks.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final pk = _perks[i];
                                    return EnterpriseCard(
                                      child: ListTile(
                                        contentPadding: EdgeInsets.zero,
                                        leading: const Icon(Icons.star_rounded, color: AppColors.amber),
                                        title: Text((pk['perk_name'] ?? pk['name'] ?? 'Perk').toString(),
                                            style: const TextStyle(fontWeight: FontWeight.w700)),
                                        subtitle: Text((pk['description'] ?? '').toString()),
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
