import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const categoriasApi = {
  list: () => api.get('/categorias'),
  create: (data) => api.post('/categorias', data),
  update: (id, data) => api.put(`/categorias/${id}`, data),
  remove: (id) => api.delete(`/categorias/${id}`),
};

export const productosApi = {
  list: (params = {}) => api.get('/productos', { params }),
  get: (id) => api.get(`/productos/${id}`),
  create: (data) => {
    const isFormData = data instanceof FormData;
    return api.post('/productos', data, {
      headers: isFormData ? { 'Content-Type': undefined } : undefined,
    });
  },
  update: (id, data) => {
    if (data instanceof FormData) {
      if (!data.has('_method')) {
        data.append('_method', 'PUT');
      }
      return api.post(`/productos/${id}`, data, {
        headers: { 'Content-Type': undefined },
      });
    }
    return api.put(`/productos/${id}`, data);
  },
  remove: (id) => api.delete(`/productos/${id}`),
};

export const movimientosApi = {
  list: (params = {}) => api.get('/movimientos', { params }),
  create: (data) => api.post('/movimientos', data),
};

export const ventasApi = {
  list: (params = {}) => api.get('/ventas', { params }),
  create: (data) => api.post('/ventas', data), // { metodo_pago, referencia?, observacion?, items: [{ producto_id, cantidad }] }
};

export default api;
