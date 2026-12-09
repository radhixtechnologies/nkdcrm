class AppConstants {
  AppConstants._();

  static const String appName = 'NKD CRM';
  static const String companyName = 'NKD Power Solutions Pvt. Ltd.';
  static const String companyTagline = 'Class-1 Electrical & Solar EPC';

  static const String defaultApiBaseUrl = 'https://nkd-crm-backend.onrender.com/api';

  // Storage Keys
  static const String tokenKey = 'nkd_auth_token';
  static const String userKey = 'nkd_user_json';
  static const String permissionsKey = 'nkd_permissions_json';
  static const String deviceKey = 'nkd_current_device';
  static const String apiUrlKey = 'nkd_api_base_url';

  // Role Codes
  static const String roleSuperAdmin = 'SUPER_ADMIN';
  static const String roleHrAdmin = 'HR_ADMIN';
  static const String roleAdmin = 'ADMIN';
  static const String roleAdministrator = 'ADMINISTRATOR';
  static const String roleEmployee = 'EMPLOYEE';
  static const String roleClientLogin = 'CLIENT_LOGIN';

  // Holiday Calendar 2026-2027 (matching EmployeeDashboard)
  static const List<Map<String, String>> holidayCalendar = [
    {'date': '2026-01-26', 'name': 'Republic Day', 'type': 'National'},
    {'date': '2026-03-04', 'name': 'Holi', 'type': 'Festival'},
    {'date': '2026-03-21', 'name': 'Id-ul-Fitr', 'type': 'Festival'},
    {'date': '2026-04-03', 'name': 'Good Friday', 'type': 'Gazetted'},
    {'date': '2026-04-14', 'name': 'Ambedkar Jayanti', 'type': 'Gazetted'},
    {'date': '2026-05-01', 'name': 'Maharashtra Day / Labour Day', 'type': 'Regional'},
    {'date': '2026-08-15', 'name': 'Independence Day', 'type': 'National'},
    {'date': '2026-08-28', 'name': 'Raksha Bandhan', 'type': 'Festival'},
    {'date': '2026-09-04', 'name': 'Janmashtami', 'type': 'Festival'},
    {'date': '2026-10-02', 'name': 'Gandhi Jayanti', 'type': 'National'},
    {'date': '2026-10-20', 'name': 'Dussehra', 'type': 'Festival'},
    {'date': '2026-11-08', 'name': 'Diwali', 'type': 'Festival'},
    {'date': '2026-12-25', 'name': 'Christmas Day', 'type': 'Gazetted'},
    {'date': '2027-01-26', 'name': 'Republic Day', 'type': 'National'},
  ];
}
