import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../constants/app_constants.dart';

class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  late final Dio dio = Dio(
    BaseOptions(
      baseUrl: AppConstants.defaultApiBaseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 60),
      headers: {'Content-Type': 'application/json'},
    ),
  )..interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (_authToken != null && _authToken!.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $_authToken';
          }
          handler.next(options);
        },
        onError: (error, handler) {
          final status = error.response?.statusCode;
          final path = error.requestOptions.path;
          final isAuthEndpoint = path.contains('/auth/login') ||
              path.contains('/auth/register') ||
              path.contains('/auth/change-password');

          if (status == 401 && !isAuthEndpoint) {
            onUnauthorized?.call();
          }
          if (kDebugMode) {
            debugPrint('[API ERROR] ${error.requestOptions.method} $path -> $status: ${error.message}');
          }
          handler.next(error);
        },
      ),
    );

  String? _authToken;
  VoidCallback? onUnauthorized;

  String get baseUrl => dio.options.baseUrl;

  void setBaseUrl(String url) {
    var normalized = url.trim();
    if (normalized.endsWith('/')) {
      normalized = normalized.substring(0, normalized.length - 1);
    }
    if (!normalized.endsWith('/api')) {
      normalized = '$normalized/api';
    }
    dio.options.baseUrl = normalized;
  }

  void setToken(String? token) {
    _authToken = token;
  }

  String? get token => _authToken;

  String get backendOrigin {
    final base = dio.options.baseUrl;
    if (base.endsWith('/api')) {
      return base.substring(0, base.length - 4);
    }
    return base;
  }

  String getFileUrl(String? filePath) {
    if (filePath == null || filePath.isEmpty) return '';
    if (filePath.startsWith('http://') || filePath.startsWith('https://')) {
      return filePath;
    }
    final clean = filePath.startsWith('/') ? filePath : '/$filePath';
    return '$backendOrigin$clean';
  }

  static String extractError(dynamic error, [String fallback = 'Something went wrong']) {
    if (error is DioException) {
      final data = error.response?.data;
      if (data is Map && data['message'] != null) {
        return data['message'].toString();
      }
      if (data is Map && data['error'] != null) {
        return data['error'].toString();
      }
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout) {
        return 'Request timed out. Server may be waking up, please retry.';
      }
      if (error.type == DioExceptionType.connectionError) {
        return 'Unable to connect to server. Check your internet connection.';
      }
      return error.message ?? fallback;
    }
    return error?.toString() ?? fallback;
  }
}
