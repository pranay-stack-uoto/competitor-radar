import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { contactTable, contactsCsv } = require('../../lib/contacts.js');
const { analyzePage } = require('../../lib/crawl.js');
const { buildProfile } = require('../../lib/profile.js');

const html = `<html><head><script type="application/ld+json">{"@type":"LocalBusiness","telephone":"+91 98765 43210","address":{"@type":"PostalAddress","streetAddress":"12 MG Road","addressLocality":"Pune","postalCode":"411001"}}</script></head>
<body><a href="tel:+919876543210">Call</a><a href="tel:123">x</a><a href="mailto:a@b.com">mail</a></body></html>`;

test('a page gives its published phones and addresses, never emails or junk numbers', () => {
  const p = analyzePage(html, 'https://rival.com/');
  assert.deepEqual(p.addresses, ['12 MG Road, Pune, 411001']);
  assert.ok(p.phones.every((x) => x.replace(/\D/g, '').length >= 7));
  const prof = buildProfile({ pages: [p] });
  assert.equal(prof.contact.phones.length, 1, 'the same number written two ways counts once');
});
test('Maps details win, the website fills the gaps, and an unread site is unknown rather than empty', () => {
  const rows = [{ keyword: '__brand__', location: 'rival', position: 1, domain: 'rival.com', name: 'Rival Roofs', rating: '4.50', rating_count: 30, category: 'Roofer', phone: '098765 00000', address: null }];
  const [me, rival] = contactTable([
    { domain: 'rival.com', profile: { contact: { phones: ['+919876543210'], addresses: ['12 MG Road, Pune'] } } },
    { domain: 'me.com', is_me: true },
  ], rows);
  assert.equal(me.you, true); assert.equal(me.website_phones, null); assert.equal(me.address, null);
  assert.deepEqual([rival.maps_phone, rival.address, rival.address_from, rival.rating, rival.reviews], ['098765 00000', '12 MG Road, Pune', 'their website', 4.5, 30]);
});
test('the CSV cannot carry a spreadsheet formula, and keeps +91 numbers as written', () => {
  const csv = contactsCsv([{ domain: 'x.com', maps_name: '=HYPERLINK("evil")', maps_phone: '+91 98765 43210', website_phones: [] }]);
  assert.match(csv, /"'=HYPERLINK\(""evil""\)"/);
  assert.match(csv, /"\+91 98765 43210"/);
});
