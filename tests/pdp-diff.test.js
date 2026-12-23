const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeSnapshot,
  isLikelyDuplicate,
  findDuplicateCandidates,
  diffSnapshots
} = require('../pdp-diff.js');
const { formatRecordedPrice } = require('../network-rules.js');

test('normalizes bounded PDP snapshot fields', () => {
  const snapshot = normalizeSnapshot({
    asin: 'b000000001',
    title: '  Widget   Pro ',
    price: '12.345',
    seller: ' Seller ',
    updatedAt: 10
  });
  assert.deepEqual(snapshot, {
    asin: 'B000000001',
    title: 'Widget Pro',
    brand: '',
    price: 12.35,
    unitPrice: null,
    seller: 'Seller',
    availability: '',
    shipping: '',
    variant: '',
    updatedAt: 10
  });
});

test('finds same-brand duplicate listings but rejects unrelated titles', () => {
  const current = { asin: 'B000000001', title: 'Acme Widget Pro 12 Ounce Blue', brand: 'Acme', price: 20 };
  assert.equal(isLikelyDuplicate(current, { asin: 'B000000002', title: 'Acme Widget Pro 12 Ounce Red', brand: 'Acme' }), true);
  assert.equal(isLikelyDuplicate(current, { asin: 'B000000003', title: 'Different Coffee Beans', brand: 'Other' }), false);
  const candidates = findDuplicateCandidates(current, [
    { asin: 'B000000002', title: 'Acme Widget Pro 12 Ounce Red', brand: 'Acme', price: 17, updatedAt: 2 },
    { asin: 'B000000003', title: 'Different Coffee Beans', brand: 'Other', price: 8, updatedAt: 3 }
  ]);
  assert.deepEqual(candidates.map(candidate => candidate.asin), ['B000000002']);
});

test('reports changed fields for side-by-side rendering', () => {
  const rows = diffSnapshots(
    { asin: 'B000000001', title: 'Widget', price: 20, seller: 'Acme' },
    { asin: 'B000000002', title: 'Widget', price: 17, seller: 'Other' }
  );
  assert.equal(rows.find(row => row.field === 'price').changed, true);
  assert.equal(rows.find(row => row.field === 'title').changed, false);
  assert.equal(rows.find(row => row.field === 'price').left, '$20.00');
  const stores = diffSnapshots(
    { asin: 'B000000001', price: 20, domain: 'amazon.com' },
    { asin: 'B000000002', price: 17, domain: 'amazon.de' },
    formatRecordedPrice
  ).find(row => row.field === 'price');
  assert.equal(stores.left, '$20.00');
  assert.equal(stores.right, '17.00');
  const euros = diffSnapshots({ asin: 'B000000001', price: 20 }, { asin: 'B000000002', price: 17 }, value => value.toFixed(2));
  assert.equal(euros.find(row => row.field === 'price').left, '20.00');
});
