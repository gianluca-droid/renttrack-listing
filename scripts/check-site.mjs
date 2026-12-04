import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { render } from './build-site.mjs';

const pages = ['index', 'privacy', 'chi-siamo', 'contatti'];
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
console.log('PASS: 4 static pages, metadata, structured data, 6 languages, listing/showcase fallback routes. No external requests.');
