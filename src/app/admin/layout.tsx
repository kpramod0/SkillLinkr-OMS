import { AdminLayoutWrapper } from '@/components/layout/AdminLayoutWrapper'
import { createServerPgClient as createClient } from '@/lib/pg-db';
import { requireAuth } from '@/app/actions/auth-helpers'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireAuth()
  const db = await createClient()

  const { data: user } = await db.from('opp_users').select('name').eq('id', auth.userId).single()
  const userName = user?.name || 'Admin User'
  
  // Format role for display
  const roleDisplay = auth.role === 'super_admin' ? 'Super Admin' : 'Admin'

  return (
    <AdminLayoutWrapper userName={userName} role={roleDisplay}>
      {children}
    </AdminLayoutWrapper>
  )
}
