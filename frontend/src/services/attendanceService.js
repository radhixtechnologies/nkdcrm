import api from './api';

const attendanceService = {
    importDailyAttendance: (formData) => api.post('/daily-attendance/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),

    // List Daily Logs
    getDailyLogs: (start, end) => api.get(`/daily-attendance/list?startDate=${start}&endDate=${end}`),

    // Manual Attendance Entry for Past Dates (Requirement 18)
    recordManualAttendance: (data) => api.post('/daily-attendance/manual', data)
};

export default attendanceService;
