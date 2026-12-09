import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../widgets/common_widgets.dart';

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  int _month = DateTime.now().month;
  final int _year = DateTime.now().year;
  String _selectedType = 'pf';
  bool _loading = false;
  List<Map<String, dynamic>> _rows = [];
  String? _aiPrediction;

  final Map<String, String> _reportTypes = const {
    'pf': 'PF (Provident Fund)',
    'esi': 'ESI Report',
    'pt': 'Professional Tax (PT)',
    'bank-transfer': 'Bank Transfer (NEFT)',
    'attendance-summary': 'Attendance Summary',
    'department-cost': 'Department Cost',
    'overtime': 'Overtime Report',
  };

  @override
  void initState() {
    super.initState();
    _fetchReport();
  }

  Future<void> _fetchReport() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance.dio.get(
        '/reports/$_selectedType',
        queryParameters: {'month': _month, 'year': _year},
      );
      final raw = res.data['data'];
      if (raw is List) {
        _rows = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
      } else {
        _rows = [];
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _fetchAiCompliance() async {
    try {
      final res = await ApiClient.instance.dio.get('/ai/compliance-prediction');
      setState(() {
        _aiPrediction = (res.data['data']?['prediction'] ?? res.data['data'] ?? 'No alerts').toString();
      });
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: DropdownButtonFormField<String>(
                      initialValue: _selectedType,
                      decoration: const InputDecoration(labelText: 'Report Type'),
                      items: _reportTypes.entries
                          .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) {
                          setState(() => _selectedType = v);
                          _fetchReport();
                        }
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonFormField<int>(
                      initialValue: _month,
                      decoration: const InputDecoration(labelText: 'Month'),
                      items: List.generate(12, (i) => i + 1)
                          .map((m) => DropdownMenuItem(value: m, child: Text('$m')))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) {
                          setState(() => _month = v);
                          _fetchReport();
                        }
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => FileDownloader.downloadAndOpen(
                        context,
                        endpoint: '/reports/download/$_selectedType?month=$_month&year=$_year',
                        fileName: '${_selectedType}_${_month}_$_year.xlsx',
                      ),
                      icon: const Icon(Icons.download_rounded, size: 18),
                      label: const Text('Download Excel/CSV'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton.icon(
                    onPressed: _fetchAiCompliance,
                    icon: const Icon(Icons.auto_awesome_rounded, size: 18, color: AppColors.primary600),
                    label: const Text('AI Audit'),
                  ),
                ],
              ),
              if (_aiPrediction != null) ...[
                const SizedBox(height: 10),
                EnterpriseCard(
                  color: AppColors.primary50,
                  child: Text(_aiPrediction!, style: const TextStyle(fontSize: 12.5, color: AppColors.primary950)),
                ),
              ],
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _rows.isEmpty
                  ? const EmptyStateWidget(icon: Icons.bar_chart_rounded, title: 'No data for this period')
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 80),
                      itemCount: _rows.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (ctx, i) {
                        final row = _rows[i];
                        final entries = row.entries.take(4).map((e) => '${e.key}: ${e.value}').join(' • ');
                        return EnterpriseCard(
                          child: Text(entries, style: const TextStyle(fontSize: 12.5)),
                        );
                      },
                    ),
        ),
      ],
    );
  }
}
