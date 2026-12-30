import axios from 'axios';
import { compressJsonLz4, decompressJsonLz4 } from '../utils/lz4';

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'https://chiya-puff.vercel.app/api/v1';

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  config.headers['X-Accept-Compression'] = 'lz4';
  if (
    config.data &&
    typeof config.data === 'object' &&
    !(typeof FormData !== 'undefined' && config.data instanceof FormData) &&
    JSON.stringify(config.data).length >= 512
  ) {
    config.data = { _lz4: compressJsonLz4(config.data) };
    config.headers['X-Content-Compression'] = 'lz4';
  }
  return config;
});

let isRefreshing = false;

api.interceptors.response.use(
  (response) => {
    if (
      response.data &&
      typeof response.data === 'object' &&
      typeof response.data._lz4 === 'string'
    ) {
      response.data = decompressJsonLz4(response.data._lz4);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (
      typeof window !== 'undefined' &&
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !isRefreshing &&
      !String(originalRequest?.url || '').includes('/auth/')
    ) {
      originalRequest._retry = true;
      isRefreshing = true;
      try {
        await axios.post(
          `${API_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        return api(originalRequest);
      } catch {
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      } finally {
        isRefreshing = false;
      }
    } else if (
      typeof window !== 'undefined' &&
      error.response?.status === 401 &&
      window.location.pathname !== '/login'
    ) {
      window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);
