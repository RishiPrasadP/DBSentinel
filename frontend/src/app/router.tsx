import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';

// Pages
import { LoginPage } from '@/pages/auth/LoginPage';
import { SignUpPage } from '@/pages/auth/SignUpPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { LiveMonitoringPage } from '@/pages/monitoring/LiveMonitoringPage';
import { AlertsPage } from '@/pages/alerts/AlertsPage';
import { ServersPage } from '@/pages/infrastructure/ServersPage';
import { DatabasesPage } from '@/pages/infrastructure/DatabasesPage';
import { DatabaseDetailsPage } from '@/pages/infrastructure/DatabaseDetailsPage';
import { DatabaseExplorerPage } from '@/pages/infrastructure/DatabaseExplorerPage';
import { AgentsPage } from '@/pages/infrastructure/AgentsPage';
import { DatabaseUsersPage } from '@/pages/database-management/DatabaseUsersPage';
import { RolesPermissionsPage } from '@/pages/database-management/RolesPermissionsPage';
import { SchemaChangesPage } from '@/pages/database-management/SchemaChangesPage';
import { SecurityCenterPage } from '@/pages/security/SecurityCenterPage';
import { ActivityLogsPage } from '@/pages/security/ActivityLogsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { PlatformUsersPage } from '@/pages/system/PlatformUsersPage';
import { NotificationsPage } from '@/pages/system/NotificationsPage';
import { SettingsPage } from '@/pages/system/SettingsPage';
import { ProfilePage } from '@/pages/system/ProfilePage';

export const router = createBrowserRouter([
  // Public Authentication & Onboarding Routes
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/signup',
    element: <SignUpPage />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },
  {
    path: '/verify-email',
    element: <VerifyEmailPage />,
  },
  // Protected Console Routes
  {
    path: '/',
    element: <MainLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="/dashboard" replace />,
      },
      {
        path: 'dashboard',
        element: <DashboardPage />,
      },
      {
        path: 'live-monitoring',
        element: <LiveMonitoringPage />,
      },
      {
        path: 'alerts-center',
        element: <AlertsPage />,
      },
      {
        path: 'servers',
        element: <ServersPage />,
      },
      {
        path: 'databases',
        element: <DatabasesPage />,
      },
      {
        path: 'databases/:id',
        element: <DatabaseDetailsPage />,
      },
      {
        path: 'explorer',
        element: <DatabaseExplorerPage />,
      },
      {
        path: 'explorer/:connectionId',
        element: <DatabaseExplorerPage />,
      },
      {
        path: 'monitoring-agents',
        element: <AgentsPage />,
      },
      {
        path: 'database-users',
        element: <DatabaseUsersPage />,
      },
      {
        path: 'roles-permissions',
        element: <RolesPermissionsPage />,
      },
      {
        path: 'schema-changes',
        element: <SchemaChangesPage />,
      },
      {
        path: 'security-center',
        element: <SecurityCenterPage />,
      },
      {
        path: 'activity-logs',
        element: <ActivityLogsPage />,
      },
      {
        path: 'reports',
        element: <ReportsPage />,
      },
      {
        path: 'platform-users',
        element: <PlatformUsersPage />,
      },
      {
        path: 'notifications',
        element: <NotificationsPage />,
      },
      {
        path: 'settings',
        element: <SettingsPage />,
      },
      {
        path: 'my-profile',
        element: <ProfilePage />,
      },
      {
        path: '*',
        element: <Navigate to="/dashboard" replace />,
      },
    ],
  },
]);
