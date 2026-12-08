import api, { getApiBaseUrl } from './api';

const dprService = {
    getAllDprs: (params) => api.get('/dpr', { params }),
    getLockPolicy: () => api.get('/dpr/lock-policy'),
    updateLockPolicy: (data) => api.put('/dpr/lock-policy', data),
    toggleDprLock: (id, data) => api.patch(`/dpr/${id}/lock`, data),
    approveDpr: (id, data = {}) => api.post(`/dpr/${id}/approve`, data),
    rejectDpr: (id, data = {}) => api.post(`/dpr/${id}/reject`, data),
    getNotifications: (params = {}) => api.get('/dpr/notifications', { params }),
    markNotificationsRead: (data = {}) => api.post('/dpr/notifications/mark-read', data),
    getDprReviews: (id) => api.get(`/dpr/${id}/reviews`),
    addDprReview: (id, data) => api.post(`/dpr/${id}/review`, data),
    getDprById: (id) => api.get(`/dpr/${id}`),
    createDpr: (data) => api.post('/dpr', data),
    updateDpr: (id, data) => api.put(`/dpr/${id}`, data),
    deleteDpr: (id) => api.delete(`/dpr/${id}`),
    getSiteTemplate: (siteId) => api.get(`/dpr/template/${siteId}`),
    getSiteWiseArchive: (siteId) => api.get('/dpr/archive/site-wise', {
        params: siteId && siteId !== 'ALL' ? { site_id: siteId } : {}
    }),
    uploadPhoto: (formData) => api.post('/dpr/upload-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    uploadAttachment: (formData) => api.post('/dpr/upload-attachment', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getAttachmentUrl: (attachmentId, mode = 'inline') => {
        const token = localStorage.getItem('token');
        return `${getApiBaseUrl()}/dpr/attachments/${attachmentId}?mode=${encodeURIComponent(mode)}&token=${encodeURIComponent(token || '')}`;
    },
    downloadAttachment: async (attachmentId, filename = 'Supporting_Sheet') => {
        const res = await api.get(`/dpr/attachments/${attachmentId}?mode=download`, { responseType: 'blob' });
        const url = window.URL.createObjectURL(res.data);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename || 'Supporting_Sheet');
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },
    importExcelGrid: (formData) => api.post('/dpr/import-excel', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getSiteSheet: (siteId) => api.get(`/dpr/site-sheet/${siteId}`),
    saveSiteSheet: (siteId, data) => api.put(`/dpr/site-sheet/${siteId}`, data),
    getPdfUrl: (id) => {
        const token = localStorage.getItem('token');
        return `${getApiBaseUrl()}/dpr/${id}/pdf?token=${encodeURIComponent(token || '')}`;
    },
    getExcelUrl: (id) => {
        const token = localStorage.getItem('token');
        return `${getApiBaseUrl()}/dpr/${id}/excel?token=${encodeURIComponent(token || '')}`;
    },
    downloadExcel: async (id, filename = 'DPR_Report.xlsx') => {
        const res = await api.get(`/dpr/${id}/excel`, { responseType: 'blob' });
        const blob = new Blob([res.data], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    }
};

export default dprService;
