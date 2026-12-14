import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic> _profile = {};

  final _mobileCtrl = TextEditingController();
  final _personalEmailCtrl = TextEditingController();
  final _emergencyCtrl = TextEditingController();
  final _bloodGroupCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _permAddressCtrl = TextEditingController();
  final _bankNameCtrl = TextEditingController();
  final _accountCtrl = TextEditingController();
  final _ifscCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _aadhaarCtrl = TextEditingController();

  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  @override
  void dispose() {
    _mobileCtrl.dispose();
    _personalEmailCtrl.dispose();
    _emergencyCtrl.dispose();
    _bloodGroupCtrl.dispose();
    _addressCtrl.dispose();
    _permAddressCtrl.dispose();
    _bankNameCtrl.dispose();
    _accountCtrl.dispose();
    _ifscCtrl.dispose();
    _panCtrl.dispose();
    _aadhaarCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadProfile() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ApiClient.instance.dio.get('/employees/profile/me');
      final data = (res.data['data'] ?? {}) as Map<String, dynamic>;
      _profile = data;
      _mobileCtrl.text = (data['mobile'] ?? '').toString();
      _personalEmailCtrl.text = (data['personal_email'] ?? '').toString();
      _emergencyCtrl.text = (data['emergency_contact'] ?? '').toString();
      _bloodGroupCtrl.text = (data['blood_group'] ?? '').toString();
      _addressCtrl.text = (data['address'] ?? '').toString();
      _permAddressCtrl.text = (data['permanent_address'] ?? '').toString();
      _bankNameCtrl.text = (data['bank_name'] ?? '').toString();
      _accountCtrl.text = (data['account_number'] ?? '').toString();
      _ifscCtrl.text = (data['ifsc_code'] ?? '').toString();
      _panCtrl.text = (data['pan_number'] ?? '').toString();
      _aadhaarCtrl.text = (data['aadhaar_number'] ?? '').toString();
    } catch (e) {
      _error = ApiClient.extractError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveProfile() async {
    setState(() => _saving = true);
    try {
      await ApiClient.instance.dio.put('/employees/profile/update', data: {
        'mobile': _mobileCtrl.text.trim(),
        'personal_email': _personalEmailCtrl.text.trim(),
        'emergency_contact': _emergencyCtrl.text.trim(),
        'blood_group': _bloodGroupCtrl.text.trim(),
        'address': _addressCtrl.text.trim(),
        'permanent_address': _permAddressCtrl.text.trim(),
        'bank_name': _bankNameCtrl.text.trim(),
        'account_number': _accountCtrl.text.trim(),
        'ifsc_code': _ifscCtrl.text.trim().toUpperCase(),
        'pan_number': _panCtrl.text.trim().toUpperCase(),
        'aadhaar_number': _aadhaarCtrl.text.trim(),
      });
      if (mounted) {
        showAppSnack(context, 'Profile updated successfully');
        _loadProfile();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _uploadDocument() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery, imageQuality: 85);
    if (picked == null) return;

    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(picked.path, filename: picked.name),
      });
      await ApiClient.instance.dio.post('/employees/upload-document', data: formData);
      if (mounted) {
        showAppSnack(context, 'Document uploaded successfully');
        _loadProfile();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    }
  }

  Future<void> _showChangePasswordDialog() async {
    final currentCtrl = TextEditingController();
    final newCtrl = TextEditingController();
    final confirmCtrl = TextEditingController();
    final formKey = GlobalKey<FormState>();

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: const Text('Change Password', style: TextStyle(fontWeight: FontWeight.w700)),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: currentCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Current Password'),
                validator: (v) => (v == null || v.isEmpty) ? 'Required' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: newCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'New Password (min 8 chars)'),
                validator: (v) => (v == null || v.length < 8) ? 'Min 8 characters' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: confirmCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Confirm Password'),
                validator: (v) => v != newCtrl.text ? 'Passwords do not match' : null,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () async {
              if (!formKey.currentState!.validate()) return;
              try {
                await ApiClient.instance.dio.post('/auth/change-password', data: {
                  'currentPassword': currentCtrl.text,
                  'newPassword': newCtrl.text,
                });
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) showAppSnack(context, 'Password changed successfully');
              } catch (e) {
                if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
              }
            },
            child: const Text('Update Password'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _profile.isEmpty) {
      return ErrorRetryWidget(message: _error!, onRetry: _loadProfile);
    }

    return RefreshIndicator(
      onRefresh: _loadProfile,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          HeroBanner(
            badge: auth.roleCode,
            title: (_profile['full_name'] ?? auth.userName).toString(),
            subtitle: '${_profile['designation'] ?? 'Staff'} • ${_profile['employee_code'] ?? auth.employeeCode}',
            actions: [
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.white,
                  side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
                ),
                onPressed: _showChangePasswordDialog,
                icon: const Icon(Icons.lock_reset_rounded, size: 18),
                label: const Text('Change Password'),
              ),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.white,
                  side: BorderSide(color: Colors.white.withValues(alpha: 0.3)),
                ),
                onPressed: _uploadDocument,
                icon: const Icon(Icons.upload_file_rounded, size: 18),
                label: const Text('Upload Doc'),
              ),
            ],
          ),
          const SizedBox(height: 16),

          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Employment Summary', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const Divider(height: 20),
                _infoRow('Department', (_profile['department'] ?? '—').toString()),
                _infoRow('Site / Branch', (_profile['site_name'] ?? '—').toString()),
                _infoRow('Date of Joining', Formatters.date(_profile['doj'])),
                _infoRow('Official Email', (_profile['email'] ?? auth.userEmail).toString()),
              ],
            ),
          ),
          const SizedBox(height: 16),

          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Personal & Contact Details', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const SizedBox(height: 14),
                TextField(controller: _mobileCtrl, decoration: const InputDecoration(labelText: 'Mobile Number')),
                const SizedBox(height: 12),
                TextField(controller: _personalEmailCtrl, decoration: const InputDecoration(labelText: 'Personal Email')),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: TextField(controller: _emergencyCtrl, decoration: const InputDecoration(labelText: 'Emergency Contact'))),
                    const SizedBox(width: 12),
                    Expanded(child: TextField(controller: _bloodGroupCtrl, decoration: const InputDecoration(labelText: 'Blood Group'))),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(controller: _addressCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Current Address')),
                const SizedBox(height: 12),
                TextField(controller: _permAddressCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Permanent Address')),
              ],
            ),
          ),
          const SizedBox(height: 16),

          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Bank & KYC Details', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                const SizedBox(height: 14),
                TextField(controller: _bankNameCtrl, decoration: const InputDecoration(labelText: 'Bank Name')),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: TextField(controller: _accountCtrl, decoration: const InputDecoration(labelText: 'Account Number'))),
                    const SizedBox(width: 12),
                    Expanded(child: TextField(controller: _ifscCtrl, decoration: const InputDecoration(labelText: 'IFSC Code'))),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: TextField(controller: _panCtrl, decoration: const InputDecoration(labelText: 'PAN Number'))),
                    const SizedBox(width: 12),
                    Expanded(child: TextField(controller: _aadhaarCtrl, decoration: const InputDecoration(labelText: 'Aadhaar Number'))),
                  ],
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  height: 46,
                  child: ElevatedButton.icon(
                    onPressed: _saving ? null : _saveProfile,
                    icon: const Icon(Icons.save_rounded, size: 18),
                    label: Text(_saving ? 'Saving...' : 'Save Profile Changes'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 80),
        ],
      ),
    );
  }

  Widget _infoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: AppColors.textMuted, fontSize: 13)),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: const TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w600, fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}
