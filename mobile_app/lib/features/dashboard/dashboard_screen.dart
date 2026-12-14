import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';
import 'widgets/admin_dashboard_view.dart';
import 'widgets/client_dashboard_view.dart';
import 'widgets/employee_dashboard_view.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic> _stats = {};
  Map<String, dynamic> _charts = {};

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
      final auth = context.read<AuthProvider>();
      final statsFuture = ApiClient.instance.dio.get('/dashboard/stats');
      final chartsFuture = (!auth.isEmployee && !auth.isClient)
          ? ApiClient.instance.dio.get('/dashboard/charts')
          : Future.value(null);

      final results = await Future.wait([statsFuture, chartsFuture]);
      _stats = (results[0]?.data['data'] ?? {}) as Map<String, dynamic>;
      if (results[1] != null) {
        _charts = (results[1]?.data['data'] ?? {}) as Map<String, dynamic>;
      }
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _stats.isEmpty) {
      return ErrorRetryWidget(message: _error!, onRetry: _load);
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: auth.isEmployee
          ? EmployeeDashboardView(stats: _stats, onRefresh: _load)
          : auth.isClient
              ? ClientDashboardView(stats: _stats, onRefresh: _load)
              : AdminDashboardView(stats: _stats, charts: _charts, onRefresh: _load),
    );
  }
}
