import React, { useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { Environment } from '@/types';
import { useAuth } from '@/context/AuthContext';

export const MainLayout: React.FC = () => {
  const { isAuthenticated, isInitializing } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedEnv, setSelectedEnv] = useState<Environment>('Production (US-East)');

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-theme-secondary">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Verifying your session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-surface">
      {/* Sidebar */}
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Top Header */}
      <AppHeader
        collapsed={collapsed}
        onOpenMobile={() => setMobileOpen(true)}
        selectedEnv={selectedEnv}
        onSelectEnv={setSelectedEnv}
      />

      {/* Main Content Area */}
      <main
        className={`pt-16 min-h-screen transition-all duration-300 ${
          collapsed ? 'pl-0 lg:pl-[72px]' : 'pl-0 lg:pl-[260px]'
        }`}
      >
        <div className="p-4 sm:p-6 lg:p-8 max-w-[1680px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
