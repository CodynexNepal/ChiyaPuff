import axios from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { compressJsonLz4, decompressJsonLz4 } from '../utils/lz4';

export const ACCESS_TOKEN_KEY = 'chiya_guff_access_token';
export const REFRESH_TOKEN_KEY = 'chiya_guff_refresh_token';

function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host) {
      return `http://${host}:4000/api/v1`;
    }
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api/v1';
  }
  return 'http://localhost:4000/api/v1';
}

const API_URL = resolveApiUrl();
const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
export { API_URL };

export async function uploadMultipart(
  endpoint: '/uploads/image' | '/uploads/file',
  formData: FormData,
): Promise<{ filename: string; mimetype: string; size: number; url: string }> {
  const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${endpoint}`);
    xhr.timeout = 45000;
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      let json: {
        data?: { filename: string; mimetype: string; size: number; url: string };
        error?: { code?: string; message?: string };
        filename?: string;
        mimetype?: string;
        size?: number;
        url?: string;
        message?: string;
      } = {};
      try {
        json = JSON.parse(xhr.responseText || '{}');
      } catch {
        // non-JSON response
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const msg = json.error?.message || json.message;
        reject(new Error(msg || `Upload failed (${xhr.status})`));
        return;
      }

      const payload = json.data || json;
      if (!payload.url) {
        reject(new Error('Upload response missing file URL'));
        return;
      }

      resolve({
        filename: payload.filename || 'file',
        mimetype: payload.mimetype || 'application/octet-stream',
        size: payload.size || 0,
        url: payload.url,
      });
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file'));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));
    xhr.send(formData);
  });
}

export function resolveMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) {
    return `${API_ORIGIN}${trimmed}`;
  }
  const s3Match = /\/images\/([a-zA-Z0-9._-]+)$/.exec(trimmed);
  if (s3Match && trimmed.includes('storage.') && trimmed.includes('neon.tech')) {
    return `${API_ORIGIN}/api/v1/uploads/images/${s3Match[1]}`;
  }
  return trimmed;
}

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  config.headers['X-Accept-Compression'] = 'lz4';
  const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData) {
    if (typeof (config.headers as { delete?: (k: string) => void }).delete === 'function') {
      (config.headers as { delete: (k: string) => void }).delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
    }
    config.timeout = Math.max(config.timeout || 15000, 45000);
    return config;
  }
  if (
    config.data &&
    typeof config.data === 'object' &&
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
    if (error.response?.status === 401 && !originalRequest._retry && !isRefreshing) {
      originalRequest._retry = true;
      isRefreshing = true;
      try {
        const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
        if (!refreshToken) {
          throw new Error('No refresh token');
        }
        const res = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
        const { accessToken, refreshToken: newRefresh } = res.data.data.tokens;
        await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
        await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, newRefresh);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch {
        await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
        await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  },
);
