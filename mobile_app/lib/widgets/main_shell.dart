import 'dart:async';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/constants/app_constants.dart';
import '../core/theme/app_theme.dart';
import '../core/utils/formatters.dart';
import '../providers/auth_provider.dart';
import 'ai_chatbot_widget.dart';
import 'global_search_modal.dart';

class MainShell extends StatefulWidget {
  final Widget child;
  final String currentLocation;

  const MainShell({
    super.key,
    required this.child,
    required this.currentLocation,
  });

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  late Timer _clockTimer;
  String _istTime = Formatters.istClockString();

  @override
  void initState() {
    super.initState();
    _clockTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) {
        setState(() => _istTime = Formatters.istClockString());
      }
    });
  }

  @override
  void dispose() {
    _clockTimer.cancel();
    super.dispose();
  }

  String _routeTitle(String loc) {
    if (loc.startsWith('/dashboard')) return 'Dashboard';
    if (loc.startsWith('/dpr-reports')) return 'DPR Reports & Archive';
    if (loc.startsWith('/dpr')) return 'DPR Management Hub';
    if (loc.startsWith('/procurement')) return 'Procurement Tracker';
    if (loc.startsWith('/site-shift')) return 'Site & Shift';
    if (loc.startsWith('/sites')) return 'Sites & Branches';
    if (loc.startsWith('/assets')) return 'Assets & PPE';
    if (loc.startsWith('/invoices')) return 'Sales Bill Register';
    if (loc.startsWith('/vendor-payments')) return 'Vendor Payments';
    if (loc.startsWith('/vendors')) return 'Vendors & Agreements';
    if (loc.startsWith('/payroll')) return 'Payroll & Payslips';
    if (loc.startsWith('/benefits')) return 'Benefits & Perks';
    if (loc.startsWith('/employees/new')) return 'New Employee';
    if (loc.startsWith('/employees/')) return 'Employee Details';
    if (loc.startsWith('/employees')) return 'Employees';
    if (loc.startsWith('/letters')) return 'Letters & Agreements';
    if (loc.startsWith('/attendance')) return 'Attendance';
    if (loc.startsWith('/leaves')) return 'Leave Management';
    if (loc.startsWith('/recruitment')) return 'Recruitment & Offers';
    if (loc.startsWith('/mobile')) return 'GPS Punch';
    if (loc.startsWith('/reports')) return 'Statutory Reports';
    if (loc.startsWith('/users')) return 'User Management';
    if (loc.startsWith('/audit-security')) return 'Audit & Security Hub';
    if (loc.startsWith('/profile')) return 'My Profile';
    return AppConstants.appName;
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final loc = widget.currentLocation;
    final canAttendance = auth.hasPermission('ATTENDANCE', 'can_view');
    final isClientOrNoAtt = auth.isClient || !canAttendance;

    return Scaffold(
      drawer: _buildDrawer(context, auth, loc),
      appBar: AppBar(
        titleSpacing: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_routeTitle(loc), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            Text(
              'IST $_istTime',
              style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted, fontWeight: FontWeight.w500),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Search',
            icon: const Icon(Icons.search_rounded),
            onPressed: () => GlobalSearchModal.show(context),
          ),
          IconButton(
            tooltip: 'NKD AI Assistant',
            icon: const Icon(Icons.auto_awesome_rounded, color: AppColors.primary600),
            onPressed: () => AiChatbotSheet.show(context),
          ),
          PopupMenuButton<String>(
            offset: const Offset(0, 44),
            icon: CircleAvatar(
              radius: 15,
              backgroundColor: AppColors.primary600,
              child: Text(
                auth.userName.isNotEmpty ? auth.userName[0].toUpperCase() : 'U',
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
              ),
            ),
            onSelected: (val) async {
              if (val == 'profile') {
                context.go('/profile');
              } else if (val == 'audit') {
                context.go('/audit-security');
              } else if (val == 'logout') {
                await auth.logout();
                if (context.mounted) context.go('/login');
              }
            },
            itemBuilder: (_) => [
              PopupMenuItem(
                enabled: false,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(auth.userName, style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.textPrimary)),
                    Text(auth.roleCode, style: const TextStyle(fontSize: 11, color: AppColors.primary600)),
                  ],
                ),
              ),
              const PopupMenuDivider(),
              const PopupMenuItem(value: 'profile', child: ListTile(dense: true, leading: Icon(Icons.person_outline), title: Text('My Profile'))),
              if (auth.isAdmin)
                const PopupMenuItem(value: 'audit', child: ListTile(dense: true, leading: Icon(Icons.security_rounded), title: Text('Audit & Security'))),
              const PopupMenuItem(
                value: 'logout',
                child: ListTile(dense: true, leading: Icon(Icons.logout_rounded, color: AppColors.rose), title: Text('Sign Out', style: TextStyle(color: AppColors.rose))),
              ),
            ],
          ),
          const SizedBox(width: 6),
        ],
      ),
      body: widget.child,
      bottomNavigationBar: _buildBottomNav(context, auth, loc, isClientOrNoAtt),
    );
  }

  Widget _buildBottomNav(BuildContext context, AuthProvider auth, String loc, bool isClientOrNoAtt) {
    final items = isClientOrNoAtt
        ? [
            _NavTarget('/dashboard', Icons.home_rounded, 'Home'),
            _NavTarget('/dpr', Icons.assignment_rounded, 'DPR'),
            _NavTarget('/procurement', Icons.local_shipping_rounded, 'GTPL', isCenter: true),
            _NavTarget('/invoices', Icons.receipt_long_rounded, 'Invoices'),
            _NavTarget('/profile', Icons.person_rounded, 'Profile'),
          ]
        : [
            _NavTarget('/dashboard', Icons.home_rounded, 'Home'),
            _NavTarget('/attendance', Icons.event_available_rounded, 'Attendance'),
            _NavTarget('/mobile', Icons.fingerprint_rounded, 'Punch', isCenter: true),
            _NavTarget(
              auth.hasPermission('LEAVES', 'can_view') ? '/leaves' : '/dpr',
              auth.hasPermission('LEAVES', 'can_view') ? Icons.beach_access_rounded : Icons.assignment_rounded,
              auth.hasPermission('LEAVES', 'can_view') ? 'Leaves' : 'DPR',
            ),
            _NavTarget(
              auth.hasPermission('PAYROLL', 'can_view') ? '/payroll' : '/profile',
              auth.hasPermission('PAYROLL', 'can_view') ? Icons.payments_rounded : Icons.person_rounded,
              auth.hasPermission('PAYROLL', 'can_view') ? 'Payslip' : 'Profile',
            ),
          ];

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        border: const Border(top: BorderSide(color: AppColors.border)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 12,
            offset: const Offset(0, -3),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 62,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: items.map((item) {
              final active = loc.startsWith(item.route);
              if (item.isCenter) {
                return GestureDetector(
                  onTap: () => context.go(item.route),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(colors: [AppColors.primary600, AppColors.primary700]),
                      borderRadius: BorderRadius.circular(24),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary600.withValues(alpha: 0.35),
                          blurRadius: 10,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(item.icon, color: Colors.white, size: 20),
                        const SizedBox(width: 6),
                        Text(item.label, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12)),
                      ],
                    ),
                  ),
                );
              }

              return InkWell(
                onTap: () => context.go(item.route),
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        item.icon,
                        size: 22,
                        color: active ? AppColors.primary600 : AppColors.textMuted,
                      ),
                      const SizedBox(height: 2),
                      Text(
                        item.label,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                          color: active ? AppColors.primary600 : AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
        ),
      ),
    );
  }

  Widget _buildDrawer(BuildContext context, AuthProvider auth, String loc) {
    final sections = <_DrawerSection>[
      _DrawerSection('Operations & Sites', [
        _DrawerItem('Dashboard', '/dashboard', Icons.dashboard_rounded, module: 'DASHBOARD'),
        _DrawerItem('DPR Management', '/dpr', Icons.assignment_rounded, module: 'DPR', badge: 'Hub'),
        _DrawerItem('DPR Reports', '/dpr-reports', Icons.summarize_rounded, module: 'DPR'),
        _DrawerItem('Procurement Tracker', '/procurement', Icons.local_shipping_rounded, module: 'PROCUREMENT', badge: 'GTPL'),
        _DrawerItem('Site & Shift', '/site-shift', Icons.schedule_rounded, module: 'SITES'),
        _DrawerItem('Sites & Branches', '/sites', Icons.location_city_rounded, module: 'SITES'),
        _DrawerItem('Assets & PPE', '/assets', Icons.inventory_2_rounded, module: 'ASSETS'),
      ]),
      _DrawerSection('Finance & Accounts', [
        _DrawerItem('Sales Bill Register', '/invoices', Icons.receipt_long_rounded, module: 'INVOICES'),
        _DrawerItem('Vendor Payments', '/vendor-payments', Icons.account_balance_wallet_rounded, module: 'VENDORS', badge: 'FY 26-27'),
        _DrawerItem('Vendors', '/vendors', Icons.storefront_rounded, module: 'VENDORS'),
        _DrawerItem('Payroll', '/payroll', Icons.payments_rounded, module: 'PAYROLL'),
        _DrawerItem('Benefits & Perks', '/benefits', Icons.card_giftcard_rounded, module: 'BENEFITS'),
      ]),
      _DrawerSection('Human Resources', [
        _DrawerItem('Employees', '/employees', Icons.people_alt_rounded, module: 'EMPLOYEES'),
        _DrawerItem('Letters & Agreements', '/letters', Icons.description_rounded, module: 'EMPLOYEES'),
        _DrawerItem('Attendance', '/attendance', Icons.event_available_rounded, module: 'ATTENDANCE'),
        _DrawerItem('Leaves', '/leaves', Icons.beach_access_rounded, module: 'LEAVES'),
        _DrawerItem('Recruitment', '/recruitment', Icons.work_outline_rounded, module: 'RECRUITMENT'),
        _DrawerItem('GPS Punch View', '/mobile', Icons.fingerprint_rounded, module: 'ATTENDANCE'),
      ]),
      _DrawerSection('Governance & Audit', [
        _DrawerItem('Reports', '/reports', Icons.bar_chart_rounded, module: 'REPORTS'),
        _DrawerItem('Audit & Security Hub', '/audit-security', Icons.security_rounded, adminOnly: true, badge: 'Live'),
        _DrawerItem('User Management', '/users', Icons.manage_accounts_rounded, superAdminOnly: true),
      ]),
    ];

    return Drawer(
      backgroundColor: Colors.white,
      child: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(18),
              decoration: const BoxDecoration(
                gradient: LinearGradient(colors: [AppColors.heroStart, AppColors.heroMid]),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.primary500.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.bolt_rounded, color: AppColors.primary200),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(AppConstants.appName, style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                        Text(auth.userName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.primary200, fontSize: 12)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(vertical: 8),
                children: [
                  for (final sec in sections) ...[
                    Builder(
                      builder: (ctx) {
                        final visible = sec.items.where((item) {
                          if (item.superAdminOnly) return auth.isSuperAdmin;
                          if (item.adminOnly) return auth.isAdmin;
                          if (item.module != null) return auth.hasPermission(item.module!, 'can_view');
                          return true;
                        }).toList();
                        if (visible.isEmpty) return const SizedBox.shrink();

                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Padding(
                              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                              child: Text(
                                sec.title.toUpperCase(),
                                style: const TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textMuted,
                                  letterSpacing: 0.7,
                                ),
                              ),
                            ),
                            ...visible.map((item) {
                              final active = loc == item.route || (item.route != '/dashboard' && loc.startsWith('${item.route}/'));
                              return ListTile(
                                dense: true,
                                selected: active,
                                selectedTileColor: AppColors.primary50,
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                contentPadding: const EdgeInsets.symmetric(horizontal: 16),
                                leading: Icon(item.icon, size: 20, color: active ? AppColors.primary600 : AppColors.textSecondary),
                                title: Text(
                                  item.title,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                                    color: active ? AppColors.primary700 : AppColors.textPrimary,
                                  ),
                                ),
                                trailing: item.badge != null
                                    ? Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: AppColors.primary100,
                                          borderRadius: BorderRadius.circular(10),
                                        ),
                                        child: Text(
                                          item.badge!,
                                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: AppColors.primary700),
                                        ),
                                      )
                                    : null,
                                onTap: () {
                                  Navigator.pop(context);
                                  context.go(item.route);
                                },
                              );
                            }),
                          ],
                        );
                      },
                    ),
                  ],
                ],
              ),
            ),
            const Divider(height: 1),
            ListTile(
              leading: const Icon(Icons.logout_rounded, color: AppColors.rose),
              title: const Text('Sign Out', style: TextStyle(color: AppColors.rose, fontWeight: FontWeight.w600)),
              onTap: () async {
                Navigator.pop(context);
                await auth.logout();
                if (context.mounted) context.go('/login');
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _NavTarget {
  final String route;
  final IconData icon;
  final String label;
  final bool isCenter;

  _NavTarget(this.route, this.icon, this.label, {this.isCenter = false});
}

class _DrawerSection {
  final String title;
  final List<_DrawerItem> items;
  _DrawerSection(this.title, this.items);
}

class _DrawerItem {
  final String title;
  final String route;
  final IconData icon;
  final String? module;
  final String? badge;
  final bool adminOnly;
  final bool superAdminOnly;

  _DrawerItem(
    this.title,
    this.route,
    this.icon, {
    this.module,
    this.badge,
    this.adminOnly = false,
    this.superAdminOnly = false,
  });
}
