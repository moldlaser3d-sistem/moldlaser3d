/** Tipos de usuários, sessão e auditoria compartilhados entre servidor e telas. */

export type UserRole = 'admin' | 'padrao';
export type RecoveryChannel = 'email' | 'whatsapp';

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Administrador',
  padrao: 'Usuário padrão',
};

export interface PublicUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  /** Só dígitos, com DDD (ex.: 82993415158). */
  phone: string | null;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  at: string;
  userId: string | null;
  username: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  success: boolean;
  details: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
}

/** Usuário: letras minúsculas/números, separados por ponto, hífen ou sublinhado (ex.: claudio.sousa). */
export const USERNAME_PATTERN = /^[a-z0-9]+([._-][a-z0-9]+)*$/;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Celular brasileiro com DDD: 11 dígitos começando com 9 após o DDD. */
export function normalizePhone(value: string): string {
  return value.replace(/\D/g, '').replace(/^55(?=\d{11}$)/, '');
}
export const isValidMobile = (digits: string) => /^[1-9]{2}9\d{8}$/.test(digits);

/** 82993415158 → (82) 9 9341-5158 */
export function formatPhone(digits: string | null | undefined): string {
  if (!digits) return '';
  const d = digits.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

/** Descrição em português de cada ação registrada na auditoria. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'auth.login': 'Entrou no sistema',
  'auth.login_falhou': 'Tentativa de login falhou',
  'auth.logout': 'Saiu do sistema',
  'auth.sessao_expirada': 'Sessão expirada',
  'auth.senha_alterada': 'Alterou a própria senha',
  'auth.contatos_alterados': 'Alterou contatos de recuperação',
  'auth.recuperacao_solicitada': 'Pediu código de recuperação',
  'auth.recuperacao_concluida': 'Redefiniu a senha por código',
  'auth.recuperacao_falhou': 'Código de recuperação inválido',
  'usuario.criado': 'Criou usuário',
  'usuario.alterado': 'Alterou usuário',
  'usuario.senha_redefinida': 'Redefiniu senha de usuário',
  'usuario.desbloqueado': 'Desbloqueou usuário',
  'usuario.sessoes_encerradas': 'Encerrou sessões de usuário',
  'material.criado': 'Cadastrou material',
  'material.alterado': 'Alterou material',
  'material.removido': 'Removeu material',
  'config.maquina_alterada': 'Alterou parâmetros da máquina',
  'config.financeiro_alterado': 'Alterou regras financeiras',
  'orcamento.criado': 'Criou orçamento',
  'orcamento.alterado': 'Alterou orçamento',
  'orcamento.status_alterado': 'Mudou status de orçamento',
  'orcamento.removido': 'Removeu orçamento',
  'sistema.reset': 'Restaurou dados de exemplo',
  'acesso.negado': 'Acesso negado',
};
