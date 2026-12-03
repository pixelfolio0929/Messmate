/**
 * Pure Monthly Settlement Engine for MessMate.
 *
 * Divides total valid monthly expenses equally among all eligible roommates,
 * computes each roommate's paid amount, fair share, and net balance,
 * and generates minimal settlement transfers (who needs to pay whom).
 */

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100
}

/**
 * @param {Object} params
 * @param {Array} params.purchases - List of purchase records for the month
 * @param {Array} params.eligibleMembers - List of { user_id, full_name, avatar_url, role }
 * @returns {Object} summary, memberBalances, transfers
 */
export function calculateMonthlySettlement({ purchases = [], eligibleMembers = [] }) {
  const totalExpenses = round2(
    purchases.reduce((sum, p) => sum + Number(p.amount || 0), 0),
  )

  const eligibleCount = eligibleMembers.length
  if (eligibleCount === 0) {
    return {
      totalExpenses,
      eligibleCount: 0,
      individualShare: 0,
      memberBalances: [],
      transfers: [],
      nonEligiblePurchasesTotal: totalExpenses,
    }
  }

  const rawShare = totalExpenses / eligibleCount
  const individualShare = round2(rawShare)

  // Map spending per user_id
  const paidByUser = new Map()
  for (const p of purchases) {
    const prev = paidByUser.get(p.paid_by) || 0
    paidByUser.set(p.paid_by, round2(prev + Number(p.amount || 0)))
  }

  // Work in integer cents/halalas to prevent any 0.01 rounding drift
  const totalCents = Math.round(totalExpenses * 100)
  const baseShareCents = Math.floor(totalCents / eligibleCount)
  const remainderCents = totalCents - baseShareCents * eligibleCount

  const memberBalances = eligibleMembers.map((member, idx) => {
    const paid = paidByUser.get(member.user_id) || 0
    const paidCents = Math.round(paid * 100)
    // Distribute any leftover 1-cent remainder deterministically
    const shareCents = baseShareCents + (idx < remainderCents ? 1 : 0)
    const share = round2(shareCents / 100)
    const netCents = paidCents - shareCents
    const netBalance = round2(netCents / 100)

    return {
      user_id: member.user_id,
      full_name: member.full_name,
      avatar_url: member.avatar_url || null,
      role: member.role || 'member',
      paid,
      share: individualShare, // display uniform share (exact up to 0.01)
      exactShare: share,
      netBalance,
      netCents,
      status:
        netCents > 0
          ? 'receive'
          : netCents < 0
            ? 'pay'
            : 'settled',
    }
  })

  // Also check if someone who wasn't marked eligible paid for groceries
  const eligibleIds = new Set(eligibleMembers.map((m) => m.user_id))
  let nonEligiblePaid = 0
  for (const [uid, amt] of paidByUser.entries()) {
    if (!eligibleIds.has(uid)) {
      nonEligiblePaid = round2(nonEligiblePaid + amt)
    }
  }

  // Build greedy minimal transfers matching largest debtors with largest creditors
  const debtors = memberBalances
    .filter((m) => m.netCents < 0)
    .map((m) => ({ ...m, remainingCents: Math.abs(m.netCents) }))
    .sort((a, b) => b.remainingCents - a.remainingCents)

  const creditors = memberBalances
    .filter((m) => m.netCents > 0)
    .map((m) => ({ ...m, remainingCents: m.netCents }))
    .sort((a, b) => b.remainingCents - a.remainingCents)

  const transfers = []
  let dIdx = 0
  let cIdx = 0

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx]
    const creditor = creditors[cIdx]
    const transferCents = Math.min(debtor.remainingCents, creditor.remainingCents)

    if (transferCents > 0) {
      transfers.push({
        from_user_id: debtor.user_id,
        from_name: debtor.full_name,
        from_avatar: debtor.avatar_url,
        to_user_id: creditor.user_id,
        to_name: creditor.full_name,
        to_avatar: creditor.avatar_url,
        amount: round2(transferCents / 100),
      })
    }

    debtor.remainingCents -= transferCents
    creditor.remainingCents -= transferCents

    if (debtor.remainingCents <= 0) dIdx++
    if (creditor.remainingCents <= 0) cIdx++
  }

  return {
    totalExpenses,
    eligibleCount,
    individualShare,
    memberBalances,
    transfers,
    nonEligiblePaid,
  }
}
