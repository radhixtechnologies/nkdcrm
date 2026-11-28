import api from './api';

const attendanceService = {
    importDailyAttendance: (formData) => api.post('/daily-attendance/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),

    // List Daily Logs
    getDailyLogs: (start, end) => api.get(`/daily-attendance/list?startDate=${start}&endDate=${end}`),

    // Manual Attendance Entry for Past Dates (Requirement 18)
    recordManualAttendance: (data) => api.post('/daily-attendance/manual', data),

    // Bulk Old / Past Attendance Entry across Date Range
    recordBulkPastAttendance: (data) => api.post('/daily-attendance/manual-range', data),

    // Update or Delete existing Daily Attendance Record
    updateDailyAttendance: (id, data) => api.put(`/daily-attendance/${id}`, data),
    deleteDailyAttendance: (id) => api.delete(`/daily-attendance/${id}`)
};

export default attendanceService;
