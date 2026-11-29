import { createBrowserRouter, Navigate } from 'react-router'
import * from '@/pages'
import * from '@/features';

const router = createBrowserRouter([
    {
        element: <LandingPage />,
        children: [
            { path: '/', element: <MainContent /> },
            { path: '/features', element: <FeaturesPage /> },
        ],
    },
    {
        element: <GuestOnlyRoute />,
        children: [
            {
                element: <AuthPage />,
                children: [
                    { path: '/design', element: <DesignSystemPage /> },
                    { path: '/login', element: <AuthPage /> },
                    { path: '/register', element: <AuthPage isRegister /> },
                    { path: '/signin', element: <Navigate to="/login" replace /> },
                    { path: '/signup', element: <Navigate to="/register" replace /> },
                    { path: '/auth/42/callback', element: <FortyTwoCallbackPage /> },
                    { path: '/privacy', element: <PrivacyPolicy /> },
                    { path: '/terms', element: <TermsOfService /> },
                    { path: '/403', element: <ErrorPage code={403} /> },
                    { path: '*', element: <ErrorPage code={404} /> },

                ],
            },
        ],
    },
    {
        element: <ProtectedRoute />,
        children: [
            { path: '/friends', element: <FriendsPage /> },
            { path: '/messages', element: <MessagesPage /> },
            { path: '/profile', element: <ProfilePage /> },
            { path: '/users/:username', element: <ProfilePage /> },
            { path: '/settings', element: <SettingsPage /> },
            { path: '/workspaces', element: <WorkspacesPage /> },
            { path: '/workspaces/:workspaceId', element: <WorkspacesPage /> },
            { path: '/dashboard', element: <Dashboard /> },
            { path: '/analytics', element: <AnalyticsPage /> },
            { path: '/developer', element: <DeveloperPage /> },
            { path: '/admin', element: <Navigate to="/admin/users" replace /> },
            { path: '/admin/users', element: <AdminPage /> },

        ],
    },
]);
export default router;
