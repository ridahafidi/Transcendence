import { createBrowserRouter, Navigate } from 'react-router';
import { AdminPage, AnalyticsPage, Dashboard, DesignSystemPage,DeveloperPage, ErrorPage, FeaturesPage, FriendsPage, LandingPage, MainContent, MessagesPage, PrivacyPolicy, ProfilePage, SettingsPage, TermsOfService, WorkspacesPage,} from '@/pages';
import { AuthPage, FortyTwoCallbackPage, GuestOnlyRoute, ProtectedRoute, SignInPage, SignUpPage,} from '@/features';
import FilesPage from '@/pages/FilesPage';

const router = createBrowserRouter([
    {
        element: <LandingPage />,
        children: [
            { path: '/', element: <MainContent /> },
            { path: '/features', element: <FeaturesPage /> },
        ],
    },
    { path: '/design', element: <DesignSystemPage /> },
    { path: '/privacy', element: <PrivacyPolicy /> },
    { path: '/terms', element: <TermsOfService /> },
    { path: '/auth/42/callback', element: <FortyTwoCallbackPage /> },
    { path: '/403', element: <ErrorPage code={403} /> },
    {
        element: <GuestOnlyRoute />,
        children: [
            {
                element: <AuthPage />,
                children: [
                    { path: '/login', element: <SignInPage /> },
                    { path: '/register', element: <SignUpPage /> },
                    { path: '/signup', element: <Navigate to="/register" replace /> },
                    { path: '/signin', element: <Navigate to="/login" replace /> },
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
            { path: '/files', element: <FilesPage /> },
            { path: '/analytics', element: <AnalyticsPage /> },
            { path: '/developer', element: <DeveloperPage /> },
            { path: '/admin', element: <Navigate to="/admin/users" replace /> },
            { path: '/admin/users', element: <AdminPage /> },

        ],
    },
    { path: '*', element: <ErrorPage code={404} /> },
]);
export default router;
