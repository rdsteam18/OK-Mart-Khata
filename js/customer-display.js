// Display-only helpers for historical Firestore values. Never write to the ledger.
export function parseCustomerDate(value) {
    if (value == null || value === '') return null;
    try {
        const date = value instanceof Date ? value :
            typeof value?.toDate === 'function' ? value.toDate() :
            typeof value?.seconds === 'number' ? new Date(value.seconds * 1000) :
            new Date(value);
        return Number.isFinite(date.getTime()) ? date : null;
    } catch { return null; }
}

export function customerDateLabel(value) {
    const date = parseCustomerDate(value);
    return date ? date.toLocaleDateString('hi-IN', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata'
    }) : 'उपलब्ध नहीं';
}

export function compareCustomers(a, b) {
    return (parseCustomerDate(b.createdAt)?.getTime() ?? -Infinity) -
        (parseCustomerDate(a.createdAt)?.getTime() ?? -Infinity) ||
        String(a.name ?? '').localeCompare(String(b.name ?? '')) ||
        String(a.id ?? '').localeCompare(String(b.id ?? ''));
}

export function displayAmount(value) {
    const number = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
        ? Number(value) : NaN;
    return Number.isFinite(number) ? number : null;
}

export function tagLabel(tag) {
    const labels = { normal: 'Normal', regular: 'Regular', vip: 'VIP', new: 'New' };
    return Object.hasOwn(labels, tag) ? labels[tag] : String(tag || 'उपलब्ध नहीं');
}

export function balanceStatus(due, paid) {
    due = displayAmount(due);
    paid = displayAmount(paid);
    if (due === null) return 'उपलब्ध नहीं';
    if (due < 0) return 'अग्रिम भुगतान';
    if (due === 0) return 'भुगतान पूरा';
    return paid > 0 ? 'आंशिक भुगतान' : 'बकाया';
}

export function hasBalanceMismatch(savedDue, transactions) {
    const due = displayAmount(savedDue);
    if (due === null) return true;
    let paise = 0;
    for (const row of transactions) {
        const amount = displayAmount(row.amount);
        if (amount === null || !['credit', 'payment'].includes(row.type)) return true;
        paise += Math.round(amount * 100) * (row.type === 'credit' ? 1 : -1);
    }
    return paise !== Math.round(due * 100);
}

// Current bills contain only entries after the latest fully settled balance.
// A zero balance means there is no current bill; history remains available
// explicitly. Never discard an advance payment or guess the order of ties.
export function selectBillTransactions(transactions, scope = 'current') {
    const rows = [...transactions].sort((a, b) => a.date - b.date);
    if (scope === 'all') return rows;
    let balancePaise = 0;
    let start = 0;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const amount = displayAmount(row.amount);
        if (amount === null || amount < 0 || !['credit', 'payment'].includes(row.type)) return rows;
        if (!Number.isFinite(+row.date)) return rows;
        balancePaise += Math.round(amount * 100) * (row.type === 'credit' ? 1 : -1);
        // Only close a cycle at the end of a timestamp group. The order of
        // entries sharing a timestamp is unknown, but their group total is not.
        const endOfGroup = i === rows.length - 1 || +rows[i + 1].date !== +row.date;
        if (balancePaise === 0 && endOfGroup) start = i + 1;
    }
    return rows.slice(start);
}
