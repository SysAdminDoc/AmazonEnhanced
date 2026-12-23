const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../network-rules.js');
const locales = require('../locales.json');
const manifest = require('../manifest.json');

test('recognizes only supported Amazon marketplace hosts', () => {
  assert.equal(rules.isAmazonHost('www.amazon.com'), true);
  assert.equal(rules.isAmazonHost('smile.amazon.co.uk'), true);
  for (const host of ['www.amazon.ie', 'www.amazon.com.be', 'www.amazon.co.za']) {
    assert.equal(rules.isAmazonHost(host), true, host);
  }
  assert.equal(rules.isAmazonHost('amazon.com.evil.example'), false);
  assert.equal(rules.isAmazonHost('foo.amazon.invalid'), false);
  assert.equal(rules.isAmazonHost('amazon-example.com'), false);
});

test('every marketplace has a network rule, host access, scripts and page resources', () => {
  const patterns = locales.locales.map(entry => entry.pattern).sort();
  const amazonOnly = matches => matches.filter(match => match.includes('.amazon.')).sort();
  assert.deepEqual([...rules.AMAZON_DOMAINS].sort(), locales.locales.map(entry => entry.domain).sort());
  assert.deepEqual(amazonOnly(manifest.host_permissions), patterns);
  const blocks = [...manifest.content_scripts, ...manifest.web_accessible_resources]
    .map(block => amazonOnly(block.matches))
    .filter(matches => matches.length);
  assert.equal(blocks.length, 3);
  for (const matches of blocks) assert.deepEqual(matches, patterns);
});

test('names the marketplace for a host and keeps the dollar sign to amazon.com', () => {
  assert.equal(rules.marketplaceDomain('www.amazon.com.be'), 'amazon.com.be');
  assert.equal(rules.marketplaceDomain('smile.amazon.co.uk'), 'amazon.co.uk');
  assert.equal(rules.marketplaceDomain('amazon.de.evil.example'), '');
  assert.equal(rules.marketplaceDomain(undefined), '');
  assert.equal(rules.formatRecordedPrice(12.5, 'amazon.com'), '$12.50');
  assert.equal(rules.formatRecordedPrice(12.5, ''), '$12.50');
  assert.equal(rules.formatRecordedPrice(12.5, 'amazon.de'), '12.50');
});

test('tracking cleanup keeps product and search state', () => {
  for (const key of ['keywords', 'psc', 'sr', 'th']) {
    assert.equal(rules.STRIP_PARAMS.includes(key), false, `${key} must be preserved`);
  }
  for (const key of ['tag', 'pd_rd_wg', 'pd_rd_plhdr', 'pf_rd_p']) {
    assert.equal(rules.STRIP_PARAMS.includes(key), true, `${key} should be removed`);
  }
});

test('builds precise affiliate rules for every supported marketplace', () => {
  const built = rules.buildAffiliateRules(true);
  assert.equal(built.length, rules.AMAZON_DOMAINS.length);
  assert.deepEqual(new Set(built.map(rule => rule.id)).size, built.length);
  assert.ok(built.every(rule => rule.condition.urlFilter.startsWith('||amazon.')));
  assert.equal(rules.buildAffiliateRules(false).length, 0);
});

test('ad rules are scoped to observed ad endpoints and Amazon initiators', () => {
  const built = rules.buildAdBlockRules(true);
  assert.equal(built.length, rules.AD_FILTERS.length);
  assert.ok(built.every(rule => rule.action.type === 'block'));
  const siteScoped = built.filter(rule => rule.condition.urlFilter !== '||advertising.amazon.dev/');
  assert.ok(siteScoped.every(rule => rule.condition.initiatorDomains.includes('amazon.com')));
  assert.ok(siteScoped.every(rule => rule.condition.initiatorDomains.includes('primevideo.com')));
  assert.ok(built.some(rule => rule.condition.urlFilter === '||amazon-adsystem.com/'));
  assert.ok(built.some(rule => rule.condition.urlFilter === '||advertising.amazon.dev/'
    && !rule.condition.initiatorDomains));
  assert.ok(!built.some(rule => rule.condition.urlFilter.includes('fls-na.amazon.com')));
  const sponsoredEvents = '/1/events/com.amazon.eel.SponsoredProductsEventTracking.prod';
  assert.deepEqual(
    built.map(rule => rule.condition.urlFilter).filter(filter => filter.includes('unagi')).sort(),
    ['eu', 'fe', 'na'].map(region => `||unagi-${region}.amazon.com${sponsoredEvents}`)
  );
  assert.equal(rules.buildAdBlockRules(false).length, 0);
});

test('dynamic rule ids remain unique across rule families', () => {
  const built = rules.buildDynamicRules({ stripAffiliate: true, hideSponsored: true });
  assert.equal(new Set(built.map(rule => rule.id)).size, built.length);
  assert.deepEqual(
    new Set(built.map(rule => rule.id)),
    new Set(rules.MANAGED_RULE_IDS)
  );
});
