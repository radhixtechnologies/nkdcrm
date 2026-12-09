import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../providers/auth_provider.dart';
import '../../../widgets/common_widgets.dart';

class AdminDashboardView extends StatelessWidget {
  final Map<String, dynamic> stats;
  final Map<String, dynamic> charts;
  final VoidCallback onRefresh;

  const AdminDashboardView({
    super.key,
    required this.stats,
    required this.charts,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final latestPayroll = stats['latestPayroll'] as Map<String, dynamic>?;
    final invoiceStats = stats['invoiceStats'] as Map<String, dynamic>?;
    final List attendanceTrend = (charts['attendanceTrend'] ?? []) as List;
    final List deptBreakdown = (charts['departmentBreakdown'] ?? []) as List;
    final List recentActivity = (charts['recentActivity'] ?? []) as List;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        HeroBanner(
          badge: '${auth.roleCode} COMMAND CENTER',
          title: 'Welcome back, ${auth.userName}',
          subtitle: 'NKD Power Solutions • Live Workforce, DPR & Finance Telemetry',
          actions: [
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary500),
              onPressed: () => context.go('/mobile'),
              icon: const Icon(Icons.fingerprint_rounded, size: 18),
              label: const Text('GPS Punch'),
            ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
              ),
              onPressed: () => context.go('/dpr'),
              icon: const Icon(Icons.assignment_rounded, size: 18),
              label: const Text('DPR Hub'),
            ),
          ],
        ),
        const SizedBox(height: 16),

        // KPI Grid
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 1.38,
          children: [
            KpiCard(
              label: 'Total Workforce',
              value: '${stats['totalEmployees'] ?? 0}',
              subtitle: 'Present today: ${stats['presentToday'] ?? 0}',
              icon: Icons.people_alt_rounded,
              accentColor: AppColors.primary600,
              onTap: () => context.go('/employees'),
            ),
            KpiCard(
              label: 'Attendance Rate',
              value: '${stats['attendanceRate'] ?? 0}%',
              subtitle: 'On leave: ${stats['onLeaveToday'] ?? 0}',
              icon: Icons.event_available_rounded,
              accentColor: AppColors.emerald,
              onTap: () => context.go('/attendance'),
            ),
            KpiCard(
              label: 'Pending Leaves',
              value: '${stats['pendingLeaves'] ?? 0}',
              subtitle: 'Claims: ${stats['pendingClaims'] ?? 0}',
              icon: Icons.pending_actions_rounded,
              accentColor: AppColors.amber,
              onTap: () => context.go('/leaves'),
            ),
            KpiCard(
              label: 'Active Sites',
              value: '${stats['totalSites'] ?? 0}',
              subtitle: 'Compliance alerts: ${stats['complianceAlerts'] ?? 0}',
              icon: Icons.location_city_rounded,
              accentColor: AppColors.indigo,
              onTap: () => context.go('/sites'),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // Payroll & Sales Bill Row
        Row(
          children: [
            Expanded(
              child: KpiCard(
                label: 'Latest Payroll',
                value: Formatters.currency(latestPayroll?['total_net'] ?? latestPayroll?['totalNet'] ?? 0),
                subtitle: latestPayroll != null
                    ? 'Month ${latestPayroll['month']}/${latestPayroll['year']}'
                    : 'No run yet',
                icon: Icons.payments_rounded,
                accentColor: AppColors.secondary600,
                onTap: () => context.go('/payroll'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: KpiCard(
                label: 'Sales Billed',
                value: Formatters.currency(invoiceStats?['totalBilled'] ?? invoiceStats?['total_billed'] ?? 0),
                subtitle: 'Pending: ${Formatters.currency(invoiceStats?['totalPending'] ?? invoiceStats?['total_pending'] ?? 0)}',
                icon: Icons.receipt_long_rounded,
                accentColor: AppColors.emerald,
                onTap: () => context.go('/invoices'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),

        // 7-Day Attendance Trend Chart
        if (attendanceTrend.isNotEmpty) ...[
          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('7-Day Attendance Trend', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const SizedBox(height: 4),
                const Text('Daily present headcount across sites', style: TextStyle(fontSize: 12, color: AppColors.textMuted)),
                const SizedBox(height: 16),
                SizedBox(
                  height: 180,
                  child: LineChart(
                    LineChartData(
                      gridData: const FlGridData(show: true, drawVerticalLine: false),
                      titlesData: FlTitlesData(
                        rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                        topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                        bottomTitles: AxisTitles(
                          sideTitles: SideTitles(
                            showTitles: true,
                            getTitlesWidget: (val, _) {
                              final idx = val.toInt();
                              if (idx < 0 || idx >= attendanceTrend.length) return const SizedBox.shrink();
                              final raw = (attendanceTrend[idx]['date'] ?? '').toString();
                              final label = raw.length >= 10 ? raw.substring(5, 10) : raw;
                              return Text(label, style: const TextStyle(fontSize: 10, color: AppColors.textMuted));
                            },
                          ),
                        ),
                      ),
                      borderData: FlBorderData(show: false),
                      lineBarsData: [
                        LineChartBarData(
                          spots: [
                            for (int i = 0; i < attendanceTrend.length; i++)
                              FlSpot(
                                i.toDouble(),
                                (num.tryParse((attendanceTrend[i]['present'] ?? 0).toString()) ?? 0).toDouble(),
                              ),
                          ],
                          isCurved: true,
                          color: AppColors.primary600,
                          barWidth: 3,
                          dotData: const FlDotData(show: true),
                          belowBarData: BarAreaData(
                            show: true,
                            color: AppColors.primary500.withValues(alpha: 0.14),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
        ],

        // Department Breakdown
        if (deptBreakdown.isNotEmpty) ...[
          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Department Breakdown', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const SizedBox(height: 12),
                ...deptBreakdown.take(6).map((d) {
                  final name = (d['department'] ?? 'Other').toString();
                  final count = d['count'] ?? 0;
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                          decoration: BoxDecoration(color: AppColors.primary50, borderRadius: BorderRadius.circular(12)),
                          child: Text('$count', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primary700, fontSize: 12)),
                        ),
                      ],
                    ),
                  );
                }),
              ],
            ),
          ),
          const SizedBox(height: 16),
        ],

        // Recent Activity
        if (recentActivity.isNotEmpty) ...[
          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Recent System Activity', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const Divider(height: 20),
                ...recentActivity.take(6).map((act) {
                  return ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.bolt_rounded, color: AppColors.primary600, size: 18),
                    title: Text(
                      (act['action'] ?? act['description'] ?? 'Activity').toString(),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      '${act['module'] ?? ''} • ${Formatters.dateTime(act['created_at'])}',
                      style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                    ),
                  );
                }),
              ],
            ),
          ),
        ],
        const SizedBox(height: 80),
      ],
    );
  }
}
