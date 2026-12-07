import api from './api';

const vendorService = {
    getVendors: (params) => api.get('/vendors', { params }),
    getCategories: () => api.get('/vendors/categories'),
    getVendorStats: () => api.get('/vendors/stats'),
    createVendor: (data) => api.post('/vendors', data),
    updateVendor: (id, data) => api.put(`/vendors/${id}`, data),
    deleteVendor: (id) => api.delete(`/vendors/${id}`),

    getAgreements: (vendorId) => api.get('/vendors/agreements', { params: { vendor_id: vendorId } }),
    createAgreement: (data) => api.post('/vendors/agreements', data),
    updateAgreement: (id, data) => api.put(`/vendors/agreements/${id}`, data),
    deleteAgreement: (id) => api.delete(`/vendors/agreements/${id}`),
};

export default vendorService;

