import api from './api';

const siteExpenseService = {
    getMeta: () => api.get('/site-expenses/meta'),
    getStats: () => api.get('/site-expenses/stats'),
    list: (params = {}) => api.get('/site-expenses', { params }),
    getById: (id) => api.get(`/site-expenses/${id}`),
    create: (data) => api.post('/site-expenses', data),
    reply: (id, data) => api.post(`/site-expenses/${id}/reply`, data),
    financeAction: (id, data) => api.post(`/site-expenses/${id}/finance-action`, data),
    remove: (id) => api.delete(`/site-expenses/${id}`),
    uploadProofs: (files, category = 'SITE_EXPENSE_PROOF') => {
        const formData = new FormData();
        Array.from(files || []).forEach((f) => formData.append('file', f));
        formData.append('category', category);
        return api.post('/site-expenses/upload-proof', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }
};

export default siteExpenseService;
