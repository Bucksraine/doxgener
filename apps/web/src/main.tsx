import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth';
import './index.css';
import { Layout } from './Layout';
import { ClientFormPage } from './pages/clients/ClientFormPage';
import { ClientsPage } from './pages/clients/ClientsPage';
import { GuidePage } from './pages/templates/GuidePage';
import { TemplatePage } from './pages/templates/TemplatePage';
import { TemplatesPage } from './pages/templates/TemplatesPage';
import { TemplateUploadPage } from './pages/templates/TemplateUploadPage';
import { RegistryPage } from './pages/documents/RegistryPage';
import { NewDocumentPage } from './pages/new-document/NewDocumentPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { LoginPage } from './pages/LoginPage';
import { SetPasswordPage } from './pages/SetPasswordPage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return null;
  return me ? children : <Navigate to="/login" replace />;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return null;
  return me ? <Navigate to="/" replace /> : children;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="/invite/:token" element={<SetPasswordPage kind="invite" />} />
          <Route path="/reset/:token" element={<SetPasswordPage kind="password_reset" />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route index element={<NewDocumentPage />} />
            <Route path="documents" element={<RegistryPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="clients/new" element={<ClientFormPage />} />
            <Route path="clients/:id" element={<ClientFormPage />} />
            <Route path="templates" element={<TemplatesPage />} />
            <Route path="templates/new" element={<TemplateUploadPage />} />
            <Route path="templates/guide" element={<GuidePage />} />
            <Route path="templates/:id" element={<TemplatePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
