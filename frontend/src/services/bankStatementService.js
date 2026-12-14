import api from './api';

const bankStatementService = {
    list: (params = {}) => api.get('/bank-statements', { params }),
    upload: (formData) =>
        api.post('/bank-statements', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }),
    downloadBlob: (id, mode = 'download') =>
        api.get(`/bank-statements/${id}/download`, {
            params: { mode },
            responseType: 'blob'
        }),
    update: (id, data) => api.put(`/bank-statements/${id}`, data),
    remove: (id) => api.delete(`/bank-statements/${id}`)
};

export default bankStatementService;
