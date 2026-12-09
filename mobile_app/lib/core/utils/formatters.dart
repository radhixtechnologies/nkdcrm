import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../theme/app_theme.dart';

class Formatters {
  Formatters._();

  static final NumberFormat _inrFormat = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  static final NumberFormat _inrDecimalFormat = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 2,
  );

  static String currency(dynamic value, {bool decimals = false}) {
    final num val = switch (value) {
      num n => n,
      String s => num.tryParse(s) ?? 0,
      _ => 0,
    };
    return decimals ? _inrDecimalFormat.format(val) : _inrFormat.format(val);
  }

  static String date(dynamic raw, {String pattern = 'dd MMM yyyy'}) {
    if (raw == null) return '—';
    final str = raw.toString();
    if (str.isEmpty) return '—';
    final parsed = DateTime.tryParse(str);
    if (parsed == null) return str;
    return DateFormat(pattern).format(parsed.toLocal());
  }

  static String dateTime(dynamic raw) {
    return date(raw, pattern: 'dd MMM yyyy, hh:mm a');
  }

  static DateTime nowIst() {
    final utc = DateTime.now().toUtc();
    return utc.add(const Duration(hours: 5, minutes: 30));
  }

  static String istClockString() {
    return DateFormat('dd MMM yyyy • hh:mm:ss a').format(nowIst());
  }

  static Color statusColor(String? status) {
    switch ((status ?? '').toUpperCase()) {
      case 'ACTIVE':
      case 'PRESENT':
      case 'APPROVED':
      case 'PAID':
      case 'DELIVERED':
      case 'COMPLETED':
      case 'LOCKED':
      case 'VERIFIED':
        return AppColors.emerald;
      case 'PENDING':
      case 'IN_PROGRESS':
      case 'PARTIAL':
      case 'HALF_DAY':
      case 'DRAFT':
      case 'PROCESSING':
        return AppColors.amber;
      case 'ABSENT':
      case 'REJECTED':
      case 'CANCELLED':
      case 'INACTIVE':
      case 'TERMINATED':
      case 'OVERDUE':
        return AppColors.rose;
      default:
        return AppColors.primary600;
    }
  }

  static Color statusBgColor(String? status) {
    switch ((status ?? '').toUpperCase()) {
      case 'ACTIVE':
      case 'PRESENT':
      case 'APPROVED':
      case 'PAID':
      case 'DELIVERED':
      case 'COMPLETED':
      case 'LOCKED':
      case 'VERIFIED':
        return AppColors.emeraldBg;
      case 'PENDING':
      case 'IN_PROGRESS':
      case 'PARTIAL':
      case 'HALF_DAY':
      case 'DRAFT':
      case 'PROCESSING':
        return AppColors.amberBg;
      case 'ABSENT':
      case 'REJECTED':
      case 'CANCELLED':
      case 'INACTIVE':
      case 'TERMINATED':
      case 'OVERDUE':
        return AppColors.roseBg;
      default:
        return AppColors.primary50;
    }
  }
}
