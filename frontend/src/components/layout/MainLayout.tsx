import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { Environment } from '@/types';

export const MainLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedEnv, setSelectedEnv] = useState<Environment>('Production (US-East)');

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
