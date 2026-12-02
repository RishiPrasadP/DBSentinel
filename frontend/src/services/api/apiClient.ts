// Centralized API client for DBSentinel FastAPI backend
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

export const AUTH_TOKEN_STORAGE_KEY = 'dbsentinel_auth_token';
export const AUTH_REFRESH_TOKEN_STORAGE_KEY = 'dbsentinel_refresh_token';

const PUBLIC_AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

function isPublicAuthEndpoint(endpoint: string): boolean {
  const pathOnly = endpoint.split('?')[0];
  return PUBLIC_AUTH_ENDPOINTS.some((pub) => pathOnly === pub || pathOnly.startsWith(`${pub}/`));
}

export function isJwtExpiredOrExpiring(token: string, skewSeconds = 15): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== 'number') return true;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return true;
  }
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
  timestamp: string;
}

export type ApiErrorCode =
  | 'CONFLICT'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SERVER_ERROR'
  | 'NETWORK_ERROR'
  | 'HTTP_ERROR';

export class ApiError extends Error {
  status: number;
  detail: string;
  isNetworkError: boolean;
  code: ApiErrorCode;

  constructor(
    status: number,
    detail: string,
    isNetworkError = false,
    code: ApiErrorCode = 'HTTP_ERROR'
  ) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.isNetworkError = isNetworkError;
    this.code = code;
  }
}

function extractBackendDetail(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const record = body as Record<string, unknown>;

  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail.trim();
  }

  if (Array.isArray(record.detail)) {
    const parts = record.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as { msg?: unknown; loc?: unknown };
          const msg = typeof obj.msg === 'string' ? obj.msg : '';
          const loc = Array.isArray(obj.loc)
            ? obj.loc.filter((seg) => seg !== 'body').join('.')
            : '';
          return loc ? `${loc}: ${msg}` : msg;
        }
        return '';
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join('; ');
  }

  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message.trim();
  }

  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error.trim();
  }

  return '';
}

function mapHttpError(status: number, statusText: string, backendDetail: string): ApiError {
  if (status === 409) {
    return new ApiError(
      status,
      backendDetail || 'Conflict: this account or resource already exists.',
      false,
      'CONFLICT'
    );
  }
  if (status === 400 || status === 422) {
    return new ApiError(
      status,
      backendDetail || 'Validation error: please review the submitted fields.',
      false,
      'VALIDATION_ERROR'
    );
  }
  if (status === 401) {
    return new ApiError(
      status,
      backendDetail || 'Authentication failed: invalid credentials or expired session.',
      false,
      'UNAUTHORIZED'
    );
  }
  if (status === 403) {
    return new ApiError(
      status,
      backendDetail || 'Permission denied: you are not authorized to perform this action.',
      false,
      'FORBIDDEN'
    );
  }
  if (status === 404) {
    return new ApiError(
      status,
      backendDetail || 'Requested resource was not found.',
      false,
      'NOT_FOUND'
    );
  }
  if (status >= 500) {
    return new ApiError(
      status,
      backendDetail || 'Internal server error occurred on the backend service.',
      false,
      'SERVER_ERROR'
    );
  }
  return new ApiError(
    status,
    backendDetail || `HTTP Error ${status}${statusText ? `: ${statusText}` : ''}`,
    false,
    'HTTP_ERROR'
  );
}

class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private refreshTokenValue: string | null = null;
  private refreshPromise: Promise<string | null> | null = null;
  private unauthorizedListeners = new Set<() => void>();
  private handlingUnauthorized = false;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    const saved = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    this.token = saved && !saved.startsWith('sentinel_session_') ? saved : null;
    const savedRefresh = localStorage.getItem(AUTH_REFRESH_TOKEN_STORAGE_KEY);
    this.refreshTokenValue = savedRefresh || null;
  }

  getToken(): string | null {
    if (this.token) {
      return this.token;
    }
    const saved = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (saved && !saved.startsWith('sentinel_session_')) {
      this.token = saved;
      return saved;
    }
    return null;
  }

  getRefreshToken(): string | null {
    if (this.refreshTokenValue) {
      return this.refreshTokenValue;
    }
    const saved = localStorage.getItem(AUTH_REFRESH_TOKEN_STORAGE_KEY);
    if (saved) {
      this.refreshTokenValue = saved;
      return saved;
    }
    return null;
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      this.handlingUnauthorized = false;
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  }

  setTokens(accessToken: string | null, refreshToken?: string | null) {
    this.setToken(accessToken);
    if (refreshToken !== undefined) {
      this.refreshTokenValue = refreshToken;
      if (refreshToken) {
        localStorage.setItem(AUTH_REFRESH_TOKEN_STORAGE_KEY, refreshToken);
      } else {
        localStorage.removeItem(AUTH_REFRESH_TOKEN_STORAGE_KEY);
      }
    }
  }

  onUnauthorized(listener: () => void): () => void {
    this.unauthorizedListeners.add(listener);
    return () => {
      this.unauthorizedListeners.delete(listener);
    };
  }

  private notifyUnauthorized() {
    if (this.handlingUnauthorized) return;
    this.handlingUnauthorized = true;
    this.setTokens(null, null);
    this.unauthorizedListeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore subscriber error during cleanup
      }
    });
  }

  async ensureValidToken(): Promise<string | null> {
    const current = this.getToken();
    if (current && !isJwtExpiredOrExpiring(current)) {
      return current;
    }
    if (this.getRefreshToken()) {
      return this.attemptTokenRefresh();
    }
    return null;
  }

  private async attemptTokenRefresh(): Promise<string | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      return null;
    }

    this.refreshPromise = (async () => {
      try {
        const res = await fetch(`${this.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) {
          return null;
        }
        const data = (await res.json()) as {
          access_token?: string;
          refresh_token?: string;
        };
        if (!data?.access_token) {
          return null;
        }
        this.setTokens(data.access_token, data.refresh_token ?? refreshToken);
        return data.access_token;
      } catch {
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    hasRetried = false
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    const isPublicAuth = isPublicAuthEndpoint(endpoint);
    if (!isPublicAuth) {
      const activeToken = this.getToken();
      if (activeToken) {
        headers['Authorization'] = `Bearer ${activeToken}`;
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch {
      throw new ApiError(
        0,
        'Unable to connect to the DBSentinel backend server. Please verify the backend service is running.',
        true,
        'NETWORK_ERROR'
      );
    }

    if (response.status === 401 && !isPublicAuth) {
      if (!hasRetried && this.getRefreshToken()) {
        const refreshedToken = await this.attemptTokenRefresh();
        if (refreshedToken) {
          return this.request<T>(endpoint, options, true);
        }
      }

      let unauthorizedBody: unknown = null;
      try {
        const text = await response.text();
        unauthorizedBody = text ? JSON.parse(text) : null;
      } catch {
        unauthorizedBody = null;
      }

      this.notifyUnauthorized();
      const detail = extractBackendDetail(unauthorizedBody);
      throw mapHttpError(response.status, response.statusText, detail);
    }

    if (response.status === 204) {
      return {
        success: true,
        data: undefined as T,
        timestamp: new Date().toISOString(),
      };
    }

    let parsedBody: unknown = null;
    try {
      const text = await response.text();
      parsedBody = text ? JSON.parse(text) : null;
    } catch {
      parsedBody = null;
    }

    if (!response.ok) {
      const detail = extractBackendDetail(parsedBody);
      throw mapHttpError(response.status, response.statusText, detail);
    }

    if (
      parsedBody &&
      typeof parsedBody === 'object' &&
      'success' in parsedBody &&
      'data' in parsedBody
    ) {
      return parsedBody as ApiResponse<T>;
    }

    return {
      success: true,
      data: parsedBody as T,
      timestamp: new Date().toISOString(),
    };
  }

  get<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'GET' });
  }

  post<T>(endpoint: string, body: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  put<T>(endpoint: string, body: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  patch<T>(endpoint: string, body: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
