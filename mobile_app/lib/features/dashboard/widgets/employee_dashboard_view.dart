import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../providers/auth_provider.dart';
import '../../../widgets/common_widgets.dart';

class EmployeeDashboardView extends StatelessWidget {
  final Map<String, dynamic> stats;
  final VoidCallback onRefresh;

  const EmployeeDashboardView({
    super.key,
    required this.stats,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final latestPayroll = stats['latestPayroll'] as Map<String, dynamic>?;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        HeroBanner(
          badge: 'EMPLOYEE SELF-SERVICE',
          title: 'Hello, ${auth.userName}',
          subtitle: 'Code: ${auth.employeeCode.isEmpty ? "NKD Staff" : auth.employeeCode}',
          actions: [
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.emerald),
              onPressed: () => context.go('/mobile'),
              icon: const Icon(Icons.fingerprint_rounded, size: 18),
              label: const Text('Check-In / Out'),
            ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
              ),
              onPressed: () => context.go('/leaves'),
              icon: const Icon(Icons.beach_access_rounded, size: 18),
              label: const Text('Apply Leave'),
            ),
          ],
        ),
        const SizedBox(height: 16),

        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 1.4,
          children: [
            KpiCard(
              label: 'Latest Net Pay',
              value: Formatters.currency(latestPayroll?['net_salary'] ?? latestPayroll?['total_net'] ?? 0),
              subtitle: 'Tap to view payslips',
              icon: Icons.payments_rounded,
              accentColor: AppColors.emerald,
              onTap: () => context.go('/payroll'),
            ),
            KpiCard(
              label: 'Pending Leaves',
              value: '${stats['pendingLeaves'] ?? 0}',
              subtitle: 'Leave requests',
              icon: Icons.event_note_rounded,
              accentColor: AppColors.amber,
              onTap: () => context.go('/leaves'),
            ),
          ],
        ),
        const SizedBox(height: 16),

        EnterpriseCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Row(
                children: [
                  Icon(Icons.calendar_month_rounded, color: AppColors.primary600, size: 20),
                  SizedBox(width: 8),
                  Text('2026–2027 Holiday Calendar', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                ],
              ),
              const Divider(height: 20),
              ...AppConstants.holidayCalendar.map((h) {
                return Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 90,
                        child: Text(
                          Formatters.date(h['date'], pattern: 'dd MMM yy'),
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, color: AppColors.primary700),
                        ),
                      ),
                      Expanded(
                        child: Text(h['name'] ?? '', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                      ),
                      StatusBadge(h['type'] ?? 'Holiday'),
                    ],
                  ),
                );
              }),
            ],
          ),
        ),
        const SizedBox(height: 80),
      ],
    );
  }
}
