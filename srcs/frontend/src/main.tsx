import './zod-config'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import router from './router'
import './index.css'
import { AuthProvider } from '@/features/auth/context/AuthContext';
import { SocketProvider } from '@/features/realtime/context/SocketContext'
import { NotificationsProvider } from '@/features/notifications/context/NotificationsContext'


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <SocketProvider>
        <NotificationsProvider>
          <RouterProvider router={router} />
        </NotificationsProvider>
      </SocketProvider>
    </AuthProvider>
  </StrictMode>,
)