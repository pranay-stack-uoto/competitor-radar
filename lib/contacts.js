// Public business contact details for your site and each competitor: what Google Maps shows and what the site itself publishes. PURE.
// Nothing here says how many people contacted a business: only that business knows.
const { listings, brandListing } = require('./gbp');

const bare = (d) => String(d || '').toLowerCase().replace(/^www\./, '');

// sites: [{ domain, name, is_me, profile }]; mapsRows: the latest maps_results rows. You first, then competitors in the order given.
function contactTable(sites, mapsRows = []) {
  const by = listings(mapsRows || []);
  return [...sites].sort((a, b) => !!b.is_me - !!a.is_me).map((s) => {
    const dom = bare(s.domain);
    const m = brandListing(mapsRows || [], dom, s.name || dom.split('.')[0]) || by.get('d:' + dom) || by.get('d:www.' + dom) || null;
    const c = s.profile?.contact || null;
    const address = m?.address || c?.addresses?.[0] || null;
    return {
      domain: s.domain, you: !!s.is_me,
      maps_name: m?.name || null, maps_phone: m?.phone || null,
      website_phones: c ? c.phones : null, // null: the site has not been read since contacts were added
      address, address_from: m?.address ? 'Google Maps' : address ? 'their website' : null,
      rating: m?.rating == null ? null : Number(m.rating), reviews: m?.rating_count ?? null, category: m?.category || null,
    };
  });
}

// Spreadsheet-safe CSV: a cell that starts like a formula is prefixed so a hostile listing name cannot run in Excel.
function contactsCsv(rows) {
  const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^\+[0-9 ()-]+$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const head = ['Website', 'Business name on Maps', 'Phone on Maps', 'Phones on website', 'Address', 'Address from', 'Rating', 'Reviews', 'Category'];
  return [head, ...rows.map((r) => [r.domain, r.maps_name, r.maps_phone, (r.website_phones || []).join(' / '), r.address, r.address_from, r.rating, r.reviews, r.category])].map((l) => l.map(cell).join(',')).join('\n');
}

module.exports = { contactTable, contactsCsv };
