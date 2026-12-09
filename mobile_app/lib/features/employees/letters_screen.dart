import 'package:flutter/material.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/file_downloader.dart';
import '../../core/utils/formatters.dart';
import '../../widgets/common_widgets.dart';

class LettersScreen extends StatefulWidget {
  const LettersScreen({super.key});

  @override
  State<LettersScreen> createState() => _LettersScreenState();
}

class _LettersScreenState extends State<LettersScreen> with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _employees = [];
  List<Map<String, dynamic>> _fnfList = [];
  String _search = '';

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 2, vsync: this);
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
        ApiClient.instance.dio.get('/employees'),
        ApiClient.instance.dio.get('/fnf-settlements'),
      ]);
      _employees = ((results[0].data['data'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      _fnfList = ((results[1].data['data'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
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
            Tab(text: 'Letters & Agreements'),
            Tab(text: 'F&F Settlements'),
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
                        _buildLettersTab(),
                        _buildFnfTab(),
                      ],
                    ),
        ),
      ],
    );
  }

  Widget _buildLettersTab() {
    final filtered = _employees.where((e) {
      if (_search.isEmpty) return true;
      final q = _search.toLowerCase();
      return (e['full_name'] ?? '').toString().toLowerCase().contains(q) ||
          (e['employee_code'] ?? '').toString().toLowerCase().contains(q);
    }).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: TextField(
            onChanged: (v) => setState(() => _search = v),
            decoration: const InputDecoration(
              hintText: 'Search employee for letter generation...',
              prefixIcon: Icon(Icons.search_rounded),
            ),
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 80),
              itemCount: filtered.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (ctx, i) {
                final emp = filtered[i];
                final id = emp['id'].toString();
                final code = (emp['employee_code'] ?? id).toString();
                return EnterpriseCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${emp['full_name']} ($code)', style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('${emp['designation'] ?? ''} • ${emp['department'] ?? ''}',
                          style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          _chipBtn('OSH Letter', '/employees/$id/osh-appointment-letter', '${code}_osh.pdf'),
                          _chipBtn('NDA', '/employees/$id/integrity-agreement', '${code}_nda.pdf'),
                          _chipBtn('Joining', '/employees/$id/staff-joining-letter', '${code}_joining.pdf'),
                          _chipBtn('Salary PDF', '/employees/$id/salary-structure-pdf', '${code}_salary.pdf'),
                        ],
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }

  Widget _chipBtn(String label, String endpoint, String filename) {
    return ActionChip(
      avatar: const Icon(Icons.download_rounded, size: 15, color: AppColors.primary700),
      label: Text(label, style: const TextStyle(fontSize: 11.5)),
      onPressed: () => FileDownloader.downloadAndOpen(context, endpoint: endpoint, fileName: filename),
    );
  }

  Widget _buildFnfTab() {
    if (_fnfList.isEmpty) {
      return const EmptyStateWidget(
        icon: Icons.receipt_rounded,
        title: 'No F&F Settlements',
        message: 'Full & Final settlements will appear here.',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 80),
        itemCount: _fnfList.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (ctx, i) {
          final fnf = _fnfList[i];
          return EnterpriseCard(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text((fnf['employee_name'] ?? fnf['employee_code'] ?? 'Settlement').toString(),
                          style: const TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 4),
                      Text(
                        'Net Payable: ${Formatters.currency(fnf['net_payable'] ?? 0)} • LWD: ${Formatters.date(fnf['last_working_day'])}',
                        style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
                StatusBadge((fnf['status'] ?? 'DRAFT').toString()),
                IconButton(
                  icon: const Icon(Icons.picture_as_pdf_rounded, color: AppColors.rose),
                  onPressed: () => FileDownloader.downloadAndOpen(
                    context,
                    endpoint: '/fnf-settlements/${fnf['id']}/pdf',
                    fileName: 'fnf_${fnf['id']}.pdf',
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
