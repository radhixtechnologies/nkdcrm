import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../widgets/common_widgets.dart';

class DprReportsScreen extends StatefulWidget {
  const DprReportsScreen({super.key});

  @override
  State<DprReportsScreen> createState() => _DprReportsScreenState();
}

class _DprReportsScreenState extends State<DprReportsScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _archive = [];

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
      final res = await ApiClient.instance.dio.get('/dpr/archive/site-wise');
      _archive = ((res.data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ErrorRetryWidget(message: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      HeroBanner(
                        badge: 'DPR ARCHIVE',
                        title: 'Site-Wise DPR Reports',
                        subtitle: 'Export consolidated DPR & Trench Dewatering PDFs',
                        actions: [
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary500),
                            onPressed: () => FileDownloader.downloadAndOpen(
                              context,
                              endpoint: '/dpr/trench-logs/export-pdf',
                              fileName: 'trench_dewatering_report.pdf',
                            ),
                            icon: const Icon(Icons.picture_as_pdf_rounded, size: 16),
                            label: const Text('Trench Logs PDF'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      if (_archive.isEmpty)
                        const EmptyStateWidget(icon: Icons.folder_open_rounded, title: 'No archived DPRs')
                      else
                        ..._archive.map((item) => Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: EnterpriseCard(
                                child: ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  title: Text((item['site_name'] ?? 'Site').toString(),
                                      style: const TextStyle(fontWeight: FontWeight.w700)),
                                  subtitle: Text('Total DPRs: ${item['total_dprs'] ?? item['count'] ?? 0}'),
                                ),
                              ),
                            )),
                    ],
                  ),
                ),
    );
  }
}
