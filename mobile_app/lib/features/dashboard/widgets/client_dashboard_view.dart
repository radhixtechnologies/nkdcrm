import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../providers/auth_provider.dart';
import '../../../widgets/common_widgets.dart';

class ClientDashboardView extends StatelessWidget {
  final Map<String, dynamic> stats;
  final VoidCallback onRefresh;

  const ClientDashboardView({
    super.key,
    required this.stats,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final invoiceStats = stats['invoiceStats'] as Map<String, dynamic>?;
    final totalProc = num.tryParse((stats['procurementTotal'] ?? 0).toString()) ?? 0;
    final deliveredProc = num.tryParse((stats['procurementDelivered'] ?? 0).toString()) ?? 0;
    final procPct = totalProc > 0 ? (deliveredProc / totalProc).clamp(0.0, 1.0).toDouble() : 0.0;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        HeroBanner(
          badge: 'CLIENT PORTAL',
          title: 'Welcome, ${auth.userName}',
          subtitle: 'Live Project DPRs, GTPL Material Supply & Billing Progress',
          actions: [
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary500),
              onPressed: () => context.go('/dpr'),
              icon: const Icon(Icons.assignment_rounded, size: 18),
              label: const Text('View DPRs'),
            ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
              ),
              onPressed: () => context.go('/procurement'),
              icon: const Icon(Icons.local_shipping_rounded, size: 18),
              label: const Text('GTPL Tracker'),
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
              label: 'Project Sites',
              value: '${stats['totalSites'] ?? 0}',
              icon: Icons.location_city_rounded,
              accentColor: AppColors.primary600,
              onTap: () => context.go('/sites'),
            ),
            KpiCard(
              label: 'Total DPRs',
              value: '${stats['totalDprs'] ?? 0}',
              icon: Icons.assignment_turned_in_rounded,
              accentColor: AppColors.emerald,
              onTap: () => context.go('/dpr'),
            ),
            KpiCard(
              label: 'GTPL Delivered',
              value: '$deliveredProc / $totalProc',
              icon: Icons.local_shipping_rounded,
              accentColor: AppColors.indigo,
              onTap: () => context.go('/procurement'),
            ),
            KpiCard(
              label: 'Total Billed',
              value: Formatters.currency(invoiceStats?['totalBilled'] ?? 0),
              icon: Icons.receipt_long_rounded,
              accentColor: AppColors.amber,
              onTap: () => context.go('/invoices'),
            ),
          ],
        ),
        const SizedBox(height: 16),

        EnterpriseCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('GTPL Procurement Delivery Progress', style: TextStyle(fontWeight: FontWeight.w700)),
                  Text('${(procPct * 100).round()}%', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary600)),
                ],
              ),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: LinearProgressIndicator(
                  value: procPct,
                  minHeight: 10,
                  backgroundColor: AppColors.primary50,
                  valueColor: const AlwaysStoppedAnimation(AppColors.primary600),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 80),
      ],
    );
  }
}
