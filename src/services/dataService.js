import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { demoStore } from '../lib/demoStore'
import { toMonthKey } from '../lib/format'

const DEMO_MODE_KEY = 'messmate_use_demo_mode'

export function isDemoModeActive() {
  if (isSupabaseConfigured) {
    // Live Supabase is configured — never allow stale demo mode to split data
    localStorage.removeItem(DEMO_MODE_KEY)
    sessionStorage.removeItem(DEMO_MODE_KEY)
    return false
  }
  return localStorage.getItem(DEMO_MODE_KEY) !== 'false'
}

export function setDemoMode(enabled) {
  if (isSupabaseConfigured) {
    localStorage.removeItem(DEMO_MODE_KEY)
    sessionStorage.removeItem(DEMO_MODE_KEY)
    return
  }
  localStorage.setItem(DEMO_MODE_KEY, enabled ? 'true' : 'false')
}

function safeFileName(name = 'file') {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

export const dataService = {
  // --------------------------------------------------------------------------
  // AUTH & PROFILE
  // --------------------------------------------------------------------------
  async hydrateSessionUser(authUser) {
    if (!authUser) return null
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
      const { data: profile, error: pErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle()

      if (!pErr && profile) {
        return { user: authUser, profile }
      }
      if (!pErr && !profile) {
        const { data: inserted } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.getSession()
    }
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!data.session?.user) return null
    return this.hydrateSessionUser(data.session.user)
  },

  async signIn({ email, password }) {
    if (isDemoModeActive()) {
      return demoStore.signIn({ email })
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async signUp({ fullName, email, password }) {
    if (isDemoModeActive()) {
      return demoStore.signUp({ fullName, email })
    }
    const { data, error } = await supabase.auth.signUp({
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
    if (isDemoModeActive()) {
      return demoStore.signOut()
    }
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async resetPassword(email) {
    if (isDemoModeActive()) {
      return demoStore.resetPassword(email)
    }
    const redirectTo = `${window.location.origin}/auth?mode=reset`
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    if (error) throw error
  },

  async updatePassword(newPassword) {
    if (isDemoModeActive()) {
      return true
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
    return true
  },

  async updateProfile({ userId, email, fullName, avatarFile }) {
    if (isDemoModeActive()) {
      return demoStore.updateProfile({ fullName, avatarFile })
    }
    let avatarUrl
    if (avatarFile) {
      const path = `${userId}/${Date.now()}-${safeFileName(avatarFile.name)}`
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, avatarFile, { upsert: true })
      if (upErr) throw upErr
      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path)
      avatarUrl = pub.publicUrl
    }
    const updates = {
      id: userId,
      full_name: fullName.trim(),
      updated_at: new Date().toISOString(),
    }
    if (email) updates.email = email
    if (avatarUrl) updates.avatar_url = avatarUrl

    const { data, error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.getUserHouseholds(userId)
    }
    const { data, error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.getHouseholdDetails(householdId)
    }
    const [hhRes, memRes, invRes] = await Promise.all([
      supabase.from('households').select('*').eq('id', householdId).single(),
      supabase
        .from('household_members')
        .select('id, household_id, user_id, role, is_active, joined_at, profile:profiles(*)')
        .eq('household_id', householdId)
        .eq('is_active', true)
        .order('joined_at', { ascending: true }),
      supabase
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
    if (isDemoModeActive()) {
      return demoStore.createHousehold({ name, currency })
    }
    const { data, error } = await supabase.rpc('create_household', {
      p_name: name,
      p_currency: currency,
    })
    if (error) throw error
    return data
  },

  async getInvitePreview(tokenOrCode) {
    if (isDemoModeActive()) {
      return demoStore.getInvitePreview(tokenOrCode)
    }
    const { data, error } = await supabase.rpc('get_invite_preview', {
      p_token_or_code: tokenOrCode,
    })
    if (error) throw error
    return data
  },

  async joinHouseholdByInvite(tokenOrCode) {
    if (isDemoModeActive()) {
      return demoStore.joinHouseholdByInvite(tokenOrCode)
    }
    const { data, error } = await supabase.rpc('join_household_by_invite', {
      p_token_or_code: tokenOrCode,
    })
    if (error) throw error
    return data
  },

  async createInviteLink(householdId, userId) {
    if (isDemoModeActive()) {
      return demoStore.createInviteLink(householdId)
    }
    const { data, error } = await supabase
      .from('household_invitations')
      .insert({ household_id: householdId, created_by: userId })
      .select()
      .single()
    if (error) throw error
    return data
  },

  async revokeInviteLink(invitationId) {
    if (isDemoModeActive()) {
      return demoStore.revokeInviteLink(invitationId)
    }
    const { error } = await supabase
      .from('household_invitations')
      .update({ revoked: true })
      .eq('id', invitationId)
    if (error) throw error
    return true
  },

  async updateMemberRole(householdId, userId, role) {
    if (isDemoModeActive()) {
      return demoStore.updateMemberRole(householdId, userId, role)
    }
    const { error } = await supabase
      .from('household_members')
      .update({ role })
      .eq('household_id', householdId)
      .eq('user_id', userId)
    if (error) throw error
  },

  async removeMember(householdId, userId) {
    if (isDemoModeActive()) {
      return demoStore.removeMember(householdId, userId)
    }
    const { error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.getPurchasesByMonth(householdId, monthKey)
    }
    const { data, error } = await supabase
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

    // Resolve signed URLs for all purchase images in one batch
    const allPaths = rows.flatMap((r) => (r.attachments || []).map((a) => a.file_path))
    if (allPaths.length === 0) return rows

    const { data: signed, error: signErr } = await supabase.storage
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
    if (isDemoModeActive()) {
      return demoStore.createPurchase({
        householdId,
        amount,
        description,
        purchaseDate,
        groceryFiles,
        receiptFiles,
        clientRequestId,
      })
    }

    const monthKey = toMonthKey(purchaseDate)
    const { data: purchase, error: insertErr } = await supabase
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
        const { error: uploadErr } = await supabase.storage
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
        const { error: attErr } = await supabase
          .from('purchase_images')
          .insert(attachmentRows)
        if (attErr) throw attErr
      }
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('purchase-media').remove(uploadedPaths)
      }
      await supabase.from('purchases').delete().eq('id', purchase.id)
      throw err
    }

    return purchase
  },

  async deletePurchase(householdId, purchaseId) {
    if (isDemoModeActive()) {
      return demoStore.deletePurchase(householdId, purchaseId)
    }
    const { data: atts } = await supabase
      .from('purchase_images')
      .select('file_path')
      .eq('purchase_id', purchaseId)

    const { error } = await supabase
      .from('purchases')
      .delete()
      .eq('id', purchaseId)
      .eq('household_id', householdId)
    if (error) throw error

    if (atts?.length) {
      await supabase.storage
        .from('purchase-media')
        .remove(atts.map((a) => a.file_path))
    }
  },

  // --------------------------------------------------------------------------
  // NOTIFICATIONS
  // --------------------------------------------------------------------------
  async getNotifications(householdId, userId) {
    if (isDemoModeActive()) {
      return demoStore.getNotifications(householdId, userId)
    }
    const { data, error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.markNotificationRead(notificationId)
    }
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
    if (error) throw error
  },

  async markAllNotificationsRead(householdId, userId) {
    if (isDemoModeActive()) {
      return demoStore.markAllNotificationsRead(householdId, userId)
    }
    const { error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.getMonthSettlementState(householdId, monthKey)
    }
    const [periodRes, membersRes, eligibleRes, transfersRes] = await Promise.all([
      supabase
        .from('monthly_closings')
        .select('*')
        .eq('household_id', householdId)
        .eq('month_key', monthKey)
        .maybeSingle(),
      supabase
        .from('household_members')
        .select('user_id, role, profile:profiles(id, full_name, avatar_url)')
        .eq('household_id', householdId)
        .eq('is_active', true),
      supabase
        .from('monthly_closing_members')
        .select('*')
        .eq('household_id', householdId)
        .eq('month_key', monthKey),
      supabase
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
    if (isDemoModeActive()) {
      return demoStore.confirmMonthlyMembers(householdId, monthKey, eligibleUserIds)
    }
    const { error } = await supabase.rpc('confirm_monthly_members', {
      p_household_id: householdId,
      p_month_key: monthKey,
      p_eligible_user_ids: eligibleUserIds,
    })
    if (error) throw error
  },

  async finalizeMonth(householdId, monthKey) {
    if (isDemoModeActive()) {
      return demoStore.finalizeMonth(householdId, monthKey)
    }
    const { data, error } = await supabase.rpc('finalize_month', {
      p_household_id: householdId,
      p_month_key: monthKey,
    })
    if (error) throw error
    return data
  },

  async reopenMonth(householdId, monthKey) {
    if (isDemoModeActive()) {
      return demoStore.reopenMonth(householdId, monthKey)
    }
    const { error } = await supabase.rpc('reopen_month', {
      p_household_id: householdId,
      p_month_key: monthKey,
    })
    if (error) throw error
  },

  async toggleTransferSettled(transferId, userId, isSettled) {
    if (isDemoModeActive()) {
      return demoStore.toggleTransferSettled(transferId, isSettled)
    }
    const { error } = await supabase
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
    if (isDemoModeActive()) {
      return demoStore.subscribe(() => {
        onPurchasesChange?.()
        onNotificationsChange?.()
        onSettlementChange?.()
      })
    }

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
