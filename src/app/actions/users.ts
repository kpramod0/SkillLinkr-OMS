'use server'

import { createServerPgClient as createClient, createServerPgClient as createAdminClient } from '@/lib/pg-db'
import { requireAuth } from './auth-helpers'
import { revalidatePath } from 'next/cache'

export async function registerAmbassador(data: {
  email: string,
  college_id: string,
  full_name: string,
  mobile_number?: string,
}) {
  const auth = await requireAuth()
  if (auth.role !== 'admin' && auth.role !== 'super_admin') {
    throw new Error('Only admins can register ambassadors')
  }

  const pgAdmin = await createAdminClient()

  // Verify email doesn't already exist in opp_users
  const { data: existingUser } = await pgAdmin
    .from('opp_users')
    .select('id')
    .eq('email', data.email.toLowerCase().trim())
    .maybeSingle()

  if (existingUser) {
    throw new Error('User already exists in the system')
  }

  // Insert into opp_ambassador_invitations
  const { error: invError } = await pgAdmin
    .from('opp_ambassador_invitations')
    .insert({
      email: data.email.toLowerCase().trim(),
      full_name: data.full_name,
      college_id: data.college_id,
      mobile_number: data.mobile_number,
      invited_by: auth.userId
    })

  if (invError) {
    if (invError.code === '23505') { // unique violation
      throw new Error('An invitation for this email already exists')
    }
    throw new Error(`Failed to create invitation: ${invError.message}`)
  }

  // Audit log
  await pgAdmin.from('opp_audit_logs').insert({
    action: 'AMBASSADOR_INVITED',
    entity_type: 'invitation',
    entity_id: data.email, // using email as id for audit purposes since we don't have the uuid returning easily without .select()
    actor_id: auth.userId,
    actor_role: 'admin',
    details: { college_id: data.college_id }
  })

  revalidatePath('/admin/ambassadors')
  return { success: true }
}

export async function registerSociety(data: {
  email: string,
  password: string,
  college_id: string,
  society_name: string,
  representative_name: string,
  contact_number?: string,
  position?: string
}) {
  const auth = await requireAuth()
  if (auth.role !== 'admin' && auth.role !== 'super_admin' && auth.role !== 'ambassador') {
      throw new Error('Only admins and ambassadors can register societies')
    }
  
    if (auth.role === 'ambassador') {
      if (!auth.collegeId) {
        throw new Error('Ambassador college assignment not found. Please complete onboarding first.')
      }
      if (data.college_id !== auth.collegeId) {
        throw new Error('Ambassadors can only register societies for their own college')
      }
    }

  const pgAdmin = await createAdminClient()

  // 1. Create user in PostgreSQL
  const crypto = await import('crypto')
  const userId = crypto.randomUUID()
  const { error: authError } = await pgAdmin
    .from('users')
    .insert({ id: userId, email: data.email.toLowerCase().trim(), full_name: data.society_name })

  if (authError) {
    throw new Error(`Failed to create user: ${authError.message}`)
  }

  // 2. Insert into opp_users
  const { error: oppUserError } = await pgAdmin
    .from('opp_users')
    .insert({
      id: userId,
      email: data.email,
      role: 'society',
      status: 'active'
    })

  if (oppUserError) {
    await pgAdmin.from('users').delete().eq('id', userId)
    throw new Error(`Failed to create profile: ${oppUserError.message}`)
  }

  // 3. Insert into opp_societies
  const { error: socError } = await pgAdmin
    .from('opp_societies')
    .insert({
      user_id: userId,
      college_id: data.college_id,
      society_name: data.society_name,
      representative_name: data.representative_name,
      contact_number: data.contact_number,
      position: data.position
    })

  if (socError) {
    await pgAdmin.from('opp_users').delete().eq('id', userId)
    await pgAdmin.auth.admin.deleteUser(userId)
    throw new Error(`Failed to link society profile: ${socError.message}`)
  }

  revalidatePath('/admin/societies')
  revalidatePath('/ambassador/societies')
  return { success: true }
}
