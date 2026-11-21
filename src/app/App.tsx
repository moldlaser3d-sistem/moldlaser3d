import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/app/auth/AuthProvider';
import { FirstAccessPage } from '@/app/auth/FirstAccessPage';
import { LoginPage } from '@/app/auth/LoginPage';
import { MinhaContaPage } from '@/app/conta/MinhaContaPage';
import { HomePage } from '@/app/HomePage';
import { AuditoriaPage } from '@/modules/admin/auditoria/AuditoriaPage';
import { UsuariosPage } from '@/modules/admin/usuarios/UsuariosPage';
import { CrmPage } from '@/modules/comercial/crm/CrmPage';
import { PLANNED_COMERCIAL } from '@/modules/comercial/planned';
import { SimuladorPage } from '@/modules/comercial/simulador/SimuladorPage';
import { PLANNED_ESTRATEGICO } from '@/modules/estrategico/planned';
import { MarkupPage } from '@/modules/financeiro/markup/MarkupPage';
import { PLANNED_FINANCEIRO } from '@/modules/financeiro/planned';
import { MaquinaPage } from '@/modules/operacional/maquina/MaquinaPage';
import { MateriaisPage } from '@/modules/operacional/materiais/MateriaisPage';
import { PLANNED_OPERACIONAL } from '@/modules/operacional/planned';
import { AppLayout } from '@/shared/layout/AppLayout';
import { MoldlaserSymbol } from '@/shared/layout/MoldlaserSymbol';
import { FutureModulePage } from '@/shared/roadmap/FutureModulePage';
import { ToastProvider } from '@/shared/ui/Toast';

const PLANNED_MODULES = [...PLANNED_COMERCIAL, ...PLANNED_OPERACIONAL, ...PLANNED_FINANCEIRO, ...PLANNED_ESTRATEGICO];

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AccessGate />
      </AuthProvider>
    </ToastProvider>
  );
}

/** Ninguém vê o sistema sem login; quem está com a senha provisória precisa trocá-la antes. */
function AccessGate() {
  const { status, user } = useAuth();
  if (status === 'carregando') {
    return (
      <div className="auth-bg flex min-h-screen items-center justify-center">
        <span className="h-14 w-14 animate-pulse">
          <MoldlaserSymbol />
        </span>
      </div>
    );
  }
  if (status === 'anonimo' || !user) return <LoginPage />;
  if (user.mustChangePassword) return <FirstAccessPage />;
  return <AppRoutes />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user?.role === 'admin' ? children : <Navigate to="/" replace />;
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />

          {/* Área Comercial */}
          <Route path="comercial/simulador" element={<SimuladorPage />} />
          <Route path="comercial/crm" element={<CrmPage />} />

          {/* Área Operacional */}
          <Route path="operacional/materiais" element={<MateriaisPage />} />
          <Route path="operacional/maquina" element={<MaquinaPage />} />

          {/* Área Financeira */}
          <Route path="financeiro/markup" element={<MarkupPage />} />

          {/* Conta e administração */}
          <Route path="conta" element={<MinhaContaPage />} />
          <Route path="admin/usuarios" element={<AdminOnly><UsuariosPage /></AdminOnly>} />
          <Route path="admin/auditoria" element={<AdminOnly><AuditoriaPage /></AdminOnly>} />

          {/* Módulos planejados (roadmap) */}
          {PLANNED_MODULES.map((module) => (
            <Route key={module.id} path={module.path.slice(1)} element={<FutureModulePage module={module} />} />
          ))}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
