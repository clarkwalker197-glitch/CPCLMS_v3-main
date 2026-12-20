// ============================================================
// API Client Utility
// - Handles JWT tokens (localStorage fallback)
// - Provides typed request/response methods
// ============================================================

import { reportNetworkStatus } from './network-status';
import type { BorrowedBooksResponse, CurrentBorrowersResponse } from './current-borrowers';

function retryAfterMs(response: Response, fallbackMs: number): number {
  const retryAfter = response.headers.get('Retry-After');
  if (!retryAfter) return fallbackMs;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);

  const retryAt = Date.parse(retryAfter);
  return Number.isNaN(retryAt) ? fallbackMs : Math.max(0, retryAt - Date.now());
}

function resolveApiBaseUrl(): string {
  const envValue = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (envValue) return envValue.replace(/\/+$/, '');

  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
      return 'http://localhost:4000/api';
    }

    if (process.env.NODE_ENV === 'production') {
      console.warn('[API] NEXT_PUBLIC_API_URL is not configured. Ensure the backend is reachable at the current origin or set NEXT_PUBLIC_API_URL for production.');
    }

    return `${window.location.origin}/api`;
  }

  return 'http://localhost:4000/api';
}

export function resolveMediaUrl(value?: string | null): string {
  if (!value) return '';
  const normalizeUploadPath = (path: string) => path.replace(/^\/api(?=\/uploads\/)/, '');

  if (/^(https?:|data:|blob:)/i.test(value)) {
    if (!/^https?:/i.test(value)) return value;
    try {
      const mediaUrl = new URL(value);
      mediaUrl.pathname = normalizeUploadPath(mediaUrl.pathname);
      return mediaUrl.toString();
    } catch {
      return value;
    }
  }

  const mediaPath = normalizeUploadPath(value);
  if (typeof window !== 'undefined' && mediaPath.startsWith('/uploads/')) {
    const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (configuredApiUrl) {
      try {
        const apiUrl = new URL(configuredApiUrl, window.location.origin);
        return `${apiUrl.origin}${mediaPath}`;
      } catch {
        return `${window.location.origin}${mediaPath}`;
      }
    }
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname === '0.0.0.0') {
      return `http://${window.location.hostname}:4000${mediaPath}`;
    }
    return `${window.location.origin}${mediaPath}`;
  }
  return mediaPath;
}

const API_BASE_URL = resolveApiBaseUrl();

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  rateLimited?: boolean;
  retryAfterMs?: number;
  statusCode?: number;
  networkError?: boolean;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
}

class ApiClient {
  private baseUrl: string;
  private refreshAuthFailure = false;
  private refreshInFlight: Promise<boolean> | null = null;

  // In-flight request deduplication map (keyed by method + endpoint + body)
  private inflight = new Map<string, Promise<ApiResponse<any>>>();
  // Client-side rate-limit cooldown: timestamp until which requests are suppressed
  private rateLimitUntil = 0;
  // How long to suppress requests after receiving a 429 (ms)
  private static readonly RATE_LIMIT_COOLDOWN_MS = 60000;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;

    if (process.env.NODE_ENV !== 'production') {
      console.info('[API] Resolved base URL:', this.baseUrl);
    }
  }

  private getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('accessToken') || localStorage.getItem('accessToken');
  }

  private shouldRememberSession(): boolean {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('rememberMe') !== 'false'
      && sessionStorage.getItem('rememberMe') !== 'false';
  }

  private setTokens(accessToken: string, refreshToken?: string, rememberMe = this.shouldRememberSession()): void {
    localStorage.removeItem('accessToken');
    sessionStorage.removeItem('accessToken');
    localStorage.removeItem('rememberMe');
    sessionStorage.removeItem('rememberMe');
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('accessToken', accessToken);
    storage.setItem('rememberMe', String(rememberMe));
    if (refreshToken) {
      // Keep compatibility with older backend responses, but do not persist the
      // refresh token in browser storage because it is now exposed as a secure,
      // httpOnly cookie by the backend.
      void refreshToken;
    }
  }

  clearTokens(): void {
    localStorage.removeItem('accessToken');
    sessionStorage.removeItem('accessToken');
    localStorage.removeItem('rememberMe');
    sessionStorage.removeItem('rememberMe');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    sessionStorage.removeItem('user');
    if (typeof document !== 'undefined') {
      document.cookie = 'refreshToken=; Max-Age=0; path=/; SameSite=Lax; Secure';
    }
  }

  private redirectToLoginForExpiredSession(): void {
    if (typeof window === 'undefined') return;
    this.clearTokens();
    if (window.location.pathname !== '/login') {
      window.location.replace('/login?reason=session-expired');
    }
  }

  private async refreshAfterUnauthorized(): Promise<boolean> {
    const refreshed = await this.refreshToken();
    if (!refreshed && this.refreshAuthFailure) {
      this.redirectToLoginForExpiredSession();
    }
    return refreshed;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const method = options.method || 'GET';
    if (
      method !== 'GET' &&
      method !== 'HEAD' &&
      typeof navigator !== 'undefined' &&
      !navigator.onLine
    ) {
      return {
        success: false,
        error: 'An internet connection is required for this action.',
      };
    }

    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // Client-side cooldown: if we recently received a 429, short-circuit
    // so we don't keep hammering the server and trigger the limiter again.
    const remainingCooldown = this.rateLimitUntil - Date.now();
    if (remainingCooldown > 0) {
      return {
        success: false,
        error: 'Too many requests, please try again later.',
        rateLimited: true,
        retryAfterMs: remainingCooldown,
      } as ApiResponse<T>;
    }

    const body = options.body ? String(options.body) : '';
    // Deduplicate identical concurrent requests so we never fire the same
    // GET/POST more than once at a time (keyed by method + endpoint + body).
    const cacheKey = `${method}:${endpoint}:${body}:${headers['Idempotency-Key'] || ''}`;
    if (options.signal) {
      return this.doFetch<T>(endpoint, options, headers, `${cacheKey}:abortable`);
    }
    if (this.inflight.has(cacheKey)) {
      return this.inflight.get(cacheKey) as Promise<ApiResponse<T>>;
    }

    const promise = this.doFetch<T>(endpoint, options, headers, cacheKey);
    this.inflight.set(cacheKey, promise);
    return promise;
  }

  private async doFetch<T>(
    endpoint: string,
    options: RequestInit,
    headers: Record<string, string>,
    cacheKey: string
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        credentials: 'include',
        headers,
      });
      reportNetworkStatus(true);

      // 429 — rate limited. Record a cooldown so the UI can show a message
      // and we suppress repeated identical calls for a short window.
      if (response.status === 429) {
        const retryInMs = retryAfterMs(response, ApiClient.RATE_LIMIT_COOLDOWN_MS);
        this.rateLimitUntil = Date.now() + retryInMs;
        let data: ApiResponse<T>;
        try {
          data = await response.json();
        } catch {
          data = {} as ApiResponse<T>;
        }
        return {
          ...data,
          success: false,
          rateLimited: true,
          retryAfterMs: retryInMs,
          statusCode: response.status,
          error: data.error || 'Too many requests, please try again later.',
        } as ApiResponse<T>;
      }

      let data: ApiResponse<T>;
      try {
        data = await response.json();
      } catch {
        data = { success: false, error: 'Unexpected server response' } as ApiResponse<T>;
      }

      if (response.status === 401 && ![
        '/auth/login',
        '/auth/register',
        '/auth/refresh',
      ].includes(endpoint)) {
        const requestToken = headers['Authorization']?.slice('Bearer '.length) ?? null;
        let currentToken = this.getToken();
        let shouldRetry = currentToken !== null && currentToken !== requestToken;

        if (!shouldRetry) {
          shouldRetry = await this.refreshAfterUnauthorized();
          currentToken = this.getToken();
        }

        if (shouldRetry && currentToken) {
          headers['Authorization'] = `Bearer ${currentToken}`;
          const retryResponse = await fetch(`${this.baseUrl}${endpoint}`, {
            ...options,
            credentials: 'include',
            headers,
          });
          reportNetworkStatus(true);
          let retryData: ApiResponse<T>;
          try {
            retryData = await retryResponse.json();
          } catch {
            retryData = { success: false, error: 'Unexpected server response' } as ApiResponse<T>;
          }
          return retryResponse.ok
            ? retryData
            : {
                ...retryData,
                success: false,
                statusCode: retryResponse.status,
                error: retryData.error || retryResponse.statusText || 'Request failed. Please try again.',
              };
        }
      }

      if (!response.ok) {
        return {
          ...data,
          success: false,
          statusCode: response.status,
          error: data.error || response.statusText || 'Request failed. Please try again.',
        } as ApiResponse<T>;
      }

      return data;
    } catch (error) {
      if (options.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) {
        return {
          success: false,
          error: 'Request cancelled.',
        } as ApiResponse<T>;
      }

      reportNetworkStatus(false);
      const message = error instanceof Error && error.name === 'TypeError'
        ? 'Unable to reach the server. Please check your connection and try again.'
        : 'Request failed. Please try again.';

      if (process.env.NODE_ENV !== 'production') {
        console.warn('[API] Request failed:', {
          endpoint,
          baseUrl: this.baseUrl,
          message,
          error,
        });
      }

      return {
        success: false,
        error: message,
        networkError: true,
      } as ApiResponse<T>;
    } finally {
      this.inflight.delete(cacheKey);
    }
  }

  async refreshToken(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;

    this.refreshAuthFailure = false;
    const refreshPromise = this.performTokenRefresh();
    this.refreshInFlight = refreshPromise;
    try {
      return await refreshPromise;
    } finally {
      if (this.refreshInFlight === refreshPromise) this.refreshInFlight = null;
    }
  }

  private async performTokenRefresh(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rememberMe: this.shouldRememberSession() }),
        credentials: 'include',
      });

      reportNetworkStatus(true);
      if (response.status === 401) {
        this.refreshAuthFailure = true;
        return false;
      }
      if (!response.ok) return false;
      const data = await response.json();
      if (data.success && data.data?.accessToken) {
        this.setTokens(data.data.accessToken, data.data.refreshToken);
        return true;
      }
      return false;
    } catch {
      reportNetworkStatus(false);
      return false;
    }
  }

  async login(
    identifier: string,
    password: string,
    rememberMe = true,
  ): Promise<ApiResponse<{ user: any; accessToken: string; refreshToken: string }>> {
  const response = await this.request<{ user: any; accessToken: string; refreshToken: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        password,
        rememberMe,
      }),
    }
  );

    if (response.success && response.data) {
      this.setTokens(response.data.accessToken, response.data.refreshToken, rememberMe);
      const storage = rememberMe ? localStorage : sessionStorage;
      localStorage.removeItem('user');
      sessionStorage.removeItem('user');
      storage.setItem('user', JSON.stringify(response.data.user));
    }

    return response;
  }

async register(data: {
    firstName: string;
    lastName: string;
    libraryId: string;
    email: string;
    password: string;
    department?: string;
    yearSection?: string;
    phone?: string;
  }): Promise<ApiResponse<any>> {
const response = await this.request<any>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    // Do NOT store tokens after registration. The user must log in
    // manually with their new credentials on the login page.
    return response;
  }

  async getPendingStudentRegistrations(): Promise<ApiResponse<any[]>> {
    return this.request<any[]>('/auth/pending-student-registrations');
  }

  async getMemberProfile(id: string): Promise<ApiResponse<any>> {
    return this.request<any>(`/auth/users/${encodeURIComponent(id)}/profile`);
  }

  async approveStudentRegistration(id: string): Promise<ApiResponse<any>> {
    return this.request<any>(`/auth/pending-student-registrations/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    });
  }

  async rejectStudentRegistration(id: string): Promise<ApiResponse<any>> {
    return this.request<any>(`/auth/pending-student-registrations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore errors
    }
    this.clearTokens();
  }

  async get<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, options);
  }

  async download(endpoint: string): Promise<Blob> {
    const fetchDownload = (token: string | null) => fetch(`${this.baseUrl}${endpoint}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    let requestToken = this.getToken();
    let response = await fetchDownload(requestToken);
    if (response.status === 401) {
      const currentToken = this.getToken();
      if (currentToken && currentToken !== requestToken) {
        requestToken = currentToken;
        response = await fetchDownload(requestToken);
      } else if (await this.refreshAfterUnauthorized()) {
        requestToken = this.getToken();
        response = await fetchDownload(requestToken);
      }
    }
    if (response.status === 401) {
      throw new Error(response.statusText || 'Request unauthorized. Please try again.');
    }
    if (!response.ok) {
      let message = response.statusText || 'Download failed';
      try {
        const data = await response.json();
        if (typeof data.error === 'string') message = data.error;
      } catch {
        // Keep the HTTP status message when the server does not return JSON.
      }
      throw new Error(message);
    }
    return response.blob();
  }

  // Multipart create (e-book file + optional cover image). Bypasses the
  // JSON request pipeline since FormData needs the browser to set its own
  // Content-Type header (with the multipart boundary) — setting it manually
  // breaks the upload.
  async uploadEBook(formData: FormData): Promise<ApiResponse<any>> {
    return this.uploadMultipart('/ebooks', formData);
  }

  async updateEBookWithFiles(
    id: string,
    fields: Record<string, string>,
    files: { ebookFile?: File; coverImage?: File }
  ): Promise<ApiResponse<any>> {
    const formData = new FormData();
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== '') formData.append(key, value);
    });
    if (files.ebookFile) formData.append('ebookFile', files.ebookFile);
    if (files.coverImage) formData.append('coverImage', files.coverImage);
    return this.uploadMultipart(`/ebooks/${encodeURIComponent(id)}`, formData, 'PUT');
  }

  async post<T>(endpoint: string, body?: unknown, headers?: Record<string, string>): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  }

async put<T>(endpoint: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  // Auth-specific endpoints
  async getMe(): Promise<ApiResponse<any>> {
    return this.get('/auth/me');
  }

  async getDepartments(): Promise<ApiResponse<Array<{ code: string; name: string }>>> {
    return this.get('/auth/departments');
  }

  async updateProfile(formData: FormData): Promise<ApiResponse<any>> {
    return this.uploadMultipart('/auth/me', formData, 'PUT');
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<ApiResponse<any>> {
    return this.put('/auth/change-password', { currentPassword, newPassword });
  }

  async updateNotificationPreferences(preferences: {
    notificationsEnabled?: boolean;
    systemNotificationsEnabled?: boolean;
  }): Promise<ApiResponse<any>> {
    return this.put('/auth/notification-preferences', preferences);
  }

  async forgotPassword(identifier: string): Promise<ApiResponse<any>> {
    return this.post('/auth/forgot-password', { identifier });
  }

  async resetPassword(token: string, newPassword: string): Promise<ApiResponse<any>> {
    return this.post('/auth/reset-password', { token, newPassword });
  }

  async verifyPasswordReset(identifier: string, code: string): Promise<ApiResponse<any>> {
    return this.post('/auth/verify-password-reset', { identifier, code });
  }

  // Books
  async getBooks(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/books${query}`);
  }

  async getBook(id: string): Promise<ApiResponse<any>> {
    return this.get(`/books/${id}`);
  }

  async getBookAddedBy(id: string): Promise<ApiResponse<{ addedByName: string | null }>> {
    return this.get(`/books/${encodeURIComponent(id)}/added-by`);
  }

  async getCurrentBorrowers(
    id: string,
    signal?: AbortSignal
  ): Promise<ApiResponse<CurrentBorrowersResponse>> {
    return this.get(`/books/${encodeURIComponent(id)}/current-borrowers`, {
      signal,
      cache: 'no-store',
    });
  }

  async getCurrentlyBorrowedBooks(
    params: Record<string, string>,
    signal?: AbortSignal
  ): Promise<ApiResponse<BorrowedBooksResponse>> {
    const query = new URLSearchParams(params).toString();
    return this.get(`/books/borrowed?${query}`, {
      signal,
      cache: 'no-store',
    });
  }

  async getArchive(): Promise<ApiResponse<{ books: any[]; ebooks: any[]; users: any[] }>> {
    return this.get('/archive');
  }

  async restoreArchiveItem(type: 'books' | 'ebooks' | 'users', id: string): Promise<ApiResponse<any>> {
    return this.patch(`/archive/${type}/${id}/restore`);
  }

  async permanentlyDeleteArchivedUser(id: string): Promise<ApiResponse<any>> {
    return this.delete(`/archive/users/${encodeURIComponent(id)}`);
  }

  async createBook(data: {
    isbn: string;
    accessionNo: string;
    title: string;
    author: string;
    publisher?: string;
    publishYear?: number;
    edition?: string;
    pages?: number;
    categoryId: string;
    mainCategory?: string;
    classificationNumber: string;
    description?: string;
    coverImage?: string;
    language?: string;
    shelf?: string;
    row?: string;
    copies?: number;
    availableCopies?: number;
  }): Promise<ApiResponse<any>> {
    return this.post('/books', data);
  }

  // Multipart create: same fields as createBook, but with an actual cover
  // image file instead of/alongside a coverImage URL. Uses the same
  // no-Content-Type-header pattern as uploadEBook.
  async createBookWithCoverFile(fields: Record<string, string>, coverFile: File): Promise<ApiResponse<any>> {
    const fd = new FormData();
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== '') fd.append(key, value);
    });
    fd.append('coverImage', coverFile);
    return this.uploadMultipart('/books', fd);
  }

  private async uploadMultipart(endpoint: string, formData: FormData, method = 'POST'): Promise<ApiResponse<any>> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, error: 'An internet connection is required for this action.' };
    }
    const remainingCooldown = this.rateLimitUntil - Date.now();
    if (remainingCooldown > 0) {
      return {
        success: false,
        error: 'Too many requests, please try again later.',
        rateLimited: true,
        retryAfterMs: remainingCooldown,
      };
    }

    let attemptToken: string | null = null;
    const attempt = async (): Promise<{ status: number; data: ApiResponse<any> }> => {
      const token = this.getToken();
      attemptToken = token;
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}${endpoint}`, {
          method,
          credentials: 'include',
          headers,
          body: formData,
        });
        reportNetworkStatus(true);
      } catch {
        reportNetworkStatus(false);
        return {
          status: 0,
          data: {
            success: false,
            error: 'Unable to reach the server. Please check your connection and try again.',
            networkError: true,
          },
        };
      }

      let data: ApiResponse<any>;
      try {
        data = await response.json();
      } catch {
        data = { success: false, error: 'Unexpected server response' };
      }
      return { status: response.status, data };
    };

    let { status, data } = await attempt();

    if (status === 429) {
      this.rateLimitUntil = Date.now() + ApiClient.RATE_LIMIT_COOLDOWN_MS;
      return {
        ...data,
        success: false,
        rateLimited: true,
        retryAfterMs: ApiClient.RATE_LIMIT_COOLDOWN_MS,
        error: data.error || 'Too many requests, please try again later.',
      };
    }

    if (status === 401) {
      const currentToken = this.getToken();
      const tokenWasUpdated = Boolean(currentToken && attemptToken !== currentToken);
      const refreshed = tokenWasUpdated
        || await this.refreshAfterUnauthorized();
      if (refreshed) {
        ({ status, data } = await attempt());
      }
    }

    return status >= 400
      ? {
          ...data,
          success: false,
          statusCode: status,
          error: data.error || 'Request failed. Please try again.',
        }
      : data;
  }

  async updateBook(id: string, data: Record<string, unknown>): Promise<ApiResponse<any>> {
    return this.put(`/books/${id}`, data);
  }

  async deleteBook(id: string): Promise<ApiResponse<any>> {
    return this.delete(`/books/${id}`);
  }

  // Transactions
  async getTransactions(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/transactions${query}`);
  }

async createBorrowRequest(data: {
    bookIds: string[];
    notes?: string;
  }, idempotencyKey?: string): Promise<ApiResponse<any>> {
    return this.post('/transactions/requests', { bookIds: data.bookIds, notes: data.notes }, idempotencyKey
      ? { 'Idempotency-Key': idempotencyKey }
      : undefined);
  }

  async getBorrowRequestBatch(transactionId: string): Promise<ApiResponse<any>> {
    return this.get(`/transactions/requests/transaction/${encodeURIComponent(transactionId)}`);
  }

  async approveBorrowRequestBatch(batchId: string): Promise<ApiResponse<any>> {
    return this.put(`/transactions/requests/transaction/${encodeURIComponent(batchId)}/approve`);
  }

  async verifyBorrowRequest(borrowId: string): Promise<ApiResponse<any>> {
    return this.post('/transactions/requests/verify', { borrowId });
  }

  async getBorrowRequests(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/transactions/requests${query}`);
  }

  async getBorrowRequest(id: string): Promise<ApiResponse<any>> {
    return this.get(`/transactions/requests/${id}`);
  }

  async cancelBorrowRequest(id: string): Promise<ApiResponse<{ cancelled: Array<{ id: string; title: string }> }>> {
    return this.put<{ cancelled: Array<{ id: string; title: string }> }>(`/transactions/requests/${encodeURIComponent(id)}/cancel`, { confirmed: true });
  }

  async cancelSelectedBorrowRequests(ids: string[]): Promise<ApiResponse<{ cancelled: Array<{ id: string; title: string }> }>> {
    return this.put('/transactions/requests/cancel-selected', { ids, confirmed: true });
  }

  async getReservations(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/reservations${query}`);
  }

  async reserveBook(bookId: string, idempotencyKey?: string): Promise<ApiResponse<any>> {
    return this.post('/reservations', { bookId }, idempotencyKey
      ? { 'Idempotency-Key': idempotencyKey }
      : undefined);
  }

  async cancelReservation(id: string): Promise<ApiResponse<any>> {
    return this.put(`/reservations/${encodeURIComponent(id)}/cancel`, { confirmed: true });
  }

  async cancelSelectedReservations(ids: string[]): Promise<ApiResponse<{ cancelled: Array<{ id: string; title: string }> }>> {
    return this.put('/reservations/cancel-selected', { ids, confirmed: true });
  }

  async approveReservation(id: string): Promise<ApiResponse<any>> {
    return this.put(`/reservations/${encodeURIComponent(id)}/approve`);
  }

  async rejectReservation(id: string, reason?: string): Promise<ApiResponse<any>> {
    return this.put(`/reservations/${encodeURIComponent(id)}/reject`, { reason: reason || 'No reason provided' });
  }

  async pickupReservation(id: string): Promise<ApiResponse<any>> {
    return this.put(`/reservations/${encodeURIComponent(id)}/pickup`);
  }

  async approveRequest(id: string): Promise<ApiResponse<any>> {
    return this.put(`/transactions/requests/${id}/approve`);
  }

  // Generate a unique QR code for a pending borrow request (librarian).
  async generateRequestQR(id: string): Promise<ApiResponse<any>> {
    return this.get(`/transactions/requests/${id}/qr`);
  }

  // Confirm approval after the borrower scans the QR on their phone or enters code manually.
  async approveByQRCode(requestId: string, token: string, approvalCode: string): Promise<ApiResponse<any>> {
    return this.post('/transactions/requests/approve-qr', { requestId, token, approvalCode });
  }

  async rejectRequest(id: string, reason: string): Promise<ApiResponse<any>> {
    return this.put(`/transactions/requests/${id}/reject`, { reason });
  }

async returnBook(id: string, qrCode?: string): Promise<ApiResponse<any>> {
    return this.put(`/transactions/${id}/return`, { qrCode });
  }

  async declareMissing(id: string, reason?: string): Promise<ApiResponse<any>> {
    return this.put(`/transactions/${id}/missing`, { reason });
  }

  async resolveMissing(id: string, outcome: "PAID" | "REPLACED"): Promise<ApiResponse<any>> {
    return this.post(`/transactions/${id}/resolve-missing`, { outcome });
  }

async payFine(id: string, amount: number): Promise<ApiResponse<any>> {
    return this.put(`/transactions/${id}/pay-fine`, { amount });
  }

  // Notifications
  async getNotifications(params?: Record<string, string>): Promise<ApiResponse<any>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/notifications${query}`, { cache: 'no-store' });
  }

  async getUnreadCount(): Promise<ApiResponse<{ unreadCount: number }>> {
    return this.get('/notifications/unread-count', { cache: 'no-store' });
  }

  async markNotificationRead(id: string): Promise<ApiResponse<any>> {
    return this.put(`/notifications/${id}/read`);
  }

  async markAllNotificationsRead(): Promise<ApiResponse<any>> {
    return this.put('/notifications/mark-all-read');
  }

  async getPushPublicKey(): Promise<ApiResponse<{ enabled: boolean; publicKey?: string }>> {
    return this.get('/notifications/push/public-key');
  }

  async subscribeToPush(subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }): Promise<ApiResponse<null>> {
    return this.post('/notifications/push/subscribe', subscription);
  }

  async unsubscribeFromPush(endpoint: string): Promise<ApiResponse<null>> {
    return this.request<null>('/notifications/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    });
  }

// Analytics
  async getDashboardStats(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/dashboard?range=${encodeURIComponent(range)}`);
  }

  async getMyDashboardStats(): Promise<ApiResponse<any>> {
    return this.get('/analytics/my-dashboard');
  }

  async getMonthlyTrends(months?: number, range = 'all'): Promise<ApiResponse<any>> {
    const query = new URLSearchParams();
    if (months) query.set('months', String(months));
    query.set('range', range);
    return this.get(`/analytics/monthly-trends?${query.toString()}`);
  }

  async getDepartmentDistribution(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/department-distribution?range=${encodeURIComponent(range)}`);
  }

  async getMostBorrowedCategories(range = 'all', limit = 10): Promise<ApiResponse<any>> {
    return this.get(`/analytics/most-borrowed-categories?range=${encodeURIComponent(range)}&limit=${limit}`);
  }

  async getOverdueFinesSummary(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/overdue-fines?range=${encodeURIComponent(range)}`);
  }

  async getTopBorrowedBooks(range = 'all', limit = 10): Promise<ApiResponse<any>> {
    return this.get(`/analytics/top-borrowed-books?range=${encodeURIComponent(range)}&limit=${limit}`);
  }

  async getTopViewedEBooks(range = 'all', department = '', limit = 10): Promise<ApiResponse<any>> {
    const query = new URLSearchParams({ range, limit: String(limit) });
    if (department) query.set('department', department);
    return this.get(`/analytics/top-viewed-ebooks?${query.toString()}`);
  }

  async getReturnPerformance(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/return-performance?range=${encodeURIComponent(range)}`);
  }

  async getRequestPipeline(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/request-pipeline?range=${encodeURIComponent(range)}`);
  }

  async getInventoryHealth(): Promise<ApiResponse<any>> {
    return this.get('/analytics/inventory-health');
  }

  async getMemberEngagement(range = 'all'): Promise<ApiResponse<any>> {
    return this.get(`/analytics/member-engagement?range=${encodeURIComponent(range)}`);
  }

  async getMostBorrowedByDepartment(range = 'all', department = '', limit = 10): Promise<ApiResponse<any>> {
    const query = new URLSearchParams({ range, limit: String(limit) });
    if (department) query.set('department', department);
    return this.get(`/analytics/most-borrowed-by-department?${query.toString()}`);
  }

  async getFaqs(): Promise<ApiResponse<any[]>> { return this.get('/faqs'); }
  async createFaq(data: Record<string, unknown>): Promise<ApiResponse<any>> { return this.post('/faqs', data); }
  async updateFaq(id: string, data: Record<string, unknown>): Promise<ApiResponse<any>> { return this.put(`/faqs/${id}`, data); }
  async deleteFaq(id: string): Promise<ApiResponse<any>> { return this.delete(`/faqs/${id}`); }

  async createSuggestion(data: { subject: string; message: string }): Promise<ApiResponse<any>> { return this.post('/suggestions', data); }
  async getMySuggestions(): Promise<ApiResponse<any[]>> { return this.get('/suggestions/mine'); }
  async getSuggestions(status = ''): Promise<ApiResponse<any[]>> { return this.get(`/suggestions${status ? `?status=${encodeURIComponent(status)}` : ''}`); }
  async updateSuggestion(id: string, data: Record<string, unknown>): Promise<ApiResponse<any>> { return this.patch(`/suggestions/${id}`, data); }
  async rateSuggestion(id: string, rating: number): Promise<ApiResponse<{ rating: number }>> { return this.post(`/suggestions/${id}/rating`, { rating }); }

  async createAcquisitionRequest(data: Record<string, unknown>): Promise<ApiResponse<any>> { return this.post('/acquisition-requests', data); }
  async getMyAcquisitionRequests(): Promise<ApiResponse<any[]>> { return this.get('/acquisition-requests/mine'); }
  async getAcquisitionRequests(status = ''): Promise<ApiResponse<any[]>> { return this.get(`/acquisition-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`); }
  async updateAcquisitionRequest(id: string, data: Record<string, unknown>): Promise<ApiResponse<any>> { return this.patch(`/acquisition-requests/${id}`, data); }

  // Policies
  async getPolicies<T = any>(): Promise<ApiResponse<T>> {
    return this.request<T>('/policies', { cache: 'no-store' });
  }

  async updatePolicy(
    key: string,
    value: string,
    expectedUpdatedAt: string | null,
    description?: string,
  ): Promise<ApiResponse<any>> {
    return this.put('/policies', { key, value, description, expectedUpdatedAt });
  }

  // Activity Logs
  async getActivities(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/activities${query}`);
  }

  // Categories
  async getCategories(): Promise<ApiResponse<any[]>> {
    return this.get('/categories');
  }

  // EBooks
  async getEBooks(params?: Record<string, string>): Promise<ApiResponse<any[]>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.get(`/ebooks${query}`);
  }

  async getEBook(id: string): Promise<ApiResponse<any>> {
    return this.get(`/ebooks/${id}`);
  }

  async recordEBookView(id: string): Promise<ApiResponse<any>> {
    return this.post(`/ebooks/${id}/views`, {});
  }

  async getEBookViewLogs(id: string): Promise<ApiResponse<any>> {
    return this.get(`/ebooks/${id}/view-logs`);
  }

  async createEBook(data: {
    isbn: string;
    title: string;
    author: string;
    publisher?: string;
    publishYear?: number;
    edition?: string;
    categoryId: string;
    mainCategory?: string;
    classificationNumber?: string;
    description?: string;
    coverImage?: string;
    language?: string;
    fileUrl: string;
    fileSize?: number;
    format?: 'PDF' | 'EPUB' | 'MOBI';
  }): Promise<ApiResponse<any>> {
    return this.post('/ebooks', data);
  }

  async updateEBook(id: string, data: Record<string, unknown>): Promise<ApiResponse<any>> {
    return this.put(`/ebooks/${id}`, data);
  }

  async deleteEBook(id: string): Promise<ApiResponse<any>> {
    return this.delete(`/ebooks/${id}`);
  }

  // Reports
  getReportUrl(type: string, format: 'pdf' | 'xlsx' = 'pdf', options?: { range?: string; department?: string }): string {
    const token = this.getToken();
    const query = new URLSearchParams({ format });
    if (options?.range) query.set('range', options.range);
    if (options?.department) query.set('department', options.department);
    query.set('token', token || '');
    return `${this.baseUrl}/reports/${encodeURIComponent(type)}?${query.toString()}`;
  }

  async downloadReport(type: string, format: 'pdf' | 'xlsx' = 'pdf', options?: { range?: string; department?: string }): Promise<void> {
    const query = new URLSearchParams({ format });
    if (options?.range) query.set('range', options.range);
    if (options?.department) query.set('department', options.department);
    const endpoint = `/reports/${encodeURIComponent(type)}?${query.toString()}`;
    const request = (token: string | null) => fetch(`${this.baseUrl}${endpoint}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    let requestToken = this.getToken();
    let response = await request(requestToken);

    if (response.status === 401) {
      const currentToken = this.getToken();
      if (currentToken && currentToken !== requestToken) {
        requestToken = currentToken;
        response = await request(requestToken);
      } else if (await this.refreshAfterUnauthorized()) {
        requestToken = this.getToken();
        response = await request(requestToken);
      }
    }

    if (response.status === 401) {
      throw new Error(response.statusText || 'Request unauthorized. Please try again.');
    }

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || response.statusText || 'Report download failed.');
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition');
    const filename = disposition?.match(/filename="?([^";]+)"?/i)?.[1] || `cpc-library-${type}.${format}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const api = new ApiClient(API_BASE_URL);

export default api;
