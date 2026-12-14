import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../widgets/common_widgets.dart';

class RecruitmentScreen extends StatefulWidget {
  const RecruitmentScreen({super.key});

  @override
  State<RecruitmentScreen> createState() => _RecruitmentScreenState();
}

class _RecruitmentScreenState extends State<RecruitmentScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _requisitions = [];
  List<Map<String, dynamic>> _candidates = [];
  List<Map<String, dynamic>> _offers = [];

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
      final results = await Future.wait([
        ApiClient.instance.dio.get('/recruitment/requisitions'),
        ApiClient.instance.dio.get('/recruitment/candidates'),
        ApiClient.instance.dio.get('/recruitment/offers'),
      ]);
      _requisitions = ((results[0].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _candidates = ((results[1].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      _offers = ((results[2].data['data'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _screenCandidate(int id) async {
    try {
      final res = await ApiClient.instance.dio.post('/ai/screen-candidate/$id');
      if (mounted) {
        showDialog(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('AI Candidate Screening'),
            content: SingleChildScrollView(
              child: Text((res.data['data']?['summary'] ?? res.data['data'] ?? 'Screened').toString()),
            ),
            actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close'))],
          ),
        );
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        TabBar(
          controller: _tabCtrl,
          labelColor: AppColors.primary600,
          unselectedLabelColor: AppColors.textMuted,
          tabs: const [
            Tab(text: 'Requisitions'),
            Tab(text: 'Candidates'),
            Tab(text: 'Offers'),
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
                        _requisitions.isEmpty
                            ? const EmptyStateWidget(icon: Icons.work_outline_rounded, title: 'No job requisitions')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _requisitions.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final r = _requisitions[i];
                                    return EnterpriseCard(
                                      child: Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((r['job_title'] ?? r['title'] ?? 'Requisition').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('${r['department'] ?? ''} • Positions: ${r['positions'] ?? 1}',
                                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          StatusBadge((r['status'] ?? 'OPEN').toString()),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                        _candidates.isEmpty
                            ? const EmptyStateWidget(icon: Icons.person_search_rounded, title: 'No candidates')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _candidates.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final c = _candidates[i];
                                    return EnterpriseCard(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((c['full_name'] ?? c['name'] ?? 'Candidate').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('${c['email'] ?? ''} • ${c['stage'] ?? c['status'] ?? ''}',
                                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          IconButton(
                                            tooltip: 'AI Screen',
                                            icon: const Icon(Icons.auto_awesome_rounded, color: AppColors.primary600),
                                            onPressed: () => _screenCandidate(c['id'] as int),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                        _offers.isEmpty
                            ? const EmptyStateWidget(icon: Icons.description_outlined, title: 'No offer letters')
                            : RefreshIndicator(
                                onRefresh: _load,
                                child: ListView.separated(
                                  padding: const EdgeInsets.all(16),
                                  itemCount: _offers.length,
                                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                                  itemBuilder: (ctx, i) {
                                    final o = _offers[i];
                                    final id = o['id'];
                                    return EnterpriseCard(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text((o['candidate_name'] ?? 'Offer #$id').toString(),
                                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                                Text('CTC: ${Formatters.currency(o['ctc'] ?? o['offered_salary'] ?? 0)}',
                                                    style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                              ],
                                            ),
                                          ),
                                          StatusBadge((o['status'] ?? 'PENDING').toString()),
                                          IconButton(
                                            icon: const Icon(Icons.picture_as_pdf_rounded, color: AppColors.rose),
                                            onPressed: () => FileDownloader.downloadAndOpen(
                                              context,
                                              endpoint: '/recruitment/offers/$id/pdf',
                                              fileName: 'offer_$id.pdf',
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ),
                      ],
                    ),
          ),
        ],

    );
  }
}
