import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { robotsCompare } = require('../../lib/robotsCompare.js');
const { parseRobots, aiBotAccess } = require('../../lib/robots.js');
const { buildProfile } = require('../../lib/profile.js');

const profileFor = (txt) => buildProfile({ pages: [], robotsTxt: txt, robots: parseRobots(txt) });

test('the profile keeps the sitemap lines of robots.txt, web addresses only', () => {
  const p = profileFor('User-agent: *\nAllow: /\nSitemap: https://a.com/sitemap.xml\nSitemap: javascript:alert(1)\n');
  assert.deepEqual(p.sitemapsListed, ['https://a.com/sitemap.xml']);
});
test('each site shows which answer bots and which training bots are blocked, you first', () => {
  const rows = robotsCompare([
    { domain: 'rival.com', profile: profileFor('User-agent: GPTBot\nDisallow: /\nUser-agent: PerplexityBot\nDisallow: /\n') },
    { domain: 'me.com', is_me: true, profile: profileFor('') },
  ]);
  assert.deepEqual(rows.map((r) => [r.domain, r.you]), [['me.com', true], ['rival.com', false]]);
  assert.deepEqual([rows[0].has_robots_txt, rows[0].blocked_search_and_answers, rows[0].blocked_training], [false, [], []]);
  assert.deepEqual([rows[1].blocked_search_and_answers, rows[1].blocked_training], [['PerplexityBot'], ['GPTBot']]);
  assert.equal(rows[1].bots.length, aiBotAccess(parseRobots('')).length);
  assert.equal(rows[1].robots_url, 'https://rival.com/robots.txt');
});
test('unread sites and older crawls are reported as unknown, not as open', () => {
  const [a, b] = robotsCompare([{ domain: 'x.com' }, { domain: 'old.com', profile: { aiBots: '10', robotsTxt: true } }]);
  assert.equal(a.checked, false);
  assert.equal(b.bots.length, 2); assert.equal(b.sitemaps, null);
});
