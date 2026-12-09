import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/constants/app_constants.dart';
import '../core/network/api_client.dart';

class AuthProvider extends ChangeNotifier {
  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();

  bool _isLoading = true;
  bool _isAuthenticated = false;
  Map<String, dynamic>? _user;
  Map<String, Map<String, bool>> _permissions = {};
  Map<String, dynamic>? _device;
  String _apiBaseUrl = AppConstants.defaultApiBaseUrl;

  bool get isLoading => _isLoading;
  bool get isAuthenticated => _isAuthenticated;
  Map<String, dynamic>? get user => _user;
  Map<String, Map<String, bool>> get permissions => _permissions;
  Map<String, dynamic>? get device => _device;
  String get apiBaseUrl => _apiBaseUrl;

  String get roleCode =>
      (_user?['role_code'] ?? _user?['role'] ?? '').toString().toUpperCase();

  String get userName =>
      (_user?['full_name'] ?? _user?['name'] ?? _user?['email'] ?? 'User').toString();

  String get userEmail => (_user?['email'] ?? '').toString();

  String get employeeCode =>
      (_user?['employee_code'] ?? _user?['employeeCode'] ?? '').toString();

  int? get employeeId {
    final val = _user?['employee_id'] ?? _user?['employeeId'];
    if (val is int) return val;
    if (val is String) return int.tryParse(val);
    return null;
  }

  bool get isSuperAdmin => roleCode == AppConstants.roleSuperAdmin;
  bool get isAdmin =>
      roleCode == AppConstants.roleSuperAdmin ||
      roleCode == AppConstants.roleAdmin ||
      roleCode == AppConstants.roleAdministrator ||
      roleCode == AppConstants.roleHrAdmin;
  bool get isEmployee => roleCode == AppConstants.roleEmployee;
  bool get isClient => roleCode == AppConstants.roleClientLogin;

  AuthProvider() {
    ApiClient.instance.onUnauthorized = () {
      logout(callApi: false);
    };
  }

  Future<void> init() async {
    _isLoading = true;
    notifyListeners();

    try {
      final prefs = await SharedPreferences.getInstance();
      final savedUrl = prefs.getString(AppConstants.apiUrlKey);
      if (savedUrl != null && savedUrl.isNotEmpty) {
        _apiBaseUrl = savedUrl;
        ApiClient.instance.setBaseUrl(savedUrl);
      }

      final token = await _secureStorage.read(key: AppConstants.tokenKey);
      if (token != null && token.isNotEmpty) {
        ApiClient.instance.setToken(token);
        final cachedUser = prefs.getString(AppConstants.userKey);
        final cachedPerms = prefs.getString(AppConstants.permissionsKey);
        if (cachedUser != null) {
          _user = jsonDecode(cachedUser) as Map<String, dynamic>;
          _isAuthenticated = true;
        }
        if (cachedPerms != null) {
          _parsePermissions(jsonDecode(cachedPerms));
        }

        // Hydrate live from /auth/me
        try {
          final res = await ApiClient.instance.dio.get('/auth/me');
          final data = res.data['data'] as Map<String, dynamic>?;
          if (data != null) {
            await _saveSession(
              token: token,
              user: data['user'] as Map<String, dynamic>?,
              permissionsRaw: data['permissions'],
              device: data['device'] as Map<String, dynamic>?,
            );
          }
        } catch (_) {
          // If offline or server waking up, keep cached session unless 401 cleared it
        }
      }
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> updateApiBaseUrl(String url) async {
    var normalized = url.trim();
    if (normalized.isEmpty) normalized = AppConstants.defaultApiBaseUrl;
    ApiClient.instance.setBaseUrl(normalized);
    _apiBaseUrl = ApiClient.instance.baseUrl;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(AppConstants.apiUrlKey, _apiBaseUrl);
    notifyListeners();
  }

  Future<String?> login(String email, String password) async {
    try {
      final deviceInfo = {
        'platform': Platform.isAndroid ? 'Android' : (Platform.isIOS ? 'iOS' : 'Mobile'),
        'userAgent': 'NKD-CRM-Flutter/1.0',
        'deviceName': Platform.localHostname,
      };

      final res = await ApiClient.instance.dio.post(
        '/auth/login',
        data: {
          'email': email.trim(),
          'password': password,
          'deviceInfo': deviceInfo,
        },
      );

      final data = res.data['data'] as Map<String, dynamic>;
      final token = data['token'] as String;
      await _saveSession(
        token: token,
        user: data['user'] as Map<String, dynamic>?,
        permissionsRaw: data['permissions'],
        device: data['device'] as Map<String, dynamic>?,
      );
      notifyListeners();
      return null;
    } catch (e) {
      return ApiClient.extractError(e, 'Login failed');
    }
  }

  Future<void> refreshMe() async {
    try {
      final res = await ApiClient.instance.dio.get('/auth/me');
      final data = res.data['data'] as Map<String, dynamic>?;
      final token = ApiClient.instance.token;
      if (data != null && token != null) {
        await _saveSession(
          token: token,
          user: data['user'] as Map<String, dynamic>?,
          permissionsRaw: data['permissions'],
          device: data['device'] as Map<String, dynamic>?,
        );
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<void> logout({bool callApi = true}) async {
    if (callApi) {
      try {
        await ApiClient.instance.dio.post('/auth/logout');
      } catch (_) {}
    }
    ApiClient.instance.setToken(null);
    _isAuthenticated = false;
    _user = null;
    _permissions = {};
    _device = null;

    await _secureStorage.delete(key: AppConstants.tokenKey);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(AppConstants.userKey);
    await prefs.remove(AppConstants.permissionsKey);
    await prefs.remove(AppConstants.deviceKey);
    notifyListeners();
  }

  bool hasPermission(String moduleCode, [String action = 'can_view']) {
    if (isSuperAdmin) return true;
    final mod = _permissions[moduleCode.toUpperCase()];
    if (mod == null) return false;
    return mod[action] == true;
  }

  bool hasAnyRole(List<String> roles) {
    final upper = roles.map((r) => r.toUpperCase()).toList();
    return upper.contains(roleCode);
  }

  Future<void> _saveSession({
    required String token,
    required Map<String, dynamic>? user,
    required dynamic permissionsRaw,
    required Map<String, dynamic>? device,
  }) async {
    ApiClient.instance.setToken(token);
    await _secureStorage.write(key: AppConstants.tokenKey, value: token);

    _user = user;
    _device = device;
    _parsePermissions(permissionsRaw);
    _isAuthenticated = user != null;

    final prefs = await SharedPreferences.getInstance();
    if (user != null) {
      await prefs.setString(AppConstants.userKey, jsonEncode(user));
    }
    if (permissionsRaw != null) {
      await prefs.setString(AppConstants.permissionsKey, jsonEncode(permissionsRaw));
    }
    if (device != null) {
      await prefs.setString(AppConstants.deviceKey, jsonEncode(device));
    }
  }

  void _parsePermissions(dynamic raw) {
    final Map<String, Map<String, bool>> parsed = {};
    if (raw is Map) {
      raw.forEach((key, value) {
        if (value is Map) {
          parsed[key.toString().toUpperCase()] = {
            'can_view': value['can_view'] == true,
            'can_create': value['can_create'] == true,
            'can_update': value['can_update'] == true,
            'can_delete': value['can_delete'] == true,
            'can_approve': value['can_approve'] == true,
            'can_export': value['can_export'] == true,
          };
        }
      });
    } else if (raw is List) {
      for (final item in raw) {
        if (item is Map) {
          final code = (item['module_code'] ?? item['code'] ?? '').toString().toUpperCase();
          if (code.isNotEmpty) {
            parsed[code] = {
              'can_view': item['can_view'] == true,
              'can_create': item['can_create'] == true,
              'can_update': item['can_update'] == true,
              'can_delete': item['can_delete'] == true,
              'can_approve': item['can_approve'] == true,
              'can_export': item['can_export'] == true,
            };
          }
        }
      }
    }
    _permissions = parsed;
  }
}
