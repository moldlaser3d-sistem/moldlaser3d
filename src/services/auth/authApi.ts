/** Chamadas da API de acesso: login, conta, recuperação, usuários e auditoria. */
import type { AuditEntry, PublicUser, RecoveryChannel, UserRole } from '@/domain/auth';
import { api } from '@/services/database/http/apiClient';

export const authApi = {
  me: () => api<{ user: PublicUser }>('/auth/me').then((r) => r.user),
  login: (username: string, password: string) =>
    api<{ user: PublicUser }>('/auth/login', { method: 'POST', body: { username, password } }).then((r) => r.user),
  logout: () => api<void>('/auth/logout', { method: 'POST' }),
  changePassword: (body: { currentPassword: string; newPassword: string; email?: string; phone?: string }) =>
    api<{ user: PublicUser }>('/auth/change-password', { method: 'POST', body }).then((r) => r.user),
  updateContacts: (body: { currentPassword: string; email: string; phone: string }) =>
    api<{ user: PublicUser }>('/auth/me/contacts', { method: 'PUT', body }).then((r) => r.user),

  recoveryChannels: () => api<{ channels: RecoveryChannel[] }>('/auth/recovery/channels').then((r) => r.channels),
  requestRecovery: (username: string, channel: RecoveryChannel) =>
    api<{ message: string }>('/auth/recovery/request', { method: 'POST', body: { username, channel } }),
  confirmRecovery: (username: string, code: string, newPassword: string) =>
    api<{ ok: true }>('/auth/recovery/confirm', { method: 'POST', body: { username, code, newPassword } }),
};

export interface NewUserInput {
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  temporaryPassword: string;
}

const enc = encodeURIComponent;

export const adminApi = {
  listUsers: () => api<PublicUser[]>('/admin/users'),
  createUser: (body: NewUserInput) => api<PublicUser>('/admin/users', { method: 'POST', body }),
  updateUser: (id: string, body: Partial<Pick<PublicUser, 'fullName' | 'email' | 'phone' | 'role' | 'active'>>) =>
    api<PublicUser>(`/admin/users/${enc(id)}`, { method: 'PATCH', body }),
  resetPassword: (id: string, temporaryPassword: string) =>
    api<PublicUser>(`/admin/users/${enc(id)}/reset-password`, { method: 'POST', body: { temporaryPassword } }),
  unlock: (id: string) => api<PublicUser>(`/admin/users/${enc(id)}/unlock`, { method: 'POST' }),
  revokeSessions: (id: string) =>
    api<{ revoked: number }>(`/admin/users/${enc(id)}/revoke-sessions`, { method: 'POST' }),
  audit: (filter: { userId?: string; action?: string; from?: string; to?: string; beforeId?: number; limit?: number }) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value !== undefined && value !== '') params.set(key, String(value));
    return api<AuditEntry[]>(`/admin/audit?${params}`);
  },
};

/** Regras de senha mostradas na tela (as mesmas que o servidor aplica). */
export function passwordChecks(password: string, username: string) {
  const lower = password.toLowerCase();
  const parts = username.toLowerCase().split(/[._-]/).filter((p) => p.length >= 4);
  return [
    { label: 'Pelo menos 8 caracteres', ok: password.length >= 8 },
    { label: 'Letras e números', ok: /[A-Za-zÀ-ÿ]/.test(password) && /\d/.test(password) },
    {
      label: 'Sem o seu nome de usuário',
      ok: password.length > 0 && !lower.includes(username.toLowerCase()) && !parts.some((p) => lower.includes(p)),
    },
    { label: 'Diferente da senha inicial', ok: password.length > 0 && password !== '12345678' },
  ];
}
