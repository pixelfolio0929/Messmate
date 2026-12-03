import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { toMonthKey } from '../lib/format'

function safeFileName(name = 'file') {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    )
  }
  return supabase
}

export const dataService = {
  // --------------------------------------------------------------------------
  // AUTH & PROFILE
  // --------------------------------------------------------------------------
  async hydrateSessionUser(authUser) {
    if (!authUser) return null
    const sb = requireSupabase()
    const fallbackProfile = {
      id: authUser.id,
      full_name:
        authUser.user_metadata?.full_name ||
        authUser.email?.split('@')[0] ||
        'Roommate',
      email: authUser.email,
      avatar_url: null,
    }
    try {
      const { data: profile, error: pErr } = await sb
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle()

      if (!pErr && profile) {
        return { user: authUser, profile }
      }
      if (!pErr && !profile) {
        const { data: inserted } = await sb
          .from('profiles')
          .upsert(fallbackProfile, { onConflict: 'id' })
          .select()
          .maybeSingle()
        return { user: authUser, profile: inserted || fallbackProfile }
      }
      console.warn('Profile lookup fallback:', pErr.message)
      return { user: authUser, profile: fallbackProfile }
    } catch (err) {
      console.warn('Profile hydration error:', err)
      return { user: authUser, profile: fallbackProfile }
    }
  },

  async getSession() {
    if (!isSupabaseConfigured || !supabase) return null
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!data.session?.user) return null
    return this.hydrateSessionUser(data.session.user)
  },

  async signIn({ email, password }) {
    const sb = requireSupabase()
    const { data, error } = await sb.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async signUp({ fullName, email, password }) {
    const sb = requireSupabase()
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim() },
      },
    })
    if (error) throw error
    return data
  },

  async signOut() {
    if (!isSupabaseConfigured || !supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async resetPassword(email) {
    const sb = requireSupabase()
    const redirectTo = `${window.location.origin}/auth?mode=reset`
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo })
    if (error) throw error
  },

  async updatePassword(newPassword) {
    const sb = requireSupabase()
    const { error } = await sb.auth.updateUser({ password: newPassword })
    if (error) throw error
    return true
  },

  async updateProfile({ userId, email, fullName, avatarFile }) {
    const sb = requireSupabase()
    let avatarUrl
    if (avatarFile) {
      const path = `${userId}/${Date.now()}-${safeFileName(avatarFile.name)}`
      const { error: upErr } = await sb.storage
        .from('avatars')
        .upload(path, avatarFile, { upsert: true })
      if (upErr) throw upErr
      const { data: pub } = sb.storage.from('avatars').getPublicUrl(path)
      avatarUrl = pub.publicUrl
    }
    const updates = {
      id: userId,
      full_name: fullName.trim(),
      updated_at: new Date().toISOString(),
    }
    if (email) updates.email = email
    if (avatarUrl) updates.avatar_url = avatarUrl

    const { data, error } = await sb
      .from('profiles')
      .upsert(updates, { onConflict: 'id' })
      .select()
      .single()
    if (error) throw error
    return data
  },

  // --------------------------------------------------------------------------
  // HOUSEHOLDS & MEMBERS
  // --------------------------------------------------------------------------
  async getUserHouseholds(userId) {
    const sb = requireSupabase()
    const { data, error } = await sb
      .from('household_members')
      .select('role, is_active, household:households(*)')
      .eq('user_id', userId)
      .eq('is_active', true)
    if (error) throw error
    return (data || [])
      .filter((row) => row.household)
      .map((row) => ({ ...row.household, myRole: row.role }))
  },

  async getHouseholdDetails(householdId) {
    const sb = requireSupabase()
    const [hhRes, memRes, invRes] = await Promise.all([
      sb.from('households').select('*').eq('id', householdId).single(),
      sb
        .from('household_members')
        .select('id, household_id, user_id, role, is_active, joined_at, profile:profiles(*)')
        .eq('household_id', householdId)
        .eq('is_active', true)
        .order('joined_at', { ascending: true }),
      sb
        .from('household_invitations')
        .select('*')
        .eq('household_id', householdId)
        .eq('revoked', false)
        .order('created_at', { ascending: false }),
    ])
    if (hhRes.error) throw hhRes.error
    if (memRes.error) throw memRes.error
    if (invRes.error) throw invRes.error
    return {
      household: hhRes.data,
      members: memRes.data || [],
      invitations: invRes.data || [],
    }
  },

  async createHousehold({ name, currency = 'SAR' }) {
    const sb = requireSupabase()
    const { data, error } = await sb.rpc('create_household', {
      p_name: name,
      p_currency: currency,
    })
    if (error) throw error
    return data
  },

  async getInvitePreview(tokenOrCode) {
    const sb = requireSupabase()
    const { data, error } = await sb.rpc('get_invite_preview', {
      p_token_or_code: tokenOrCode,
    })
    if (error) throw error
    return data
  },

  async joinHouseholdByInvite(tokenOrCode) {
    const sb = requireSupabase()
    const { data, error } = await sb.rpc('join_household_by_invite', {
      p_token_or_code: tokenOrCode,
    })
    if (error) throw error
    return data
  },

  async createInviteLink(householdId, userId) {
    const sb = requireSupabase()
    const { data, error } = await sb
      .from('household_invitations')
      .insert({ household_id: householdId, created_by: userId })
      .select()
      .single()
    if (error) throw error
    return data
  },

  async revokeInviteLink(invitationId) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('household_invitations')
      .update({ revoked: true })
      .eq('id', invitationId)
    if (error) throw error
    return true
  },

  async updateMemberRole(householdId, userId, role) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('household_members')
      .update({ role })
      .eq('household_id', householdId)
      .eq('user_id', userId)
    if (error) throw error
  },

  async removeMember(householdId, userId) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('household_members')
      .update({ is_active: false })
      .eq('household_id', householdId)
      .eq('user_id', userId)
    if (error) throw error
  },

  // --------------------------------------------------------------------------
  // PURCHASES & IMAGES
  // --------------------------------------------------------------------------
  async getPurchasesByMonth(householdId, monthKey) {
    const sb = requireSupabase()
    const { data, error } = await sb
      .from('purchases')
      .select(
        `
        *,
        payer:profiles!purchases_paid_by_fkey(id, full_name, avatar_url, email),
        attachments:purchase_images(*)
      `,
      )
      .eq('household_id', householdId)
      .eq('month_key', monthKey)
      .order('purchase_date', { ascending: false })

    if (error) throw error
    const rows = data || []

    const allPaths = rows.flatMap((r) => (r.attachments || []).map((a) => a.file_path))
    if (allPaths.length === 0) return rows

    const { data: signed, error: signErr } = await sb.storage
      .from('purchase-media')
      .createSignedUrls(allPaths, 3600)

    const urlMap = new Map()
    if (!signErr && signed) {
      signed.forEach((s) => {
        if (s.path && s.signedUrl) urlMap.set(s.path, s.signedUrl)
      })
    }

    return rows.map((row) => ({
      ...row,
      attachments: (row.attachments || []).map((att) => ({
        ...att,
        url: urlMap.get(att.file_path) || '',
      })),
    }))
  },

  async createPurchase({
    householdId,
    userId,
    amount,
    description,
    purchaseDate,
    groceryFiles,
    receiptFiles,
    clientRequestId,
  }) {
    const sb = requireSupabase()
    const monthKey = toMonthKey(purchaseDate)
    const { data: purchase, error: insertErr } = await sb
      .from('purchases')
      .insert({
        household_id: householdId,
        paid_by: userId,
        amount: Number(Number(amount).toFixed(2)),
        description: description?.trim() || null,
        purchase_date: new Date(purchaseDate).toISOString(),
        month_key: monthKey,
        client_request_id: clientRequestId,
      })
      .select()
      .single()

    if (insertErr) throw insertErr

    const uploadQueue = [
      ...groceryFiles.map((file) => ({ file, type: 'grocery_photo' })),
      ...receiptFiles.map((file) => ({ file, type: 'receipt' })),
    ]

    const uploadedPaths = []
    const attachmentRows = []

    try {
      for (let i = 0; i < uploadQueue.length; i++) {
        const { file, type } = uploadQueue[i]
        const filePath = `${householdId}/${purchase.id}/${Date.now()}-${i}-${safeFileName(file.name)}`
        const { error: uploadErr } = await sb.storage
          .from('purchase-media')
          .upload(filePath, file)
        if (uploadErr) throw uploadErr

        uploadedPaths.push(filePath)
        attachmentRows.push({
          purchase_id: purchase.id,
          household_id: householdId,
          attachment_type: type,
          file_path: filePath,
          file_name: file.name,
          mime_type: file.type,
          file_size: file.size,
        })
      }

      if (attachmentRows.length > 0) {
        const { error: attErr } = await sb
          .from('purchase_images')
          .insert(attachmentRows)
        if (attErr) throw attErr
      }
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await sb.storage.from('purchase-media').remove(uploadedPaths)
      }
      await sb.from('purchases').delete().eq('id', purchase.id)
      throw err
    }

    return purchase
  },

  async deletePurchase(householdId, purchaseId) {
    const sb = requireSupabase()
    const { data: atts } = await sb
      .from('purchase_images')
      .select('file_path')
      .eq('purchase_id', purchaseId)

    const { error } = await sb
      .from('purchases')
      .delete()
      .eq('id', purchaseId)
      .eq('household_id', householdId)
    if (error) throw error

    if (atts?.length) {
      await sb.storage
        .from('purchase-media')
        .remove(atts.map((a) => a.file_path))
    }
  },

  // --------------------------------------------------------------------------
  // NOTIFICATIONS
  // --------------------------------------------------------------------------
  async getNotifications(householdId, userId) {
    const sb = requireSupabase()
    const { data, error } = await sb
      .from('notifications')
      .select('*')
      .eq('household_id', householdId)
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) throw error
    return data || []
  },

  async markNotificationRead(notificationId) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
    if (error) throw error
  },

  async markAllNotificationsRead(householdId, userId) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('notifications')
      .update({ is_read: true })
      .eq('household_id', householdId)
      .eq('recipient_id', userId)
      .eq('is_read', false)
    if (error) throw error
  },

  // --------------------------------------------------------------------------
  // MONTH-END SETTLEMENT
  // --------------------------------------------------------------------------
  async getMonthSettlementState(householdId, monthKey) {
    const sb = requireSupabase()
    const [periodRes, membersRes, eligibleRes, transfersRes] = await Promise.all([
      sb
        .from('monthly_closings')
        .select('*')
        .eq('household_id', householdId)
        .eq('month_key', monthKey)
        .maybeSingle(),
      sb
        .from('household_members')
        .select('user_id, role, profile:profiles(id, full_name, avatar_url)')
        .eq('household_id', householdId)
        .eq('is_active', true),
      sb
        .from('monthly_closing_members')
        .select('*')
        .eq('household_id', householdId)
        .eq('month_key', monthKey),
      sb
        .from('settlements')
        .select('*')
        .eq('household_id', householdId)
        .eq('month_key', monthKey),
    ])

    if (periodRes.error) throw periodRes.error
    if (membersRes.error) throw membersRes.error
    if (eligibleRes.error) throw eligibleRes.error
    if (transfersRes.error) throw transfersRes.error

    const explicitEligible = eligibleRes.data || []
    const eligibleMap = new Map(explicitEligible.map((e) => [e.user_id, e.is_eligible]))

    const membersWithEligibility = (membersRes.data || []).map((m) => ({
      user_id: m.user_id,
      full_name: m.profile?.full_name || 'Roommate',
      avatar_url: m.profile?.avatar_url || null,
      role: m.role,
      is_eligible: explicitEligible.length > 0 ? Boolean(eligibleMap.get(m.user_id)) : true,
    }))

    return {
      period: periodRes.data || {
        household_id: householdId,
        month_key: monthKey,
        status: 'open',
        members_confirmed: false,
      },
      membersWithEligibility,
      savedTransfers: transfersRes.data || [],
    }
  },

  async confirmMonthlyMembers(householdId, monthKey, eligibleUserIds) {
    const sb = requireSupabase()
    const { error } = await sb.rpc('confirm_monthly_members', {
      p_household_id: householdId,
      p_month_key: monthKey,
      p_eligible_user_ids: eligibleUserIds,
    })
    if (error) throw error
  },

  async finalizeMonth(householdId, monthKey) {
    const sb = requireSupabase()
    const { data, error } = await sb.rpc('finalize_month', {
      p_household_id: householdId,
      p_month_key: monthKey,
    })
    if (error) throw error
    return data
  },

  async reopenMonth(householdId, monthKey) {
    const sb = requireSupabase()
    const { error } = await sb.rpc('reopen_month', {
      p_household_id: householdId,
      p_month_key: monthKey,
    })
    if (error) throw error
  },

  async toggleTransferSettled(transferId, userId, isSettled) {
    const sb = requireSupabase()
    const { error } = await sb
      .from('settlements')
      .update({
        is_settled: isSettled,
        settled_at: isSettled ? new Date().toISOString() : null,
        settled_by: isSettled ? userId : null,
      })
      .eq('id', transferId)
    if (error) throw error
  },

  // --------------------------------------------------------------------------
  // REALTIME SUBSCRIPTIONS
  // --------------------------------------------------------------------------
  subscribeHouseholdRealtime({ householdId, userId, onPurchasesChange, onNotificationsChange, onSettlementChange }) {
    if (!isSupabaseConfigured || !supabase) return () => {}

    const channel = supabase
      .channel(`messmate-household-${householdId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'purchases', filter: `household_id=eq.${householdId}` },
        () => onPurchasesChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'purchase_images', filter: `household_id=eq.${householdId}` },
        () => onPurchasesChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
        (payload) => onNotificationsChange?.(payload),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'monthly_closings', filter: `household_id=eq.${householdId}` },
        () => onSettlementChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'monthly_closing_members', filter: `household_id=eq.${householdId}` },
        () => onSettlementChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'settlements', filter: `household_id=eq.${householdId}` },
        () => onSettlementChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'household_members', filter: `household_id=eq.${householdId}` },
        () => {
          onPurchasesChange?.()
          onSettlementChange?.()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  },
}
