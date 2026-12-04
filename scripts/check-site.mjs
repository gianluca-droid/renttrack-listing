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
  assert(html.includes('rel="canonical"'), `${page}: canonical`);
  assert(html.includes('property="og:image"'), `${page}: social preview`);
  assert(staticHtml.includes('href="/contatti.html"') || page === 'privacy', `${page}: contact navigation`);
  assert.equal((html.match(/src="\/assets\/growth\/entry\.js"/g) || []).length, config.enabled ? 1 : 0, `${page}: analytics follows activation flag exactly once`);
  if (page === 'privacy' && config.enabled) {
    assert(staticHtml.includes('Statistiche facoltative HeyCatch'), 'privacy: optional analytics disclosure is readable without JavaScript');
    assert(staticHtml.includes('codici di canale predefiniti'), 'privacy: limited channel attribution is disclosed');
  }
}
const home = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
assert.equal(home.includes('src="/assets/growth/entry.js"'), config.enabled === true, 'analytics script follows owner activation flag');
assert(home.includes('href="/blog.html"'), 'home: blog is discoverable in the landing navigation');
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
const graph = JSON.parse(home.match(/<script id="landing-structured-data"[^>]*>(.*?)<\/script>/s)[1]);
assert(graph['@graph'].some(n => n['@type'] === 'SoftwareApplication'));
assert(graph['@graph'].find(n => n['@type'] === 'FAQPage').mainEntity.every(n => n.name && n.acceptedAnswer.text && n.name !== 'undefined'));
assert(home.includes('Risparmi il 44%'));
for (const language of ['it', 'en', 'fr', 'es', 'pt', 'de']) {
  const result = render(home, 'index.html', { language });
  vm.runInContext(`setLang('${language}')`, result.context);
  assert(result.elements.get('app').innerHTML.includes('<h1'), `${language}: landing works`);
  assert(!result.elements.get('app').innerHTML.includes('undefined'), `${language}: complete translations`);
}
for (const search of ['?id=missing', '?showcase=missing']) {
  let requests = 0;
  const result = render(home, 'index.html', { search, fetch: async () => { requests++; return { ok: true, json: async () => [] }; } });
  await new Promise(resolve => setImmediate(resolve));
  assert(requests > 0, `${search}: legacy route fetches data`);
  assert(result.elements.get('app').innerHTML.length > 0, `${search}: unavailable state rendered`);
  assert(!result.elements.get('app').innerHTML.includes('lp-headline'), `${search}: no landing leak`);
}
console.log('PASS: 6 static pages, blog links and article metadata, sitemap, public-path analytics allowlist, 6 languages, listing/showcase fallback routes. No external requests.');
