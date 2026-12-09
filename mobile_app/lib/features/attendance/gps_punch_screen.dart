import 'dart:async';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common_widgets.dart';

class GpsPunchScreen extends StatefulWidget {
  const GpsPunchScreen({super.key});

  @override
  State<GpsPunchScreen> createState() => _GpsPunchScreenState();
}

class _GpsPunchScreenState extends State<GpsPunchScreen> {
  late Timer _timer;
  String _istTime = Formatters.istClockString();
  bool _loading = true;
  bool _punching = false;
  Position? _position;
  String? _gpsError;
  List<Map<String, dynamic>> _history = [];

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _istTime = Formatters.istClockString());
    });
    _initAll();
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  Future<void> _initAll() async {
    await Future.wait([_fetchGps(), _loadHistory()]);
  }

  Future<void> _fetchGps() async {
    setState(() => _gpsError = null);
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        setState(() => _gpsError = 'Location services are disabled.');
        return;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        setState(() => _gpsError = 'Location permission denied.');
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
      );
      if (mounted) setState(() => _position = pos);
    } catch (e) {
      if (mounted) setState(() => _gpsError = e.toString());
    }
  }

  Future<void> _loadHistory() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance.dio.get('/attendance/tracker/history');
      final List raw = (res.data['data'] ?? []) as List;
      _history = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (_) {
      // ignore if empty
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _punch(bool isCheckIn) async {
    setState(() => _punching = true);
    try {
      if (_position == null) {
        await _fetchGps();
      }
      final payload = {
        if (_position != null) 'latitude': _position!.latitude,
        if (_position != null) 'longitude': _position!.longitude,
        if (_position != null) 'location_accuracy': _position!.accuracy,
        'punch_address': _position != null
            ? 'GPS (${_position!.latitude.toStringAsFixed(5)}, ${_position!.longitude.toStringAsFixed(5)})'
            : 'Mobile App Punch',
      };

      final endpoint = isCheckIn ? '/attendance/tracker/check-in' : '/attendance/tracker/check-out';
      final res = await ApiClient.instance.dio.post(endpoint, data: payload);
      if (mounted) {
        showAppSnack(context, (res.data['message'] ?? (isCheckIn ? 'Checked In!' : 'Checked Out!')).toString());
        _loadHistory();
      }
    } catch (e) {
      if (mounted) showAppSnack(context, ApiClient.extractError(e), isError: true);
    } finally {
      if (mounted) setState(() => _punching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    return RefreshIndicator(
      onRefresh: _initAll,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          HeroBanner(
            badge: 'LIVE IST GPS ATTENDANCE',
            title: auth.userName,
            subtitle: _istTime,
            trailing: IconButton(
              onPressed: _fetchGps,
              icon: const Icon(Icons.my_location_rounded, color: Colors.white),
              tooltip: 'Refresh GPS',
            ),
          ),
          const SizedBox(height: 16),

          EnterpriseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      _position != null ? Icons.gps_fixed_rounded : Icons.gps_not_fixed_rounded,
                      color: _position != null ? AppColors.emerald : AppColors.amber,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _position != null
                            ? 'Lat: ${_position!.latitude.toStringAsFixed(5)}, Lng: ${_position!.longitude.toStringAsFixed(5)} (±${_position!.accuracy.toStringAsFixed(0)}m)'
                            : (_gpsError ?? 'Acquiring GPS location...'),
                        style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                      ),
                    ),
                    TextButton(onPressed: _fetchGps, child: const Text('Refresh')),
                  ],
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: SizedBox(
                        height: 52,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(backgroundColor: AppColors.emerald),
                          onPressed: _punching ? null : () => _punch(true),
                          icon: const Icon(Icons.login_rounded),
                          label: const Text('Check In'),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: SizedBox(
                        height: 52,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose),
                          onPressed: _punching ? null : () => _punch(false),
                          icon: const Icon(Icons.logout_rounded),
                          label: const Text('Check Out'),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          const Text('90-Day Punch History', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          const SizedBox(height: 10),

          if (_loading)
            const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
          else if (_history.isEmpty)
            const EmptyStateWidget(
              icon: Icons.history_rounded,
              title: 'No punch logs yet',
              message: 'Your GPS check-ins and check-outs will appear here.',
            )
          else
            ..._history.map((log) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: EnterpriseCard(
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.primary50,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(Icons.fingerprint_rounded, color: AppColors.primary600),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              Formatters.date(log['date'] ?? log['punch_time'] ?? log['created_at']),
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'In: ${log['check_in'] ?? log['in_time'] ?? '—'}  •  Out: ${log['check_out'] ?? log['out_time'] ?? '—'}',
                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                            ),
                            if (log['punch_address'] != null)
                              Text(
                                log['punch_address'].toString(),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                              ),
                          ],
                        ),
                      ),
                      StatusBadge((log['status'] ?? log['punch_type'] ?? 'PRESENT').toString()),
                    ],
                  ),
                ),
              );
            }),
          const SizedBox(height: 80),
        ],
      ),
    );
  }
}
