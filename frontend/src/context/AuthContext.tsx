import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient, ApiError } from '@/services/api/apiClient';

export interface User {
  id: string;
  fullName: string;
  email: string;
  organization?: string;
  isVerified: boolean;
  role: string;
}

interface RegisterData {
  fullName: string;
  email: string;
  organization?: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
}

interface AuthResult {
  success: boolean;
  message?: string;
  status?: number;
  isNetworkError?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (data: RegisterData) => Promise<AuthResult>;
  verifyEmail: (token: string) => Promise<{ success: boolean; message: string }>;
  resendVerification: (email: string) => Promise<{ success: boolean; message: string }>;
  forgotPassword: (email: string) => Promise<{ success: boolean; message: string; resetToken?: string }>;
  resetPassword: (token: string, newPass: string, confPass: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
}

const TOKEN_KEY = 'dbsentinel_auth_token';
const USER_KEY = 'dbsentinel_user';

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  login: async () => ({ success: false }),
  register: async () => ({ success: false }),
  verifyEmail: async () => ({ success: false, message: '' }),
  resendVerification: async () => ({ success: false, message: '' }),
  forgotPassword: async () => ({ success: false, message: '' }),
  resetPassword: async () => ({ success: false, message: '' }),
  logout: () => {},
});

function readStoredToken(): string | null {
  const saved = localStorage.getItem(TOKEN_KEY);
  if (!saved || saved.startsWith('sentinel_session_')) {
    localStorage.removeItem(TOKEN_KEY);
    return null;
  }
  return saved;
}

function readStoredUser(hasToken: boolean): User | null {
  if (!hasToken) {
    localStorage.removeItem(USER_KEY);
    return null;
  }
  const savedUser = localStorage.getItem(USER_KEY);
  if (!savedUser) return null;
  try {
    return JSON.parse(savedUser) as User;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

function formatAuthError(err: unknown, fallback: string): AuthResult {
  if (err instanceof ApiError) {
    return {
      success: false,
      message: err.detail || fallback,
      status: err.status,
      isNetworkError: err.isNetworkError,
    };
  }
  if (err instanceof Error && err.message) {
    return { success: false, message: err.message };
  }
  return { success: false, message: fallback };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [user, setUser] = useState<User | null>(() => readStoredUser(Boolean(readStoredToken())));
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    apiClient.setToken(null);
  }, []);

  useEffect(() => {
    apiClient.setToken(token);
  }, [token]);

  // Verify existing stored JWT with backend when present
  useEffect(() => {
    if (!token) return;
    let active = true;
    apiClient
      .get<any>('/auth/me')
      .then((res) => {
        if (!active || !res.data) return;
        const u: User = {
          id: res.data.id,
          fullName: res.data.full_name || res.data.fullName || res.data.email,
          email: res.data.email,
          organization: res.data.organization_name || res.data.organization,
          isVerified: res.data.is_verified ?? true,
          role: res.data.role || 'viewer',
        };
        setUser(u);
        localStorage.setItem(USER_KEY, JSON.stringify(u));
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          logout();
        }
      });
    return () => {
      active = false;
    };
  }, [token, logout]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    setIsLoading(true);
    try {
      const res = await apiClient.post<{ access_token: string; user: any }>('/auth/login', {
        email: email.trim(),
        password,
      });

      if (!res.data?.access_token || !res.data?.user) {
        setIsLoading(false);
        return {
          success: false,
          message: 'Unexpected response from authentication server.',
        };
      }

      const backendUser = res.data.user;
      const u: User = {
        id: backendUser.id,
        fullName: backendUser.full_name || backendUser.fullName || backendUser.email,
        email: backendUser.email,
        organization: backendUser.organization_name || backendUser.organization,
        isVerified: backendUser.is_verified ?? true,
        role: backendUser.role || 'viewer',
      };

      setToken(res.data.access_token);
      setUser(u);
      localStorage.setItem(TOKEN_KEY, res.data.access_token);
      localStorage.setItem(USER_KEY, JSON.stringify(u));
      apiClient.setToken(res.data.access_token);
      setIsLoading(false);
      return { success: true };
    } catch (err) {
      setIsLoading(false);
      return formatAuthError(err, 'Authentication failed. Please check your credentials.');
    }
  };

  const register = async (data: RegisterData): Promise<AuthResult> => {
    setIsLoading(true);
    try {
      const res = await apiClient.post<{ access_token: string; user: any }>('/auth/register', {
        full_name: data.fullName.trim(),
        email: data.email.trim(),
        organization_name: data.organization?.trim() || undefined,
        organization: data.organization?.trim() || undefined,
        password: data.password,
        confirm_password: data.confirmPassword,
        terms_accepted: data.termsAccepted,
      });

      if (!res.data?.user?.id || !res.data?.access_token) {
        setIsLoading(false);
        return {
          success: false,
          message: 'Registration did not return a valid account confirmation.',
        };
      }

      setIsLoading(false);
      return {
        success: true,
        message: 'Account created successfully! Please sign in with your new credentials.',
      };
    } catch (err) {
      setIsLoading(false);
      return formatAuthError(err, 'Failed to create account. Please verify your information.');
    }
  };

  const verifyEmail = async (vToken: string) => {
    try {
      const res = await apiClient.get<{ success?: boolean; message?: string }>(
        `/auth/verify-email?token=${encodeURIComponent(vToken)}`
      );
      if (user) {
        const updated = { ...user, isVerified: true };
        setUser(updated);
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      }
      return {
        success: true,
        message: res.data?.message || 'Email verified successfully.',
      };
    } catch (err) {
      const formatted = formatAuthError(err, 'Invalid or expired verification token.');
      return { success: false, message: formatted.message || 'Verification failed.' };
    }
  };

  const resendVerification = async (email: string) => {
    try {
      const res = await apiClient.post<{ message?: string }>('/auth/resend-verification', { email });
      return {
        success: true,
        message: res.data?.message || `Verification instructions requested for ${email}.`,
      };
    } catch (err) {
      const formatted = formatAuthError(err, 'Unable to resend verification email.');
      return { success: false, message: formatted.message || 'Resend failed.' };
    }
  };

  const forgotPassword = async (email: string) => {
    try {
      const res = await apiClient.post<{ message?: string; reset_token?: string }>(
        '/auth/forgot-password',
        { email: email.trim() }
      );
      return {
        success: true,
        message:
          res.data?.message ||
          `If this email is registered, password reset instructions have been sent.`,
        resetToken: res.data?.reset_token,
      };
    } catch (err) {
      const formatted = formatAuthError(err, 'Unable to process password reset request.');
      return { success: false, message: formatted.message || 'Request failed.' };
    }
  };

  const resetPassword = async (rstToken: string, newPass: string, confPass: string) => {
    try {
      const res = await apiClient.post<{ message?: string }>('/auth/reset-password', {
        token: rstToken.trim(),
        new_password: newPass,
        confirm_password: confPass,
      });
      return {
        success: true,
        message: res.data?.message || 'Password reset successfully. Please sign in.',
      };
    } catch (err) {
      const formatted = formatAuthError(err, 'Password reset failed.');
      return { success: false, message: formatted.message || 'Password reset failed.' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isLoading,
        login,
        register,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
