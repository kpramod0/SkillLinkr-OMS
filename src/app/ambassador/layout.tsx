import { AmbassadorLayoutWrapper } from '@/components/layout/AmbassadorLayoutWrapper'
import { createServerPgClient as createClient } from '@/lib/pg-db';
import { requireAuth } from '@/app/actions/auth-helpers'

export default async function AmbassadorLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireAuth()
  const db = await createClient()

  const { data: amb } = await db.from('opp_ambassadors').select('full_name, is_society_member, opp_colleges(name)').eq('user_id', auth.userId).single()
  const isSocietyMember = amb?.is_society_member || false
  
  const userName = amb?.full_name || 'Ambassador'
  const collegeName = (Array.isArray(amb?.opp_colleges) ? amb?.opp_colleges[0]?.name : (amb?.opp_colleges as any)?.name) || 'University'

  // Fetch count of pending reviews for the ambassador's college
  let pendingReviewsCount = 0
  if (auth.collegeId) {
    const { count } = await db
      .from('opp_opportunities')
      .select('*', { count: 'exact', head: true })
      .eq('college_id', auth.collegeId)
      .in('status', ['submitted', 'correction_submitted', 'under_review'])
    
    pendingReviewsCount = count || 0
  }

  return (
    <AmbassadorLayoutWrapper 
      isSocietyMember={isSocietyMember} 
      userName={userName} 
      collegeName={collegeName} 
      pendingReviewsCount={pendingReviewsCount}
    >
      {children}
    </AmbassadorLayoutWrapper>
  )
}
