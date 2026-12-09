import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../core/network/api_client.dart';
import '../../widgets/common_widgets.dart';

class EmployeeFormScreen extends StatefulWidget {
  final String? employeeCode;
  const EmployeeFormScreen({super.key, this.employeeCode});

  @override
  State<EmployeeFormScreen> createState() => _EmployeeFormScreenState();
}

class _EmployeeFormScreenState extends State<EmployeeFormScreen> {
  final _formKey = GlobalKey<FormState>();
  bool _loading = false;
  bool _saving = false;
  List<Map<String, dynamic>> _sites = [];

  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _designationCtrl = TextEditingController();
  final _departmentCtrl = TextEditingController();
  final _basicCtrl = TextEditingController();
  final _hraCtrl = TextEditingController();
  final _grossCtrl = TextEditingController();
  final _dojCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _aadhaarCtrl = TextEditingController();
  final _uanCtrl = TextEditingController();
  final _esiCtrl = TextEditingController();
  final _bankCtrl = TextEditingController();
  final _accCtrl = TextEditingController();
  final _ifscCtrl = TextEditingController();

  String _category = 'Staff';
  String _salaryType = 'MONTHLY';
  String _status = 'ACTIVE';
  int? _siteId;

  bool get isEdit => widget.employeeCode != null && widget.employeeCode != 'new';

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  Future<void> _loadInitial() async {
    setState(() => _loading = true);
    try {
      final sitesRes = await ApiClient.instance.dio.get('/sites');
      _sites = ((sitesRes.data['data'] ?? []) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();

      if (isEdit) {
        final empRes = await ApiClient.instance.dio.get('/employees/${widget.employeeCode}');
        final d = (empRes.data['data'] ?? {}) as Map<String, dynamic>;
        _nameCtrl.text = (d['full_name'] ?? '').toString();
        _emailCtrl.text = (d['email'] ?? '').toString();
        _mobileCtrl.text = (d['mobile'] ?? '').toString();
        _designationCtrl.text = (d['designation'] ?? '').toString();
        _departmentCtrl.text = (d['department'] ?? '').toString();
        _basicCtrl.text = (d['basic_salary'] ?? '').toString();
        _hraCtrl.text = (d['hra'] ?? '').toString();
        _grossCtrl.text = (d['gross_salary'] ?? '').toString();
        _dojCtrl.text = (d['doj'] ?? '').toString().split('T').first;
        _panCtrl.text = (d['pan_number'] ?? '').toString();
        _aadhaarCtrl.text = (d['aadhaar_number'] ?? '').toString();
        _uanCtrl.text = (d['uan_number'] ?? '').toString();
        _esiCtrl.text = (d['esi_number'] ?? '').toString();
        _bankCtrl.text = (d['bank_name'] ?? '').toString();
        _accCtrl.text = (d['account_number'] ?? '').toString();
        _ifscCtrl.text = (d['ifsc_code'] ?? '').toString();
        _category = (d['category'] ?? 'Staff').toString();
        _salaryType = (d['salary_type'] ?? 'MONTHLY').toString();
        _status = (d['status'] ?? 'ACTIVE').toString();
        _siteId = d['site_id'] is int ? d['site_id'] as int : int.tryParse('${d['site_id']}');
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      'full_name': _nameCtrl.text.trim(),
      'email': _emailCtrl.text.trim(),
      'mobile': _mobileCtrl.text.trim(),
      'designation': _designationCtrl.text.trim(),
      'department': _departmentCtrl.text.trim(),
      'category': _category,
      'salary_type': _salaryType,
      'basic_salary': num.tryParse(_basicCtrl.text) ?? 0,
      'hra': num.tryParse(_hraCtrl.text) ?? 0,
      'gross_salary': num.tryParse(_grossCtrl.text) ?? 0,
      'doj': _dojCtrl.text.trim().isEmpty ? null : _dojCtrl.text.trim(),
      'site_id': _siteId,
      'status': _status,
      'pan_number': _panCtrl.text.trim().toUpperCase(),
      'aadhaar_number': _aadhaarCtrl.text.trim(),
      'uan_number': _uanCtrl.text.trim(),
      'esi_number': _esiCtrl.text.trim(),
      'bank_name': _bankCtrl.text.trim(),
      'account_number': _accCtrl.text.trim(),
      'ifsc_code': _ifscCtrl.text.trim().toUpperCase(),
    };

    try {
      if (isEdit) {
        await ApiClient.instance.dio.put('/employees/${widget.employeeCode}', data: payload);
      } else {
        await ApiClient.instance.dio.post('/employees', data: payload);
      }
      if (mounted) {
        showAppSnack(context, isEdit ? 'Employee updated' : 'Employee created');
        context.pop();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(isEdit ? 'Edit ${widget.employeeCode}' : 'New Employee')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  EnterpriseCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Basic Information', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _nameCtrl,
                          decoration: const InputDecoration(labelText: 'Full Name *'),
                          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                        ),
                        const SizedBox(height: 12),
                        TextFormField(controller: _emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
                        const SizedBox(height: 12),
                        TextFormField(controller: _mobileCtrl, decoration: const InputDecoration(labelText: 'Mobile')),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _designationCtrl, decoration: const InputDecoration(labelText: 'Designation'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _departmentCtrl, decoration: const InputDecoration(labelText: 'Department'))),
                          ],
                        ),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<int?>(
                          initialValue: _siteId,
                          decoration: const InputDecoration(labelText: 'Assigned Site'),
                          items: [
                            const DropdownMenuItem(value: null, child: Text('Head Office / None')),
                            ..._sites.map((s) => DropdownMenuItem(
                                  value: s['id'] as int?,
                                  child: Text((s['site_name'] ?? s['name'] ?? 'Site').toString()),
                                )),
                          ],
                          onChanged: (v) => setState(() => _siteId = v),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                initialValue: _category,
                                decoration: const InputDecoration(labelText: 'Category'),
                                items: ['Staff', 'Worker', 'Management']
                                    .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                                    .toList(),
                                onChanged: (v) => setState(() => _category = v ?? 'Staff'),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                initialValue: _status,
                                decoration: const InputDecoration(labelText: 'Status'),
                                items: ['ACTIVE', 'INACTIVE', 'TERMINATED']
                                    .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                                    .toList(),
                                onChanged: (v) => setState(() => _status = v ?? 'ACTIVE'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  EnterpriseCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Compensation & DOJ', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String>(
                          initialValue: _salaryType,
                          decoration: const InputDecoration(labelText: 'Salary Type'),
                          items: ['MONTHLY', 'PER_DAY'].map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                          onChanged: (v) => setState(() => _salaryType = v ?? 'MONTHLY'),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _basicCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Basic (₹)'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _hraCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'HRA (₹)'))),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _grossCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Gross Salary (₹)'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _dojCtrl, decoration: const InputDecoration(labelText: 'DOJ (YYYY-MM-DD)'))),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  EnterpriseCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Statutory & Bank Details', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _panCtrl, decoration: const InputDecoration(labelText: 'PAN'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _aadhaarCtrl, decoration: const InputDecoration(labelText: 'Aadhaar'))),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _uanCtrl, decoration: const InputDecoration(labelText: 'UAN'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _esiCtrl, decoration: const InputDecoration(labelText: 'ESI No'))),
                          ],
                        ),
                        const SizedBox(height: 12),
                        TextFormField(controller: _bankCtrl, decoration: const InputDecoration(labelText: 'Bank Name')),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(child: TextFormField(controller: _accCtrl, decoration: const InputDecoration(labelText: 'Account No'))),
                            const SizedBox(width: 12),
                            Expanded(child: TextFormField(controller: _ifscCtrl, decoration: const InputDecoration(labelText: 'IFSC Code'))),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    height: 48,
                    child: ElevatedButton.icon(
                      onPressed: _saving ? null : _save,
                      icon: const Icon(Icons.save_rounded),
                      label: Text(_saving ? 'Saving...' : (isEdit ? 'Update Employee' : 'Create Employee')),
                    ),
                  ),
                  const SizedBox(height: 40),
                ],
              ),
            ),
    );
  }
}
