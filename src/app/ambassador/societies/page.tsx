import { requireAuth } from '@/app/actions/auth-helpers'
import { createServerPgClient as createClient } from '@/lib/pg-db';
import { redirect } from 'next/navigation'
import { SocietiesClient } from './SocietiesClient'

export default async function SocietiesPage() {
  const auth = await requireAuth()
  if (auth.role !== 'ambassador') {
    redirect('/')
  }

  const db = await createClient()
  
  const { data: societies, error } = await db
    .from('opp_users')
    .select(`
      *,
      opp_societies!inner(
        *,
        opp_colleges(name)
      )
    `)
    .eq('role', 'society')
    .eq('opp_societies.college_id', auth.collegeId)
    .order('created_at', { ascending: false })

  const { data: colleges } = await db
    .from('opp_colleges')
    .select('*')
    .eq('id', auth.collegeId)

  return <SocietiesClient societies={societies || []} colleges={colleges || []} />
}