import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../features/assets/assets_screen.dart';
import '../features/attendance/attendance_screen.dart';
import '../features/attendance/gps_punch_screen.dart';
import '../features/attendance/site_shift_screen.dart';
import '../features/auth/login_screen.dart';
import '../features/auth/profile_screen.dart';
import '../features/auth/unauthorized_screen.dart';
import '../features/benefits/benefits_screen.dart';
import '../features/dashboard/dashboard_screen.dart';
import '../features/dpr/dpr_management_screen.dart';
import '../features/dpr/dpr_reports_screen.dart';
import '../features/employees/employee_details_screen.dart';
import '../features/employees/employee_form_screen.dart';
import '../features/employees/employees_screen.dart';
import '../features/employees/letters_screen.dart';
import '../features/finance/invoices_screen.dart';
import '../features/finance/vendor_payments_screen.dart';
import '../features/finance/vendors_screen.dart';
import '../features/governance/audit_security_screen.dart';
import '../features/governance/reports_screen.dart';
import '../features/governance/user_management_screen.dart';
import '../features/leaves/leaves_screen.dart';
import '../features/payroll/payroll_screen.dart';
import '../features/procurement/procurement_tracker_screen.dart';
import '../features/recruitment/recruitment_screen.dart';
import '../features/sites/sites_screen.dart';
import '../providers/auth_provider.dart';
import '../widgets/main_shell.dart';

GoRouter buildAppRouter(AuthProvider auth) {
  return GoRouter(
    initialLocation: '/dashboard',
    refreshListenable: auth,
    redirect: (context, state) {
      if (auth.isLoading) return null;
      final loc = state.matchedLocation;
      final isPublic = loc == '/login' || loc == '/unauthorized';

      if (!auth.isAuthenticated && !isPublic) {
        return '/login';
      }
      if (auth.isAuthenticated && loc == '/login') {
        return '/dashboard';
      }

      // RBAC checks
      if (auth.isAuthenticated) {
        if (loc == '/users' && !auth.isSuperAdmin) return '/unauthorized';
        if (loc == '/audit-security' && !auth.hasAnyRole(['SUPER_ADMIN', 'ADMIN', 'ADMINISTRATOR', 'HR_ADMIN'])) {
          return '/unauthorized';
        }
        final permMap = <String, String>{
          '/dpr': 'DPR',
          '/dpr-reports': 'DPR',
          '/procurement': 'PROCUREMENT',
          '/site-shift': 'SITES',
          '/sites': 'SITES',
          '/assets': 'ASSETS',
          '/invoices': 'INVOICES',
          '/vendor-payments': 'VENDORS',
          '/vendors': 'VENDORS',
          '/payroll': 'PAYROLL',
          '/benefits': 'BENEFITS',
          '/employees': 'EMPLOYEES',
          '/letters': 'EMPLOYEES',
          '/attendance': 'ATTENDANCE',
          '/mobile': 'ATTENDANCE',
          '/leaves': 'LEAVES',
          '/recruitment': 'RECRUITMENT',
          '/reports': 'REPORTS',
        };

        for (final entry in permMap.entries) {
          if (loc == entry.key || loc.startsWith('${entry.key}/')) {
            if (!auth.hasPermission(entry.value, 'can_view')) {
              return '/unauthorized';
            }
          }
        }
      }
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/unauthorized', builder: (_, _) => const UnauthorizedScreen()),
      ShellRoute(
        builder: (context, state, child) => MainShell(
          currentLocation: state.matchedLocation,
          child: child,
        ),
        routes: [
          GoRoute(path: '/', redirect: (_, _) => '/dashboard'),
          GoRoute(path: '/dashboard', builder: (_, _) => const DashboardScreen()),
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(path: '/dpr', builder: (_, _) => const DprManagementScreen()),
          GoRoute(path: '/dpr-reports', builder: (_, _) => const DprReportsScreen()),
          GoRoute(path: '/procurement', builder: (_, _) => const ProcurementTrackerScreen()),
          GoRoute(path: '/site-shift', builder: (_, _) => const SiteShiftScreen()),
          GoRoute(path: '/sites', builder: (_, _) => const SitesScreen()),
          GoRoute(path: '/assets', builder: (_, _) => const AssetsScreen()),
          GoRoute(path: '/invoices', builder: (_, _) => const InvoicesScreen()),
          GoRoute(path: '/vendor-payments', builder: (_, _) => const VendorPaymentsScreen()),
          GoRoute(path: '/vendors', builder: (_, _) => const VendorsScreen()),
          GoRoute(path: '/payroll', builder: (_, _) => const PayrollScreen()),
          GoRoute(path: '/benefits', builder: (_, _) => const BenefitsScreen()),
          GoRoute(path: '/employees', builder: (_, _) => const EmployeesScreen()),
          GoRoute(path: '/employees/new', builder: (_, _) => const EmployeeFormScreen()),
          GoRoute(
            path: '/employees/:id/edit',
            builder: (_, state) => EmployeeFormScreen(employeeCode: state.pathParameters['id']),
          ),
          GoRoute(
            path: '/employees/:id',
            builder: (_, state) => EmployeeDetailsScreen(employeeId: state.pathParameters['id'] ?? ''),
          ),
          GoRoute(path: '/letters', builder: (_, _) => const LettersScreen()),
          GoRoute(path: '/attendance', builder: (_, _) => const AttendanceScreen()),
          GoRoute(path: '/leaves', builder: (_, _) => const LeavesScreen()),
          GoRoute(path: '/recruitment', builder: (_, _) => const RecruitmentScreen()),
          GoRoute(path: '/mobile', builder: (_, _) => const GpsPunchScreen()),
          GoRoute(path: '/reports', builder: (_, _) => const ReportsScreen()),
          GoRoute(path: '/users', builder: (_, _) => const UserManagementScreen()),
          GoRoute(path: '/audit-security', builder: (_, _) => const AuditSecurityScreen()),
        ],
      ),
    ],
    errorBuilder: (_, _) => const Scaffold(
      body: Center(child: Text('Page not found')),
    ),
  );
}
