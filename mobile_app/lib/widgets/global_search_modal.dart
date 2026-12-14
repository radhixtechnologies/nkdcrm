import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/network/api_client.dart';
import '../core/theme/app_theme.dart';

class GlobalSearchModal extends StatefulWidget {
  const GlobalSearchModal({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const GlobalSearchModal(),
    );
  }

  @override
  State<GlobalSearchModal> createState() => _GlobalSearchModalState();
}

class _GlobalSearchModalState extends State<GlobalSearchModal> {
  final _searchCtrl = TextEditingController();
  bool _loading = false;
  List<_SearchItem> _results = [];

  final List<_SearchItem> _quickModules = const [
    _SearchItem(title: 'Dashboard', subtitle: 'Overview & KPIs', route: '/dashboard', icon: Icons.dashboard_rounded),
    _SearchItem(title: 'GPS Punch (Mobile)', subtitle: 'Live Check-In / Check-Out', route: '/mobile', icon: Icons.fingerprint_rounded),
    _SearchItem(title: 'DPR Management Hub', subtitle: 'Daily Progress Reports & Trench', route: '/dpr', icon: Icons.assignment_rounded),
    _SearchItem(title: 'Procurement Tracker', subtitle: 'GTPL Supply Chain', route: '/procurement', icon: Icons.local_shipping_rounded),
    _SearchItem(title: 'Employees', subtitle: 'Directory & Onboarding', route: '/employees', icon: Icons.people_alt_rounded),
    _SearchItem(title: 'Attendance', subtitle: 'Muster Roll & Biometric', route: '/attendance', icon: Icons.event_available_rounded),
    _SearchItem(title: 'Leaves', subtitle: 'Balances & Approvals', route: '/leaves', icon: Icons.beach_access_rounded),
    _SearchItem(title: 'Payroll', subtitle: 'Salary & Payslips', route: '/payroll', icon: Icons.payments_rounded),
    _SearchItem(title: 'Sales Bill Register', subtitle: 'Client Invoices & GST', route: '/invoices', icon: Icons.receipt_long_rounded),
    _SearchItem(title: 'Vendor Payments', subtitle: 'FY 26-27 Ledger', route: '/vendor-payments', icon: Icons.account_balance_wallet_rounded),
    _SearchItem(title: 'Sites & Branches', subtitle: 'Project Locations', route: '/sites', icon: Icons.location_city_rounded),
    _SearchItem(title: 'Assets & PPE', subtitle: 'Inventory & Handover', route: '/assets', icon: Icons.inventory_2_rounded),
    _SearchItem(title: 'Reports', subtitle: 'PF, ESI, PT, Bank NEFT', route: '/reports', icon: Icons.bar_chart_rounded),
  ];

  @override
  void initState() {
    super.initState();
    _results = _quickModules;
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _onSearchChanged(String query) async {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) {
      setState(() => _results = _quickModules);
      return;
    }

    final moduleMatches = _quickModules
        .where((m) => m.title.toLowerCase().contains(q) || m.subtitle.toLowerCase().contains(q))
        .toList();

    setState(() {
      _results = moduleMatches;
      _loading = true;
    });

    try {
      final empRes = await ApiClient.instance.dio.get('/employees');
      final List emps = (empRes.data['data'] ?? []) as List;
      final empMatches = emps
          .where((e) {
            final name = (e['full_name'] ?? '').toString().toLowerCase();
            final code = (e['employee_code'] ?? '').toString().toLowerCase();
            return name.contains(q) || code.contains(q);
          })
          .take(6)
          .map((e) => _SearchItem(
                title: (e['full_name'] ?? 'Employee').toString(),
                subtitle: '${e['employee_code'] ?? ''} • ${e['designation'] ?? ''}',
                route: '/employees/${e['employee_code'] ?? e['id']}',
                icon: Icons.person_outline_rounded,
              ))
          .toList();

      if (mounted) {
        setState(() {
          _results = [...moduleMatches, ...empMatches];
        });
      }
    } catch (_) {
      // keep module matches
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.78,
      maxChildSize: 0.92,
      minChildSize: 0.5,
      builder: (_, scrollCtrl) => Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(4)),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: TextField(
                controller: _searchCtrl,
                autofocus: true,
                onChanged: _onSearchChanged,
                decoration: InputDecoration(
                  hintText: 'Search modules, employees, codes...',
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: _loading
                      ? const Padding(
                          padding: EdgeInsets.all(12),
                          child: SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                        )
                      : (_searchCtrl.text.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear),
                              onPressed: () {
                                _searchCtrl.clear();
                                _onSearchChanged('');
                              },
                            )
                          : null),
                ),
              ),
            ),
            Expanded(
              child: ListView.separated(
                controller: scrollCtrl,
                itemCount: _results.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (ctx, i) {
                  final item = _results[i];
                  return ListTile(
                    leading: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.primary50,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Icon(item.icon, color: AppColors.primary600, size: 20),
                    ),
                    title: Text(item.title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                    subtitle: Text(item.subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                    trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 14, color: AppColors.textMuted),
                    onTap: () {
                      Navigator.pop(context);
                      context.go(item.route);
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SearchItem {
  final String title;
  final String subtitle;
  final String route;
  final IconData icon;

  const _SearchItem({
    required this.title,
    required this.subtitle,
    required this.route,
    required this.icon,
  });
}
