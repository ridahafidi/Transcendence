import { AuthBrandPanel } from '@/features/auth/components/AuthBrandPanel'
import { ResponsiveContent } from '@/components/ResponsiveContent'
import { Outlet, NavLink } from 'react-router'


export function AuthPage() {
    return (
        <div className="flex min-h-dvh flex-col">
            <ResponsiveContent>
                <div className="flex flex-1 items-center">
                    <div className="mx-[15%] flex-1 rounded-2xl bg-surface px-5 py-8">
                        <nav className="flex bg-foreground/5 rounded-xl p-0.5">
                            <NavLink className="flex-1 rounded-xl py-2 text-center aria-[current=page]:bg-primary aria-[current=page]:text-background" to="/login">Sign in</NavLink>
                            <NavLink className="flex-1 rounded-xl py-2 text-center aria-[current=page]:bg-primary aria-[current=page]:text-background" to="/register">Sign up</NavLink>
                        </nav>
                        <Outlet />
                    </div>

                    <AuthBrandPanel className="relative hidden flex-1 flex-col justify-center self-stretch px-12 text-foreground lg:flex" />
                </div>
            </ResponsiveContent>
        </div>
    )
}
