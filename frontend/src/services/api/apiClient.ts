// Centralized API client for DBSentinel FastAPI backend
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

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

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    const saved = localStorage.getItem('dbsentinel_auth_token');
    this.token = saved && !saved.startsWith('sentinel_session_') ? saved : null;
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('dbsentinel_auth_token', token);
    } else {
      localStorage.removeItem('dbsentinel_auth_token');
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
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
