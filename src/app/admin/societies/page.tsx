import { requireAuth } from '@/app/actions/auth-helpers'
import { createServerPgClient as createClient } from '@/lib/pg-db';
import { redirect } from 'next/navigation'
import { SocietiesClient } from './SocietiesClient'

export default async function SocietiesPage() {
  const auth = await requireAuth()
  if (auth.role !== 'admin' && auth.role !== 'super_admin') {
    redirect('/')
  }

  const db = await createClient()
  
  const { data: societies, error } = await db
    .from('opp_users')
    .select(`
      *,
      opp_societies(
        *,
        opp_colleges(name)
      )
    `)
    .eq('role', 'society')
    .order('created_at', { ascending: false })

  const { data: colleges } = await db
    .from('opp_colleges')
    .select('*')
    .order('name')

  return <SocietiesClient societies={societies || []} colleges={colleges || []} />
}
