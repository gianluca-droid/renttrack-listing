import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { render } from './build-site.mjs';

const pages = ['index', 'privacy', 'chi-siamo', 'contatti', 'blog', 'blog/pagamenti-parziali-affitto'];
const config = JSON.parse(await readFile(new URL('../growth-config.json', import.meta.url), 'utf8'));
const titles = new Set();
for (const page of pages) {
  const html = await readFile(new URL(`../dist/${page}.html`, import.meta.url), 'utf8');
  const staticHtml = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  assert.equal((staticHtml.match(/<h1\b/gi) || []).length, 1, `${page}: one static H1`);
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
  assert(title?.length >= 30 && title.length <= 60, `${page}: title length`);
  assert(!titles.has(title), `${page}: unique title`);
  titles.add(title);
  const staticCanonicals = staticHtml.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi) || [];
  assert.equal(staticCanonicals.length, page === 'index' ? 0 : 1, `${page}: root canonical is runtime-only; other pages retain a static canonical`);
  assert(!/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(staticHtml), `${page}: public static page is indexable`);
  assert(html.includes('property="og:image"'), `${page}: social preview`);
  assert(staticHtml.includes('href="/contatti.html"') || page === 'privacy', `${page}: contact navigation`);
  assert.equal((html.match(/src="\/assets\/growth\/entry\.js"/g) || []).length, config.enabled ? 1 : 0, `${page}: analytics follows activation flag exactly once`);
  if (page === 'privacy' && config.enabled) {
    assert(staticHtml.includes('Statistiche facoltative HeyCatch'), 'privacy: optional analytics disclosure is readable without JavaScript');
    assert(staticHtml.includes('codici di canale predefiniti'), 'privacy: limited channel attribution is disclosed');
  }
}
const home = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const renderedHome = render(home, 'index.html');
await renderedHome.ready;
assert.equal(renderedHome.elements.get('link[rel="canonical"]').getAttribute('href'), 'https://renttrack.it/', 'home: runtime canonical selects the landing URL');
assert.equal(renderedHome.elements.get('meta[name="robots"]').content, 'index,follow', 'home: remains indexable');
assert.equal(home.includes('src="/assets/growth/entry.js"'), config.enabled === true, 'analytics script follows owner activation flag');
assert(home.includes('href="/blog.html"'), 'home: blog is discoverable in the landing navigation');
assert(!home.includes('href="/?id=${'), 'home: no unevaluated listing URL in the inline script');
const blog = await readFile(new URL('../dist/blog.html', import.meta.url), 'utf8');
const article = await readFile(new URL('../dist/blog/pagamenti-parziali-affitto.html', import.meta.url), 'utf8');
const articleData = JSON.parse(await readFile(new URL('../content/blog/pagamenti-parziali-affitto.json', import.meta.url), 'utf8'));
assert(blog.includes('href="/blog/pagamenti-parziali-affitto.html"'), 'blog: article is linked');
assert(article.includes('<meta property="og:type" content="article"/>'), 'article: correct social preview type');
assert(article.includes('href="https://app.renttrack.it/?demo=1"'), 'article: existing demo link is active');
assert.equal((article.match(/<h2\b/g) || []).length, articleData.sections.length, 'article: all saved sections are rendered');
for (const [, id] of article.matchAll(/href="#([^"]+)"/g)) assert(article.includes(`id="${id}"`), `article: table of contents target ${id}`);
const articleSchema = JSON.parse(article.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
assert.equal(articleSchema['@type'], 'Article');
assert.equal(articleSchema.headline, articleData.title);
assert.equal(articleSchema.datePublished, articleData.published);
assert.equal(articleSchema.url, 'https://renttrack.it/blog/pagamenti-parziali-affitto.html');
const sitemap = await readFile(new URL('../dist/sitemap.xml', import.meta.url), 'utf8');
assert.equal((sitemap.match(/<loc>/g) || []).length, pages.length, 'sitemap: all six public pages');
for (const pathname of ['/blog.html', '/blog/pagamenti-parziali-affitto.html']) assert(sitemap.includes(`<loc>https://renttrack.it${pathname}</loc>`), `sitemap: ${pathname}`);
assert(!sitemap.includes('${') && !sitemap.includes('<loc>https://renttrack.it/i</loc>'), 'sitemap: no template URLs or tracking redirect');
const privacyCode = (await readFile(new URL('../assets/growth/privacy.js', import.meta.url), 'utf8')).replace('export const ', 'const ').replace('export function ', 'function ');
const privacyContext = vm.createContext({ URL });
vm.runInContext(privacyCode, privacyContext);
for (const pathname of ['/blog.html', '/blog/pagamenti-parziali-affitto.html']) {
  privacyContext.input = { event: '$pageview', properties: { $current_url: `https://renttrack.it${pathname}?email=private@example.test#private` } };
  const sanitized = vm.runInContext("sanitizeGrowthEvent(input, 'https://renttrack.it', 'landing')", privacyContext);
  assert.equal(sanitized.properties.$pathname, pathname, 'analytics: only public blog pathname retained');
  assert.equal(sanitized.properties.$current_url, `https://renttrack.it${pathname}`, 'analytics: blog query and fragment excluded');
}
privacyContext.input = { event: '$pageview', properties: { $current_url: 'https://renttrack.it/blog/private-document.html?id=private' } };
assert.equal(vm.runInContext("sanitizeGrowthEvent(input, 'https://renttrack.it', 'landing').properties.$pathname", privacyContext), '/', 'analytics: arbitrary blog paths remain excluded');
for (const character of 'abcdefghijklmnopqrstuvwxyz0123456789') {
  const redirect = await readFile(new URL(`../dist/${character}/index.html`, import.meta.url), 'utf8');
  assert(redirect.includes('noindex,follow') && redirect.includes(`utm_campaign=${character}`));
}
const instagramRedirect = await readFile(new URL('../dist/i/index.html', import.meta.url), 'utf8');
assert(instagramRedirect.includes('content="0;url=https://renttrack.it/?utm_source=heycatch&amp;utm_campaign=i"'), '/i: existing destination and attribution preserved');
assert(instagramRedirect.includes('rel="canonical" href="https://renttrack.it/"'), '/i: canonical remains the landing page');
const graph = JSON.parse(home.match(/<script id="landing-structured-data"[^>]*>(.*?)<\/script>/s)[1]);
assert(graph['@graph'].some(n => n['@type'] === 'SoftwareApplication'));
assert(graph['@graph'].find(n => n['@type'] === 'FAQPage').mainEntity.every(n => n.name && n.acceptedAnswer.text && n.name !== 'undefined'));
assert(home.includes('Risparmi il 44%'));
for (const language of ['it', 'en', 'fr', 'es', 'pt', 'de']) {
  const result = render(home, 'index.html', { language });
  vm.runInContext(`setLang('${language}')`, result.context);
  assert(result.elements.get('app').innerHTML.includes('<h1'), `${language}: landing works`);
  assert(!result.elements.get('app').innerHTML.includes('undefined'), `${language}: complete translations`);
  const canonical = result.elements.get('link[rel="canonical"]');
  assert.equal(canonical.getAttribute('href'), 'https://renttrack.it/', `${language}: landing canonical is stable`);
  vm.runInContext(`setLang('${language}')`, result.context);
  assert.equal(result.elements.get('link[rel="canonical"]'), canonical, `${language}: no duplicate canonical when rerendering`);
}
for (const search of ['?id=missing', '?showcase=missing']) {
  let requests = 0;
  const result = render(home, 'index.html', { search, fetch: async () => { requests++; return { ok: true, json: async () => [] }; } });
  await result.ready;
  assert(requests > 0, `${search}: legacy route fetches data`);
  assert(result.elements.get('app').innerHTML.length > 0, `${search}: unavailable state rendered`);
  assert(!result.elements.get('app').innerHTML.includes('lp-headline'), `${search}: no landing leak`);
  assert.equal(result.elements.get('meta[name="robots"]').content, 'noindex,follow', `${search}: unavailable page excluded`);
  assert(!result.elements.has('link[rel="canonical"]'), `${search}: unavailable page has no false canonical`);
}
const listingId = 'd3133c62-9afd-4dcf-90f2-509b0946fbe8';
const listing = { id: listingId, title: 'Trilocale in centro', description: 'Appartamento\n luminoso con terrazza.', city: 'Roma', is_active: true };
const profile = { slug: 'vetrina-demo', display_name: 'Giulia', bio: 'Annunci pubblici di Giulia.' };
const response = data => ({ ok: true, json: async () => data });
function assertPublicMeta(result, url, title, description) {
  assert.equal(result.context.document.title, title, 'public title describes the loaded content');
  assert.equal(result.elements.get('link[rel="canonical"]').getAttribute('href'), url, 'canonical preserves the public URL');
  assert.equal(result.elements.get('meta[property="og:url"]').content, url, 'social URL matches canonical');
  assert.equal(result.elements.get('meta[name="robots"]').content, 'index,follow', 'active public content is indexable');
  for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) assert.equal(result.elements.get(selector).content, description, 'descriptions match the loaded content');
  for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) assert.equal(result.elements.get(selector).content, title, 'social titles match the loaded content');
}
function assertUnavailableMeta(result) {
  assert.equal(result.elements.get('meta[name="robots"]').content, 'noindex,follow', 'inactive or failed page is excluded');
  assert(!result.elements.has('link[rel="canonical"]'), 'no canonical for an unavailable page');
  assert(!result.elements.has('meta[property="og:url"]'), 'no misleading social URL for an unavailable page');
  assert(!result.elements.get('app').innerHTML.includes('lp-headline'), 'unavailable content does not show the landing');
}
const waiting = [];
const activeListing = render(home, 'index.html', { search: `?id=${listingId}&utm_source=test`, fetch: url => new Promise(resolve => waiting.push({ url, resolve })) });
assert(!activeListing.elements.get('meta[name="robots"]')?.content.includes('noindex'), 'loading must not initially noindex a valid public route');
assert(!activeListing.elements.has('link[rel="canonical"]'), 'loading a public query does not inherit the landing canonical');
assert.equal(waiting.length, 2, 'listing and photos still load through the existing requests');
for (const request of waiting) request.resolve(response(request.url.includes('/listing_photos?') ? [] : [listing]));
await activeListing.ready;
assertPublicMeta(activeListing, `https://renttrack.it/?id=${listingId}`, `${listing.title} — RentTrack`, 'Appartamento luminoso con terrazza.');
assert(activeListing.elements.get('app').innerHTML.includes(listing.title), 'active listing rendering preserved');
for (const search of ['?id=missing', '?id=%24%7BencodeURIComponent(String(listingId))%7D']) {
  const missing = render(home, 'index.html', { search, fetch: async () => response([]) });
  await missing.ready;
  assertUnavailableMeta(missing);
}
const inactiveListing = render(home, 'index.html', { search: `?id=${listingId}`, fetch: async url => response(url.includes('/listing_photos?') ? [] : [{ ...listing, is_active: false }]) });
await inactiveListing.ready;
assertUnavailableMeta(inactiveListing);
assert(inactiveListing.elements.get('app').innerHTML.includes('Annuncio non disponibile'), 'inactive listing presentation preserved');
for (const search of [`?id=${listingId}`, '?showcase=vetrina-demo']) {
  const failed = render(home, 'index.html', { search, fetch: async () => { throw new Error('Offline fixture'); } });
  await failed.ready;
  assert.equal(failed.elements.get('meta[name="robots"]').content, 'index,follow', 'temporary network error does not deindex a possibly active public page');
  assert.equal(failed.elements.get('link[rel="canonical"]').getAttribute('href'), 'https://renttrack.it/' + search, 'temporary network error preserves the valid public URL');
  assert(failed.elements.get('app').innerHTML.includes('Qualcosa è andato storto'), 'existing error presentation preserved');
}
for (const search of ['?id=%24%7BencodeURIComponent(String(listingId))%7D', '?id=malformed', '?showcase=%24%7Bslug%7D']) {
  const malformed = render(home, 'index.html', { search, fetch: async () => { throw new Error('Offline fixture'); } });
  await malformed.ready;
  assertUnavailableMeta(malformed);
}
for (const listings of [[], [{ ...listing, listing_id: listingId }]]) {
  const showcase = render(home, 'index.html', { search: '?showcase=vetrina-demo&id=ignored', fetch: async url => response(url.endsWith('/get_showcase_profile') ? [profile] : listings) });
  await showcase.ready;
  assertPublicMeta(showcase, 'https://renttrack.it/?showcase=vetrina-demo', 'Giulia — Vetrina RentTrack', profile.bio);
  assert(showcase.elements.get('app').innerHTML.includes(listings.length ? `href="/?id=${listingId}"` : 'Nessun annuncio disponibile'), 'existing showcase links and empty state preserved');
}
const inactiveShowcase = render(home, 'index.html', { search: '?showcase=vetrina-demo', fetch: async url => response(url.endsWith('/get_showcase_profile') ? [{ ...profile, is_active: false }] : []) });
await inactiveShowcase.ready;
assertUnavailableMeta(inactiveShowcase);
const renderer = render(home, 'index.html');
renderer.context.fixtureProfile = profile;
renderer.context.fixtureListings = [{ ...listing, listing_id: listingId }, { id: 'a&/ ?=b', title: 'Special characters' }, { title: 'No ID' }];
const showcaseHtml = vm.runInContext('renderShowcase(fixtureProfile, fixtureListings)', renderer.context);
assert.deepEqual([...showcaseHtml.matchAll(/class="sc-card" href="([^"]+)"/g)].map(match => match[1]), [`/?id=${listingId}`, '/?id=a%26%2F%20%3F%3Db'], 'listing_id, id fallback, encoding and missing-ID behavior preserved exactly');
assert(!showcaseHtml.includes('${'), 'rendered showcase contains only resolved destinations');
console.log('PASS: 6 static pages, sitemap and tracking redirects, 6 languages, runtime-only root canonical, valid public metadata, unavailable/malformed noindex, transient-error preservation, exact listing/showcase links. No external requests.');
