import { Sidebar } from "@/components/layout/Sidebar"
import { TopHeader } from "@/components/layout/TopHeader"
import { AuthGuard } from "@/components/layout/AuthGuard"
import { Toaster } from "sonner"

export default function AdminLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <AuthGuard>
            <div className="flex h-screen overflow-hidden bg-[var(--color-background)]">
                <Sidebar />
                <div className="flex flex-col flex-1 overflow-hidden">
                    <TopHeader />
                    <main className="flex-1 overflow-y-auto p-8 relative">
                        {children}
                    </main>
                </div>
                <Toaster position="top-right" theme="dark" richColors />
            </div>
        </AuthGuard>
    )
}
