import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PublicUser } from '@/domain/auth';
import { authApi } from '@/services/auth/authApi';
import { closeEventStream, onUnauthorized } from '@/services/database/http/apiClient';

type Status = 'carregando' | 'anonimo' | 'logado';

interface AuthContextValue {
  status: Status;
  user: PublicUser | null;
  /** Mensagem exibida na tela de login (ex.: sessão expirada). */
  notice: string | null;
  setUser: (user: PublicUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('carregando');
  const [user, setUserState] = useState<PublicUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const toAnonymous = useCallback((message: string | null) => {
    closeEventStream();
    setUserState(null);
    setStatus('anonimo');
    setNotice(message);
  }, []);

  useEffect(() => {
    authApi.me().then(
      (u) => {
        setUserState(u);
        setStatus('logado');
      },
      () => toAnonymous(null),
    );
  }, [toAnonymous]);

  // Sessão expirou (ou foi encerrada pelo administrador) enquanto a tela estava aberta.
  useEffect(
    () =>
      onUnauthorized(() => {
        if (statusRef.current === 'logado') toAnonymous('Sua sessão expirou. Entre novamente para continuar.');
      }),
    [toAnonymous],
  );

  const setUser = useCallback((u: PublicUser) => {
    setUserState(u);
    setStatus('logado');
    setNotice(null);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    try {
      window.localStorage.removeItem('sigmol:simulator-draft');
    } catch {
      /* ignora */
    }
    toAnonymous(null);
  }, [toAnonymous]);

  const value = useMemo(() => ({ status, user, notice, setUser, logout }), [status, user, notice, setUser, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return ctx;
}

/** Usuário logado (só use em telas que ficam atrás do login). */
export function useCurrentUser(): PublicUser {
  const { user } = useAuth();
  if (!user) throw new Error('Nenhum usuário logado.');
  return user;
}
