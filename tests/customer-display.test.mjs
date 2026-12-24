import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseCustomerDate, compareCustomers, customerDateLabel, displayAmount,
    balanceStatus, hasBalanceMismatch, selectBillTransactions, tagLabel
} from '../js/customer-display.js';
const row = (type, amount, day) => ({ type, amount, date: new Date(Date.UTC(2026, 11, day)) });
test('missing and invalid registration dates remain unknown', () => {
    assert.equal(customerDateLabel(undefined), 'उपलब्ध नहीं');
    assert.equal(parseCustomerDate('not-a-date'), null);
});
test('Firestore timestamps and ISO dates work', () => {
    assert.equal(parseCustomerDate({ seconds: 100 }).getTime(), 100000);
    assert.equal(parseCustomerDate({ toDate: () => new Date(0) }).getTime(), 0);
});
test('customers without createdAt are retained and sorted last', () => {
    const customers = [{ name: 'Z' }, { name: 'A', createdAt: '2026-12-01' }, { name: 'B', createdAt: '2026-12-20' }].sort(compareCustomers);
    assert.deepEqual(customers.map(c => c.name), ['B', 'A', 'Z']);
});
test('legacy numeric strings work; invalid amount remains unknown', () => {
    assert.equal(displayAmount('1500'), 1500);
    assert.equal(displayAmount(''), null);
    assert.equal(displayAmount(Infinity), null);
});
test('status supports due, partial, paid and advances', () => {
    assert.equal(balanceStatus(100, 0), 'बकाया');
    assert.equal(balanceStatus(100, 100), 'आंशिक भुगतान');
    assert.equal(balanceStatus(0, 100), 'भुगतान पूरा');
    assert.equal(balanceStatus(-50, 100), 'अग्रिम भुगतान');
});
test('tags remain text even with surprising names', () => {
    assert.equal(tagLabel('vip'), 'VIP');
    assert.equal(tagLabel('<img>'), '<img>');
});
test('balance drift is detected using paise', () => {
    assert.equal(hasBalanceMismatch(0.3, [row('credit', 0.1, 1), row('credit', 0.2, 2)]), false);
    assert.equal(hasBalanceMismatch(10, [row('credit', 100, 1), row('payment', 80, 2)]), true);
});
test('₹2000 cleared then new ₹1500 only shows new bill', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 2), row('credit', 1500, 3)];
    assert.deepEqual(selectBillTransactions(rows), [rows[2]]);
    assert.deepEqual(selectBillTransactions(rows, 'all'), rows);
});
test('fully cleared account has an empty current bill, full history preserved', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 2), row('credit', 1500, 3), row('payment', 1500, 4)];
    assert.deepEqual(selectBillTransactions(rows), []);
    assert.deepEqual(selectBillTransactions(rows, 'all'), rows);
});
test('partial payments are retained', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 2), row('credit', 1500, 3), row('payment', 500, 4)];
    assert.deepEqual(selectBillTransactions(rows), rows.slice(2));
});
test('advance balance is not silently discarded', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2500, 2), row('credit', 1500, 3)];
    assert.deepEqual(selectBillTransactions(rows), rows);
});
test('same timestamp settlement is grouped and invalid amounts preserve history', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 1), row('credit', 1500, 3)];
    assert.deepEqual(selectBillTransactions(rows), [rows[2]]);
    const invalid = [row('credit', 2000, 1), row('payment', 2000, 2), row('credit', 'bad', 3)];
    assert.deepEqual(selectBillTransactions(invalid), invalid);
});

test('same timestamp with a new charge does not discard an unsettled group', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 2), row('credit', 1500, 2)];
    assert.deepEqual(selectBillTransactions(rows), rows);
});
test('same timestamp complete settlement clears every row from current invoices', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 1)];
    assert.deepEqual(selectBillTransactions(rows), []);
    assert.deepEqual(selectBillTransactions(rows, 'all'), rows);
});
test('new cycle after two full settlements contains only the newest bill', () => {
    const rows = [row('credit', 2000, 1), row('payment', 2000, 2),
        row('credit', 1500, 3), row('payment', 1500, 4), row('credit', 250, 5)];
    assert.deepEqual(selectBillTransactions(rows), [rows[4]]);
});
