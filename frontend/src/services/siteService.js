import api from './api';

const siteService = {
    getAllSites: () => api.get('/sites'),
    getSites: () => api.get('/sites'),
    createSite: (data) => api.post('/sites', data),
    updateSite: (id, data) => api.put(`/sites/${id}`, data),
    deleteSite: (id) => api.delete(`/sites/${id}`),
    updateGeofence: (id, data) => api.put(`/sites/${id}/geofence`, data),
    bulkUpdateGeofence: (data) => api.put('/sites/geofence/bulk', data),
    getProfitability: () => api.get('/sites/profitability')
};

export default siteService;
