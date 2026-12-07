import { SocietyLayoutWrapper } from '@/components/layout/SocietyLayoutWrapper'
import { requireAuth } from '@/app/actions/auth-helpers'
import { createServerPgClient as createClient } from '@/lib/pg-db';

export default async function SocietyLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireAuth()
  const db = await createClient()

  let userName = 'Society'
  let collegeName = 'University'

  if (auth.societyId) {
    const { data: soc } = await db
      .from('opp_societies')
      .select('society_name, opp_colleges(name)')
      .eq('id', auth.societyId)
      .single()
      
    if (soc) {
      userName = soc.society_name
      collegeName = (Array.isArray(soc.opp_colleges) ? soc.opp_colleges[0]?.name : (soc.opp_colleges as any)?.name) || collegeName
    }
  }

  return (
    <SocietyLayoutWrapper userName={userName} collegeName={collegeName}>
      {children}
    </SocietyLayoutWrapper>
  )
}
