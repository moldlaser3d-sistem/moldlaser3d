import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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
import { FutureModulePage } from '@/shared/roadmap/FutureModulePage';
import { ToastProvider } from '@/shared/ui/Toast';

const PLANNED_MODULES = [...PLANNED_COMERCIAL, ...PLANNED_OPERACIONAL, ...PLANNED_FINANCEIRO, ...PLANNED_ESTRATEGICO];

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/comercial/simulador" replace />} />

            {/* Área Comercial */}
            <Route path="comercial/simulador" element={<SimuladorPage />} />
            <Route path="comercial/crm" element={<CrmPage />} />

            {/* Área Operacional */}
            <Route path="operacional/materiais" element={<MateriaisPage />} />
            <Route path="operacional/maquina" element={<MaquinaPage />} />

            {/* Área Financeira */}
            <Route path="financeiro/markup" element={<MarkupPage />} />

            {/* Módulos planejados (roadmap) */}
            {PLANNED_MODULES.map((module) => (
              <Route key={module.id} path={module.path.slice(1)} element={<FutureModulePage module={module} />} />
            ))}

            <Route path="*" element={<Navigate to="/comercial/simulador" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
