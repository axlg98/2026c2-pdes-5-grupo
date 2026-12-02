import { api } from './api';
import { handleError } from './handleError';

export const obtenerReportesAdminService = async () => {
  try {
    const response = await api.get('/admin/reportes');
    return response.data;
  } catch (error) {
    return Promise.reject(handleError(error, 'No se pudieron consultar los reportes.'));
  }
};

export const obtenerResenasAdminService = async () => {
  try {
    const response = await api.get('/favoritos/resenas');
    return response.data;
  } catch (error) {
    return Promise.reject(handleError(error, 'No se pudieron consultar las reseñas.'));
  }
};
