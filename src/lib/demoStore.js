import { calculateMonthlySettlement } from './settlement.js'
import { getCurrentMonthKey, toMonthKey } from './format.js'

const STORAGE_KEY = 'messmate_demo_state_v1'
const CHANNEL_NAME = 'messmate_demo_realtime'

function genId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const listeners = new Set()
const broadcast = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null

if (broadcast) {
  broadcast.onmessage = () => {
    listeners.forEach((cb) => cb())
  }
}

function emitChange() {
  listeners.forEach((cb) => cb())
  if (broadcast) {
    broadcast.postMessage({ ts: Date.now() })
  }
}

function svgDataUrl(title, subtitle, bg = '#ECFDF5', accent = '#16A34A') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="420" viewBox="0 0 600 420">
    <rect width="600" height="420" fill="${bg}"/>
    <rect x="24" y="24" width="552" height="372" rx="20" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <circle cx="300" cy="165" r="46" fill="${bg}"/>
    <path d="M282 165l12 12 24-26" stroke="${accent}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="300" y="252" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="700" fill="#111827">${title}</text>
    <text x="300" y="286" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" fill="#64748B">${subtitle}</text>
  </svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function receiptSvgDataUrl(store, dateLabel, items, total) {
  const rows = items
    .map(
      (item, idx) =>
        `<text x="64" y="${175 + idx * 32}" font-family="monospace" font-size="15" fill="#1E293B">${item.name}</text>
         <text x="376" y="${175 + idx * 32}" text-anchor="end" font-family="monospace" font-size="15" fill="#1E293B">${item.price}</text>`,
    )
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="520" viewBox="0 0 440 520">
    <rect width="440" height="520" fill="#F8FAFC"/>
    <rect x="36" y="24" width="368" height="472" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
    <text x="220" y="72" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#111827">${store}</text>
    <text x="220" y="98" text-anchor="middle" font-family="monospace" font-size="13" fill="#64748B">${dateLabel}</text>
    <line x1="64" y1="125" x2="376" y2="125" stroke="#E2E8F0" stroke-dasharray="6 4" stroke-width="2"/>
    ${rows}
    <line x1="64" y1="385" x2="376" y2="385" stroke="#CBD5E1" stroke-dasharray="6 4" stroke-width="2"/>
    <text x="64" y="425" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="700" fill="#111827">TOTAL PAID</text>
    <text x="376" y="425" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="800" fill="#16A34A">${total} SAR</text>
    <text x="220" y="466" text-anchor="middle" font-family="monospace" font-size="12" fill="#94A3B8">THANK YOU FOR SHOPPING</text>
  </svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function createSeedState() {
  const monthKey = getCurrentMonthKey()
  const [yr, mo] = monthKey.split('-').map(Number)
  const makeDate = (day, hour, min) => new Date(yr, mo - 1, day, hour, min).toISOString()

  const sinanId = 'demo-user-sinan'
  const u2Id = 'demo-user-tariq'
  const u3Id = 'demo-user-omar'
  const u4Id = 'demo-user-khalid'
  const householdId = 'demo-household-1'

  const profiles = {
    [sinanId]: {
      id: sinanId,
      full_name: 'Sinan',
      email: 'sinan@messmate.app',
      avatar_url: null,
    },
    [u2Id]: {
      id: u2Id,
      full_name: 'Tariq',
      email: 'tariq@messmate.app',
      avatar_url: null,
    },
    [u3Id]: {
      id: u3Id,
      full_name: 'Omar',
      email: 'omar@messmate.app',
      avatar_url: null,
    },
    [u4Id]: {
      id: u4Id,
      full_name: 'Khalid',
      email: 'khalid@messmate.app',
      avatar_url: null,
    },
  }

  const households = [
    {
      id: householdId,
      name: 'Villa 14 Kitchen',
      currency: 'SAR',
      invite_code: 'VILLA14K',
      created_by: sinanId,
      created_at: makeDate(1, 9, 0),
    },
  ]

  const householdMembers = [
    { id: 'hm-1', household_id: householdId, user_id: sinanId, role: 'admin', is_active: true, joined_at: makeDate(1, 9, 0) },
    { id: 'hm-2', household_id: householdId, user_id: u2Id, role: 'member', is_active: true, joined_at: makeDate(1, 9, 5) },
    { id: 'hm-3', household_id: householdId, user_id: u3Id, role: 'member', is_active: true, joined_at: makeDate(1, 9, 10) },
    { id: 'hm-4', household_id: householdId, user_id: u4Id, role: 'member', is_active: true, joined_at: makeDate(1, 9, 15) },
  ]

  const invitations = [
    {
      id: 'inv-1',
      household_id: householdId,
      token: 'villa14-invite-token',
      created_by: sinanId,
      expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      revoked: false,
      created_at: makeDate(1, 9, 20),
    },
  ]

  const purchases = [
    {
      id: 'pur-1',
      household_id: householdId,
      paid_by: sinanId,
      amount: 520,
      description: 'Weekly staples: Basmati rice, chicken, cooking oil, eggs & milk',
      purchase_date: makeDate(1, 18, 30),
      month_key: monthKey,
      created_at: makeDate(1, 18, 32),
      attachments: [
        {
          id: 'att-1',
          purchase_id: 'pur-1',
          attachment_type: 'grocery_photo',
          file_name: 'groceries-bag-1.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Fresh Produce & Dairy', 'Milk, eggs, yogurt & vegetables'),
        },
        {
          id: 'att-2',
          purchase_id: 'pur-1',
          attachment_type: 'grocery_photo',
          file_name: 'groceries-bag-2.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Pantry & Poultry', 'Basmati rice 10kg, chicken & olive oil'),
        },
        {
          id: 'att-3',
          purchase_id: 'pur-1',
          attachment_type: 'receipt',
          file_name: 'tamimi-bill.svg',
          mime_type: 'image/svg+xml',
          url: receiptSvgDataUrl(
            'TAMIMI MARKETS',
            `${monthKey}-01 18:28`,
            [
              { name: 'Basmati Rice 10kg', price: '118.00' },
              { name: 'Fresh Chicken Pack x4', price: '164.00' },
              { name: 'Olive Oil + Cooking Oil', price: '112.00' },
              { name: 'Eggs, Milk & Vegetables', price: '126.00' },
            ],
            '520.00',
          ),
        },
      ],
    },
    {
      id: 'pur-2',
      household_id: householdId,
      paid_by: u2Id,
      amount: 200,
      description: 'Bread, cheese, tea, coffee & bottled water cases',
      purchase_date: makeDate(2, 16, 15),
      month_key: monthKey,
      created_at: makeDate(2, 16, 18),
      attachments: [
        {
          id: 'att-4',
          purchase_id: 'pur-2',
          attachment_type: 'grocery_photo',
          file_name: 'breakfast-supplies.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Breakfast & Drinks', 'Tea, Arabic coffee, bread & water cases'),
        },
        {
          id: 'att-5',
          purchase_id: 'pur-2',
          attachment_type: 'receipt',
          file_name: 'panda-receipt.svg',
          mime_type: 'image/svg+xml',
          url: receiptSvgDataUrl(
            'HYPER PANDA',
            `${monthKey}-02 16:12`,
            [
              { name: 'Water Cases x6', price: '72.00' },
              { name: 'Arabic Coffee + Tea', price: '68.00' },
              { name: 'Bakery & Cheese', price: '60.00' },
            ],
            '200.00',
          ),
        },
      ],
    },
    {
      id: 'pur-3',
      household_id: householdId,
      paid_by: u3Id,
      amount: 250,
      description: 'Fresh vegetables, tomatoes, onions, spices & dish soap',
      purchase_date: makeDate(2, 20, 45),
      month_key: monthKey,
      created_at: makeDate(2, 20, 48),
      attachments: [
        {
          id: 'att-6',
          purchase_id: 'pur-3',
          attachment_type: 'grocery_photo',
          file_name: 'veggies-spices.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Produce & Spices', 'Onions, tomatoes, spices & kitchen supplies'),
        },
        {
          id: 'att-7',
          purchase_id: 'pur-3',
          attachment_type: 'receipt',
          file_name: 'lulu-receipt.svg',
          mime_type: 'image/svg+xml',
          url: receiptSvgDataUrl(
            'LULU HYPERMARKET',
            `${monthKey}-02 20:41`,
            [
              { name: 'Fresh Vegetable Basket', price: '115.00' },
              { name: 'Whole Spices & Herbs', price: '75.00' },
              { name: 'Dish Soap & Foil', price: '60.00' },
            ],
            '250.00',
          ),
        },
      ],
    },
    {
      id: 'pur-4',
      household_id: householdId,
      paid_by: u4Id,
      amount: 150,
      description: 'Fruits, dates, juice & snacks for the kitchen',
      purchase_date: makeDate(3, 10, 10),
      month_key: monthKey,
      created_at: makeDate(3, 10, 14),
      attachments: [
        {
          id: 'att-8',
          purchase_id: 'pur-4',
          attachment_type: 'grocery_photo',
          file_name: 'fruits-dates.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Fruits & Dates', 'Bananas, apples, dates & fresh juice'),
        },
        {
          id: 'att-9',
          purchase_id: 'pur-4',
          attachment_type: 'receipt',
          file_name: 'danube-bill.svg',
          mime_type: 'image/svg+xml',
          url: receiptSvgDataUrl(
            'DANUBE MARKET',
            `${monthKey}-03 10:08`,
            [
              { name: 'Sukkary Dates Box', price: '65.00' },
              { name: 'Fresh Fruits Mix', price: '55.00' },
              { name: 'Orange Juice x4', price: '30.00' },
            ],
            '150.00',
          ),
        },
      ],
    },
    {
      id: 'pur-5',
      household_id: householdId,
      paid_by: sinanId,
      amount: 280,
      description: 'Meat, frozen veggies, pasta & sauces restock',
      purchase_date: makeDate(3, 11, 45),
      month_key: monthKey,
      created_at: makeDate(3, 11, 50),
      attachments: [
        {
          id: 'att-10',
          purchase_id: 'pur-5',
          attachment_type: 'grocery_photo',
          file_name: 'meat-pasta-1.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Meat & Freezer', 'Fresh lamb cuts & frozen mixed veggies'),
        },
        {
          id: 'att-11',
          purchase_id: 'pur-5',
          attachment_type: 'grocery_photo',
          file_name: 'meat-pasta-2.svg',
          mime_type: 'image/svg+xml',
          url: svgDataUrl('Pasta & Sauces', 'Spaghetti, tomato paste & garlic'),
        },
        {
          id: 'att-12',
          purchase_id: 'pur-5',
          attachment_type: 'receipt',
          file_name: 'othaim-bill.svg',
          mime_type: 'image/svg+xml',
          url: receiptSvgDataUrl(
            'AL OTHAIM MARKETS',
            `${monthKey}-03 11:42`,
            [
              { name: 'Fresh Lamb 3kg', price: '195.00' },
              { name: 'Pasta & Tomato Sauces', price: '50.00' },
              { name: 'Frozen Peas & Corn', price: '35.00' },
            ],
            '280.00',
          ),
        },
      ],
    },
  ]

  const notifications = [
    {
      id: 'not-1',
      household_id: householdId,
      recipient_id: sinanId,
      actor_id: u4Id,
      purchase_id: 'pur-4',
      type: 'purchase_added',
      title: 'Khalid added a purchase',
      message: 'Khalid spent 150.00 SAR — Fruits, dates, juice & snacks for the kitchen',
      is_read: false,
      created_at: makeDate(3, 10, 14),
    },
    {
      id: 'not-2',
      household_id: householdId,
      recipient_id: sinanId,
      actor_id: u3Id,
      purchase_id: 'pur-3',
      type: 'purchase_added',
      title: 'Omar added a purchase',
      message: 'Omar spent 250.00 SAR — Fresh vegetables, tomatoes, onions, spices & dish soap',
      is_read: false,
      created_at: makeDate(2, 20, 48),
    },
    {
      id: 'not-3',
      household_id: householdId,
      recipient_id: sinanId,
      actor_id: u2Id,
      purchase_id: 'pur-2',
      type: 'purchase_added',
      title: 'Tariq added a purchase',
      message: 'Tariq spent 200.00 SAR — Bread, cheese, tea, coffee & bottled water cases',
      is_read: true,
      created_at: makeDate(2, 16, 18),
    },
  ]

  return {
    currentUserId: sinanId,
    activeHouseholdId: householdId,
    profiles,
    households,
    householdMembers,
    invitations,
    purchases,
    notifications,
    monthlyPeriods: [],
    monthlyEligibleMembers: [],
    settlementTransfers: [],
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seed = createSeedState()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed))
      return seed
    }
    return JSON.parse(raw)
  } catch {
    const seed = createSeedState()
    return seed
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  emitChange()
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
    reader.readAsDataURL(file)
  })
}

export const demoStore = {
  subscribe(cb) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },

  resetDemo() {
    const seed = createSeedState()
    saveState(seed)
    return seed
  },

  getSession() {
    const state = loadState()
    if (!state.currentUserId) return null
    const profile = state.profiles[state.currentUserId]
    if (!profile) return null
    return { user: { id: profile.id, email: profile.email }, profile }
  },

  async signIn({ email }) {
    const state = loadState()
    const cleanEmail = String(email || '').trim().toLowerCase()
    const existing = Object.values(state.profiles).find(
      (p) => (p.email || '').toLowerCase() === cleanEmail,
    )
    if (existing) {
      state.currentUserId = existing.id
      saveState(state)
      return { user: { id: existing.id, email: existing.email }, profile: existing }
    }
    const id = genId('demo-user')
    const name = cleanEmail.split('@')[0] || 'Roommate'
    const profile = {
      id,
      full_name: name.charAt(0).toUpperCase() + name.slice(1),
      email: cleanEmail,
      avatar_url: null,
    }
    state.profiles[id] = profile
    state.currentUserId = id
    saveState(state)
    return { user: { id, email: cleanEmail }, profile }
  },

  async signInDemoDefault() {
    const state = loadState()
    if (!state.profiles['demo-user-sinan']) {
      const seed = createSeedState()
      saveState(seed)
      return { user: { id: seed.currentUserId, email: seed.profiles[seed.currentUserId].email }, profile: seed.profiles[seed.currentUserId] }
    }
    state.currentUserId = 'demo-user-sinan'
    state.activeHouseholdId = state.households[0]?.id || null
    saveState(state)
    const profile = state.profiles[state.currentUserId]
    return { user: { id: profile.id, email: profile.email }, profile }
  },

  async switchDemoUser(userId) {
    const state = loadState()
    if (!state.profiles[userId]) throw new Error('User not found')
    state.currentUserId = userId
    saveState(state)
    return state.profiles[userId]
  },

  async signUp({ fullName, email }) {
    const state = loadState()
    const cleanEmail = String(email || '').trim().toLowerCase()
    const existing = Object.values(state.profiles).find(
      (p) => (p.email || '').toLowerCase() === cleanEmail,
    )
    if (existing) {
      throw new Error('An account with this email already exists.')
    }
    const id = genId('demo-user')
    const profile = {
      id,
      full_name: fullName.trim(),
      email: cleanEmail,
      avatar_url: null,
    }
    state.profiles[id] = profile
    state.currentUserId = id
    saveState(state)
    return { user: { id, email: cleanEmail }, profile }
  },

  async signOut() {
    const state = loadState()
    state.currentUserId = null
    saveState(state)
  },

  async resetPassword() {
    return true
  },

  async updateProfile({ fullName, avatarFile }) {
    const state = loadState()
    const uid = state.currentUserId
    if (!uid || !state.profiles[uid]) throw new Error('Not authenticated')
    let avatarUrl = state.profiles[uid].avatar_url
    if (avatarFile) {
      avatarUrl = await fileToDataUrl(avatarFile)
    }
    state.profiles[uid] = {
      ...state.profiles[uid],
      full_name: fullName.trim(),
      avatar_url: avatarUrl,
    }
    saveState(state)
    return state.profiles[uid]
  },

  getUserHouseholds(userId) {
    const state = loadState()
    const memberships = state.householdMembers.filter(
      (m) => m.user_id === userId && m.is_active,
    )
    return memberships
      .map((m) => {
        const h = state.households.find((hh) => hh.id === m.household_id)
        if (!h) return null
        return { ...h, myRole: m.role }
      })
      .filter(Boolean)
  },

  getHouseholdDetails(householdId) {
    const state = loadState()
    const household = state.households.find((h) => h.id === householdId)
    if (!household) return null
    const members = state.householdMembers
      .filter((m) => m.household_id === householdId && m.is_active)
      .map((m) => ({
        ...m,
        profile: state.profiles[m.user_id] || { id: m.user_id, full_name: 'Roommate', email: '' },
      }))
    const invitations = state.invitations.filter(
      (inv) => inv.household_id === householdId && !inv.revoked,
    )
    return { household, members, invitations }
  },

  async createHousehold({ name, currency = 'SAR' }) {
    const state = loadState()
    const uid = state.currentUserId
    if (!uid) throw new Error('Not authenticated')
    const id = genId('hh')
    const inviteCode = Math.random().toString(36).substring(2, 10).toUpperCase()
    const hh = {
      id,
      name: name.trim(),
      currency,
      invite_code: inviteCode,
      created_by: uid,
      created_at: new Date().toISOString(),
    }
    state.households.push(hh)
    state.householdMembers.push({
      id: genId('hm'),
      household_id: id,
      user_id: uid,
      role: 'admin',
      is_active: true,
      joined_at: new Date().toISOString(),
    })
    state.invitations.push({
      id: genId('inv'),
      household_id: id,
      token: `invite-${Math.random().toString(36).slice(2, 12)}`,
      created_by: uid,
      expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      revoked: false,
      created_at: new Date().toISOString(),
    })
    state.activeHouseholdId = id
    saveState(state)
    return hh
  },

  async getInvitePreview(tokenOrCode) {
    const state = loadState()
    const key = String(tokenOrCode || '').trim()
    let hh = null
    const inv = state.invitations.find(
      (i) => i.token === key && !i.revoked && new Date(i.expires_at) > new Date(),
    )
    if (inv) {
      hh = state.households.find((h) => h.id === inv.household_id)
    } else {
      hh = state.households.find((h) => h.invite_code.toUpperCase() === key.toUpperCase())
    }
    if (!hh) return null
    const member_count = state.householdMembers.filter(
      (m) => m.household_id === hh.id && m.is_active,
    ).length
    return { id: hh.id, name: hh.name, currency: hh.currency, member_count }
  },

  async joinHouseholdByInvite(tokenOrCode) {
    const state = loadState()
    const uid = state.currentUserId
    if (!uid) throw new Error('Please sign in first.')
    const preview = await this.getInvitePreview(tokenOrCode)
    if (!preview) throw new Error('Invalid or expired invitation link or code.')

    const existing = state.householdMembers.find(
      (m) => m.household_id === preview.id && m.user_id === uid,
    )
    if (existing) {
      existing.is_active = true
    } else {
      state.householdMembers.push({
        id: genId('hm'),
        household_id: preview.id,
        user_id: uid,
        role: 'member',
        is_active: true,
        joined_at: new Date().toISOString(),
      })
    }

    const userName = state.profiles[uid]?.full_name || 'A new roommate'
    state.householdMembers
      .filter((m) => m.household_id === preview.id && m.is_active && m.user_id !== uid)
      .forEach((m) => {
        state.notifications.unshift({
          id: `not-${Date.now()}-${m.user_id}`,
          household_id: preview.id,
          recipient_id: m.user_id,
          actor_id: uid,
          type: 'member_joined',
          title: `${userName} joined ${preview.name}`,
          message: `${userName} is now part of your shared kitchen.`,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      })

    state.activeHouseholdId = preview.id
    saveState(state)
    return state.households.find((h) => h.id === preview.id)
  },

  async createInviteLink(householdId) {
    const state = loadState()
    const uid = state.currentUserId
    const inv = {
      id: genId('inv'),
      household_id: householdId,
      token: `invite-${Math.random().toString(36).slice(2, 12)}`,
      created_by: uid,
      expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      revoked: false,
      created_at: new Date().toISOString(),
    }
    state.invitations.unshift(inv)
    saveState(state)
    return inv
  },

  async revokeInviteLink(invitationId) {
    const state = loadState()
    const inv = state.invitations.find((i) => i.id === invitationId)
    if (inv) {
      inv.revoked = true
      saveState(state)
    }
  },

  async updateMemberRole(householdId, userId, role) {
    const state = loadState()
    const member = state.householdMembers.find(
      (m) => m.household_id === householdId && m.user_id === userId,
    )
    if (!member) throw new Error('Member not found')
    if (member.role === 'admin' && role !== 'admin') {
      const otherAdmins = state.householdMembers.filter(
        (m) => m.household_id === householdId && m.user_id !== userId && m.role === 'admin' && m.is_active,
      )
      if (otherAdmins.length === 0) {
        throw new Error('A household must have at least one active admin.')
      }
    }
    member.role = role
    saveState(state)
  },

  async removeMember(householdId, userId) {
    const state = loadState()
    const member = state.householdMembers.find(
      (m) => m.household_id === householdId && m.user_id === userId,
    )
    if (!member) return
    if (member.role === 'admin') {
      const otherAdmins = state.householdMembers.filter(
        (m) => m.household_id === householdId && m.user_id !== userId && m.role === 'admin' && m.is_active,
      )
      if (otherAdmins.length === 0) {
        throw new Error('A household must have at least one active admin.')
      }
    }
    member.is_active = false
    saveState(state)
  },

  getPurchasesByMonth(householdId, monthKey) {
    const state = loadState()
    return state.purchases
      .filter((p) => p.household_id === householdId && p.month_key === monthKey)
      .sort((a, b) => new Date(b.purchase_date) - new Date(a.purchase_date))
      .map((p) => ({
        ...p,
        payer: state.profiles[p.paid_by] || { id: p.paid_by, full_name: 'Roommate' },
      }))
  },

  async createPurchase({
    householdId,
    amount,
    description,
    purchaseDate,
    groceryFiles,
    receiptFiles,
    clientRequestId,
  }) {
    const state = loadState()
    const uid = state.currentUserId
    if (!uid) throw new Error('Not authenticated')

    if (
      clientRequestId &&
      state.purchases.some(
        (p) => p.household_id === householdId && p.client_request_id === clientRequestId,
      )
    ) {
      throw new Error('Duplicate submission prevented.')
    }

    const monthKey = toMonthKey(purchaseDate)
    const period = state.monthlyPeriods.find(
      (mp) => mp.household_id === householdId && mp.month_key === monthKey,
    )
    if (period?.status === 'finalized') {
      throw new Error(
        `This month (${monthKey}) is finalized. Ask the household admin to reopen it first.`,
      )
    }

    const purchaseId = genId('pur')
    const attachments = []

    for (const file of groceryFiles) {
      const url = await fileToDataUrl(file)
      attachments.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        purchase_id: purchaseId,
        attachment_type: 'grocery_photo',
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size,
        url,
      })
    }

    for (const file of receiptFiles) {
      const url = await fileToDataUrl(file)
      attachments.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        purchase_id: purchaseId,
        attachment_type: 'receipt',
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size,
        url,
      })
    }

    const purchase = {
      id: purchaseId,
      household_id: householdId,
      paid_by: uid,
      amount: Number(Number(amount).toFixed(2)),
      description: description?.trim() || '',
      purchase_date: new Date(purchaseDate).toISOString(),
      month_key: monthKey,
      client_request_id: clientRequestId,
      created_at: new Date().toISOString(),
      attachments,
    }

    state.purchases.unshift(purchase)

    const buyerName = state.profiles[uid]?.full_name || 'A roommate'
    const hh = state.households.find((h) => h.id === householdId)
    const currency = hh?.currency || 'SAR'

    state.householdMembers
      .filter((m) => m.household_id === householdId && m.is_active && m.user_id !== uid)
      .forEach((m) => {
        state.notifications.unshift({
          id: `not-${Date.now()}-${m.user_id}-${Math.random().toString(36).slice(2, 5)}`,
          household_id: householdId,
          recipient_id: m.user_id,
          actor_id: uid,
          purchase_id: purchaseId,
          type: 'purchase_added',
          title: `${buyerName} added a purchase`,
          message: `${buyerName} spent ${purchase.amount.toFixed(2)} ${currency}${purchase.description ? ` — ${purchase.description}` : ''}`,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      })

    saveState(state)
    return purchase
  },

  async deletePurchase(householdId, purchaseId) {
    const state = loadState()
    const target = state.purchases.find(
      (p) => p.id === purchaseId && p.household_id === householdId,
    )
    if (!target) return
    const period = state.monthlyPeriods.find(
      (mp) => mp.household_id === householdId && mp.month_key === target.month_key,
    )
    if (period?.status === 'finalized') {
      throw new Error('Cannot delete a purchase in a finalized month.')
    }
    state.purchases = state.purchases.filter((p) => p.id !== purchaseId)
    state.notifications = state.notifications.filter((n) => n.purchase_id !== purchaseId)
    saveState(state)
  },

  getNotifications(householdId, userId) {
    const state = loadState()
    return state.notifications
      .filter((n) => n.household_id === householdId && n.recipient_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  },

  async markNotificationRead(notificationId) {
    const state = loadState()
    const item = state.notifications.find((n) => n.id === notificationId)
    if (item) {
      item.is_read = true
      saveState(state)
    }
  },

  async markAllNotificationsRead(householdId, userId) {
    const state = loadState()
    state.notifications.forEach((n) => {
      if (n.household_id === householdId && n.recipient_id === userId) {
        n.is_read = true
      }
    })
    saveState(state)
  },

  getMonthSettlementState(householdId, monthKey) {
    const state = loadState()
    const period =
      state.monthlyPeriods.find(
        (mp) => mp.household_id === householdId && mp.month_key === monthKey,
      ) || {
        household_id: householdId,
        month_key: monthKey,
        status: 'open',
        members_confirmed: false,
      }

    const activeMembers = state.householdMembers
      .filter((m) => m.household_id === householdId && m.is_active)
      .map((m) => ({
        user_id: m.user_id,
        full_name: state.profiles[m.user_id]?.full_name || 'Roommate',
        avatar_url: state.profiles[m.user_id]?.avatar_url || null,
        role: m.role,
      }))

    const explicitEligible = state.monthlyEligibleMembers.filter(
      (em) => em.household_id === householdId && em.month_key === monthKey,
    )

    const eligibleMap = new Map(explicitEligible.map((e) => [e.user_id, e.is_eligible]))
    const membersWithEligibility = activeMembers.map((m) => ({
      ...m,
      is_eligible: explicitEligible.length > 0 ? Boolean(eligibleMap.get(m.user_id)) : true,
    }))

    const savedTransfers = state.settlementTransfers.filter(
      (t) => t.household_id === householdId && t.month_key === monthKey,
    )

    return {
      period,
      membersWithEligibility,
      savedTransfers,
    }
  },

  async confirmMonthlyMembers(householdId, monthKey, eligibleUserIds) {
    const state = loadState()
    if (!eligibleUserIds?.length) {
      throw new Error('Select at least one eligible roommate.')
    }
    let period = state.monthlyPeriods.find(
      (mp) => mp.household_id === householdId && mp.month_key === monthKey,
    )
    if (!period) {
      period = {
        id: `mp-${Date.now()}`,
        household_id: householdId,
        month_key: monthKey,
        status: 'open',
        members_confirmed: true,
      }
      state.monthlyPeriods.push(period)
    } else {
      period.members_confirmed = true
    }

    state.monthlyEligibleMembers = state.monthlyEligibleMembers.filter(
      (em) => !(em.household_id === householdId && em.month_key === monthKey),
    )

    const activeMembers = state.householdMembers.filter(
      (m) => m.household_id === householdId && m.is_active,
    )
    activeMembers.forEach((m) => {
      state.monthlyEligibleMembers.push({
        id: `mem-${Date.now()}-${m.user_id}`,
        household_id: householdId,
        month_key: monthKey,
        user_id: m.user_id,
        is_eligible: eligibleUserIds.includes(m.user_id),
      })
    })
    saveState(state)
  },

  async finalizeMonth(householdId, monthKey) {
    const state = loadState()
    const uid = state.currentUserId
    const { membersWithEligibility } = this.getMonthSettlementState(householdId, monthKey)
    const eligibleMembers = membersWithEligibility.filter((m) => m.is_eligible)
    if (eligibleMembers.length === 0) {
      throw new Error('At least one eligible roommate is required.')
    }
    const purchases = this.getPurchasesByMonth(householdId, monthKey)
    const calc = calculateMonthlySettlement({ purchases, eligibleMembers })

    let period = state.monthlyPeriods.find(
      (mp) => mp.household_id === householdId && mp.month_key === monthKey,
    )
    if (!period) {
      period = {
        id: `mp-${Date.now()}`,
        household_id: householdId,
        month_key: monthKey,
      }
      state.monthlyPeriods.push(period)
    }

    period.status = 'finalized'
    period.members_confirmed = true
    period.total_expenses = calc.totalExpenses
    period.eligible_count = calc.eligibleCount
    period.per_person_share = calc.individualShare
    period.finalized_by = uid
    period.finalized_at = new Date().toISOString()

    state.settlementTransfers = state.settlementTransfers.filter(
      (t) => !(t.household_id === householdId && t.month_key === monthKey),
    )

    calc.transfers.forEach((tr, idx) => {
      state.settlementTransfers.push({
        id: `st-${Date.now()}-${idx}`,
        household_id: householdId,
        month_key: monthKey,
        from_user_id: tr.from_user_id,
        to_user_id: tr.to_user_id,
        amount: tr.amount,
        is_settled: false,
        settled_at: null,
      })
    })

    const adminName = state.profiles[uid]?.full_name || 'Admin'
    const hh = state.households.find((h) => h.id === householdId)
    const currency = hh?.currency || 'SAR'

    state.householdMembers
      .filter((m) => m.household_id === householdId && m.is_active && m.user_id !== uid)
      .forEach((m) => {
        state.notifications.unshift({
          id: `not-${Date.now()}-${m.user_id}`,
          household_id: householdId,
          recipient_id: m.user_id,
          actor_id: uid,
          type: 'month_finalized',
          title: `${monthKey} finalized`,
          message: `${adminName} finalized ${monthKey}. Total: ${calc.totalExpenses.toFixed(2)} ${currency} (${calc.individualShare.toFixed(2)} ${currency} per person).`,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      })

    saveState(state)
    return period
  },

  async reopenMonth(householdId, monthKey) {
    const state = loadState()
    const uid = state.currentUserId
    const period = state.monthlyPeriods.find(
      (mp) => mp.household_id === householdId && mp.month_key === monthKey,
    )
    if (period) {
      period.status = 'open'
      period.reopened_by = uid
      period.reopened_at = new Date().toISOString()
    }
    state.settlementTransfers = state.settlementTransfers.filter(
      (t) => !(t.household_id === householdId && t.month_key === monthKey),
    )
    const adminName = state.profiles[uid]?.full_name || 'Admin'
    state.householdMembers
      .filter((m) => m.household_id === householdId && m.is_active && m.user_id !== uid)
      .forEach((m) => {
        state.notifications.unshift({
          id: `not-${Date.now()}-${m.user_id}`,
          household_id: householdId,
          recipient_id: m.user_id,
          actor_id: uid,
          type: 'month_reopened',
          title: `${monthKey} reopened`,
          message: `${adminName} reopened ${monthKey} for edits.`,
          is_read: false,
          created_at: new Date().toISOString(),
        })
      })
    saveState(state)
  },

  async toggleTransferSettled(transferId, isSettled) {
    const state = loadState()
    const tr = state.settlementTransfers.find((t) => t.id === transferId)
    if (!tr) return
    tr.is_settled = isSettled
    tr.settled_at = isSettled ? new Date().toISOString() : null
    tr.settled_by = isSettled ? state.currentUserId : null
    saveState(state)
  },
}
