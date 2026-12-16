// Plain-language explanations shared by the report page and the Claude connector, so both say the same thing.

// What each technical-audit issue means and how to fix it (shown when an issue row is opened).
export const AUDIT_FIX = {
  'no-title': { problem: 'These pages have no title, so Google invents one and searchers see nothing useful.', fix: 'Add a unique title of 30 to 65 characters naming the service and the city.' },
  'long-title': { problem: 'Titles longer than about 65 characters are cut off in Google results.', fix: 'Shorten to 30 to 65 characters with the main keyword first.' },
  'short-title': { problem: 'Very short titles waste the space Google gives you and rarely contain the service and place.', fix: 'Expand to 30 to 65 characters: service, city, brand.' },
  'no-desc': { problem: 'Without a meta description Google picks random text for your result.', fix: 'Write a 70 to 160 character description that states the benefit and invites a call or enquiry.' },
  'bad-desc': { problem: 'Descriptions outside 70 to 160 characters are cut off or look thin in results.', fix: 'Rewrite each to 70 to 160 characters, unique per page.' },
  'no-h1': { problem: 'Pages with no main heading are harder for Google and visitors to understand.', fix: 'Add one H1 that says what the page is about.' },
  'multi-h1': { problem: 'More than one main heading blurs what the page is about.', fix: 'Keep one H1 and turn the others into H2 subheadings.' },
  'thin': { problem: 'Pages under 300 words rarely rank against fuller competitor pages.', fix: 'Expand with real details: process, materials, timelines, areas served, photos and questions buyers ask.' },
  'no-canon': { problem: 'Without a canonical tag, copies of a page (with tracking codes or slashes) can compete with each other.', fix: 'Add a self-referencing canonical tag to each page (most site builders have a setting for it).' },
  'noindex': { problem: 'These pages tell Google not to list them.', fix: 'Remove noindex from any page that should bring customers; keep it only on thank-you, login and internal pages.' },
  'slow': { problem: 'These pages took more than 1.5 seconds to answer, which loses visitors and rankings.', fix: 'Compress images, turn on caching or a CDN, and remove unused scripts and widgets.' },
  'alt': { problem: 'Images without alt text are invisible to Google Images and screen readers.', fix: 'Describe each image in a few words, including the service and place where natural.' },
  'no-schema': { problem: 'Pages without structured data give Google and AI assistants less to understand and quote.', fix: 'Add JSON-LD: Organization or LocalBusiness on the home page, Service on service pages, FAQPage where you answer questions.' },
};

// The same for the full-site audit (lib/audit.js issueList ids).
export const SITE_AUDIT_FIX = {
  'broken-pages': { problem: 'These pages return 404 or another client error. Visitors and Google hit a dead end, and links pointing here are wasted.', fix: 'Restore the page, or 301-redirect it to the closest live page, and update the links that point to it.' },
  'server-errors': { problem: 'These pages return a server error (5xx), so neither visitors nor Google can read them.', fix: 'Check the hosting error log for these URLs and fix the failing plugin, script or database call; re-test until each returns 200.' },
  'unreachable': { problem: 'These pages did not answer at all within the time allowed.', fix: 'Check that the server is up and not blocking crawlers, and that these pages do not hang on a slow script or third-party call.' },
  'links-to-broken': { problem: 'These pages link to pages that are broken, which wastes link value and frustrates visitors.', fix: 'Edit each page and point the link at a live page, or remove it.' },
  'redirect-loops': { problem: 'These URLs redirect in a circle, so the page never loads.', fix: 'Fix the redirect rules so each URL ends at a page that returns 200 in one hop.' },
  'links-to-redirect': { problem: 'These pages link to a URL that redirects, adding a slow extra hop for visitors and Google.', fix: 'Update each link to point straight at the final URL.' },
  'host-variant-links': { problem: 'Links use a different form of your address (www or not, http or https), which forces a redirect and splits signals.', fix: 'Pick one form (usually https with or without www) and update every internal link and the canonical tags to match.' },
  'redirect-chains': { problem: 'These URLs redirect more than once before reaching a page, which is slow and can lose ranking value.', fix: 'Point the first redirect straight at the final page (one hop).' },
  'orphans': { problem: 'No other page links to these pages, so Google rarely finds them and they rarely rank.', fix: 'Link each one from at least two related pages or a hub page, or remove it if it is not needed.' },
  'org-schema': { problem: 'The home page is missing Organization or LocalBusiness structured data, or it lacks key fields.', fix: 'Add JSON-LD with name, url, logo, address, telephone and sameAs links to your official profiles.' },
  'schema-coverage': { problem: 'These pages lack the structured data their page type normally carries (for example Service on a service page).', fix: 'Add the right JSON-LD type to each page and validate it in Google\'s Rich Results Test.' },
  'h1-missing': { problem: 'These pages have no main heading, so it is harder to tell what they are about.', fix: 'Add one H1 that states the page topic.' },
  'dup-titles': { problem: 'Several pages share a title, so Google cannot tell them apart and they compete with each other.', fix: 'Give each page a unique 30 to 65 character title naming its own service or place.' },
  'slow-server': { problem: 'The server took over 500 ms to start answering these pages.', fix: 'Turn on page caching and a CDN, and check hosting and slow plugins or database queries.' },
  'no-compression': { problem: 'These pages are sent without compression, so they download more slowly.', fix: 'Turn on gzip or Brotli compression on the server or CDN.' },
  'heavy-images': { problem: 'These images are over 300 KB and slow the page down, especially on mobile.', fix: 'Resize to the displayed size and convert to WebP or AVIF.' },
  'noindex': { problem: 'These pages tell Google not to list them.', fix: 'Remove noindex from any page that should bring customers; keep it only on thank-you, login and internal pages.' },
  'canonical-elsewhere': { problem: 'These pages name a different page as the main version, so Google may ignore them.', fix: 'If the page should rank on its own, make its canonical point at itself; otherwise this is intended.' },
  'og-incomplete': { problem: 'Open Graph tags are incomplete, so shared links look bare on social media and in chat apps.', fix: 'Add og:title, og:description, og:image and og:url to each page.' },
  'h1-multiple': { problem: 'These pages have more than one H1, which blurs what the page is about.', fix: 'Keep one H1 and make the others H2.' },
  'dup-descriptions': { problem: 'Several pages share a meta description, so their search results look identical.', fix: 'Write a unique 70 to 160 character description for each page.' },
  'one-inlink': { problem: 'Only one internal link points to each of these pages, so they get little weight.', fix: 'Add links to them from two or three more related pages.' },
};
