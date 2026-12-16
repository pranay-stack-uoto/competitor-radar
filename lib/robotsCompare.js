// Who lets which search and AI bots in: your site beside each competitor, from the robots.txt read during their last crawl. PURE.
// Profiles keep one digit per bot (lib/profile.js, AI_BOTS order). Only the home page "/" is judged, so "allowed" can still hide folders.
const { AI_BOTS } = require('./robots');

const httpUrl = (u) => /^https?:\/\/[^\s"'<>]+$/i.test(String(u));

function siteAccess(domain, you, profile) {
  const base = { domain, you: !!you, robots_url: `https://${domain}/robots.txt` };
  const digits = profile && typeof profile.aiBots === 'string' ? profile.aiBots : null;
  if (!digits) return { ...base, checked: false };
  // A bot added to the list after that crawl has no digit: leave it out rather than guess.
  const known = AI_BOTS.slice(0, digits.length).map((b, i) => ({ bot: b.bot, label: b.label, kind: b.kind, allowed: digits[i] === '1' }));
  const blocked = (training) => known.filter((b) => !b.allowed && (b.kind === 'training') === training).map((b) => b.bot);
  return {
    ...base, checked: true,
    has_robots_txt: !!profile.robotsTxt, // false also when the file could not be fetched
    blocked_search_and_answers: blocked(false),
    blocked_training: blocked(true),
    bots: known,
    // null: crawled before sitemap links were saved, so unknown (not "none")
    sitemaps: Array.isArray(profile.sitemapsListed) ? profile.sitemapsListed.filter(httpUrl) : null,
  };
}

// sites: [{ domain, is_me, profile }]. You first, then competitors in the order given.
function robotsCompare(sites) {
  return [...sites].sort((a, b) => !!b.is_me - !!a.is_me).map((s) => siteAccess(s.domain, s.is_me, s.profile));
}

module.exports = { robotsCompare };
