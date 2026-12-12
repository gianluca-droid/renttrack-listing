import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBlogPages } from './build-blog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
const origin = 'https://renttrack.it';
const play = 'https://play.google.com/store/apps/details?id=com.gianlucadelfini.renttrack';
const instagram = 'https://www.instagram.com/gianlucadelfini2026/';
const logo = `${origin}/assets/renttrack-logo.png`;
const growth = JSON.parse(await readFile(path.join(root, 'growth-config.json'), 'utf8'));
function growthScript(html) { return growth.enabled ? html.replace('</body>', '<script type="module" src="/assets/growth/entry.js"></script>\n</body>') : html; }
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain = value => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');

// Render the same templates visitors use. No network, analytics or browser is run.
export function render(source, name, options = {}) {
  const elements = new Map();
  function createElement(tagName) {
    const attributes = new Map();
    const node = {
      innerHTML: '', textContent: '',
      classList: { add() {}, remove() {} },
      setAttribute(name, value) { attributes.set(name, String(value)); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      remove() { for (const [key, value] of elements) if (value === node) elements.delete(key); },
      get outerHTML() { return `<${tagName}${[...attributes].map(([key, value]) => ` ${key}="${esc(value)}"`).join('')}>${node.innerHTML}</${tagName}>`; },
    };
    for (const attribute of ['name', 'rel', 'href', 'content']) {
      Object.defineProperty(node, attribute, { get() { return node.getAttribute(attribute) || ''; }, set(value) { node.setAttribute(attribute, value); } });
    }
    return node;
  }
  function registerHeadNode(node) {
    if (node.name) elements.set(`meta[name="${node.name}"]`, node);
    if (node.getAttribute('property')) elements.set(`meta[property="${node.getAttribute('property')}"]`, node);
    if (node.rel) elements.set(`link[rel="${node.rel}"]`, node);
    return node;
  }
  const headSource = source.slice(0, source.indexOf('</head>'));
  for (const match of headSource.matchAll(/<(meta|link)\b([^>]*)>/gi)) {
    const node = createElement(match[1]);
    for (const attribute of match[2].matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g)) node.setAttribute(attribute[1], attribute[3]);
    registerHeadNode(node);
  }
  function element(id) {
    if (!elements.has(id)) elements.set(id, createElement('div'));
    return elements.get(id);
  }
  const context = vm.createContext({
    console, URLSearchParams,
    navigator: { language: options.language || 'it-IT' },
    localStorage: { getItem() { return null; }, setItem() {} },
    window: { location: { search: options.search || '' } },
    document: { title: source.match(/<title>(.*?)<\/title>/s)?.[1] || '', documentElement: { lang: 'it' }, head: { appendChild: registerHeadNode }, createElement, getElementById: element, querySelector: selector => elements.get(selector) || null, querySelectorAll() { return []; } },
    IntersectionObserver: class { observe() {} },
    fetch: options.fetch || (() => { throw new Error('Prerender must never make network requests'); }),
  });
  const pending = [];
  for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=|application\/ld\+json/i.test(match[1])) continue;
    const result = vm.runInContext(match[2], context, { filename: name, timeout: 5000 });
    if (result?.then) pending.push(result);
  }
  return { elements, context, ready: Promise.all(pending) };
}

const logoBytes = await readFile(path.join(root, 'assets/renttrack-logo.png'));
const width = logoBytes.readUInt32BE(16), height = logoBytes.readUInt32BE(20);
function head({ title, description, url, type = 'website', includeCanonical = true }) {
  return `${includeCanonical ? `<link rel="canonical" href="${url}"/>` : ''}
<meta property="og:type" content="${type}"/>
<meta property="og:locale" content="it_IT"/>
<meta property="og:site_name" content="RentTrack"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(description)}"/>
<meta property="og:url" content="${url}"/>
<meta property="og:image" content="${logo}"/>
<meta property="og:image:width" content="${width}"/>
<meta property="og:image:height" content="${height}"/>
<meta property="og:image:alt" content="Logo RentTrack"/>
<meta name="twitter:card" content="summary"/>
<meta name="twitter:title" content="${esc(title)}"/>
<meta name="twitter:description" content="${esc(description)}"/>
<meta name="twitter:image" content="${logo}"/>`;
}
function addHead(html, meta) { return html.replace('</head>', `${head(meta)}\n</head>`); }

await mkdir(out, { recursive: true });
await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
for (const file of ['landing-refresh.css', 'CNAME', 'robots.txt']) await cp(path.join(root, file), path.join(out, file));
await writeFile(path.join(out, '.nojekyll'), '');

let index = await readFile(path.join(root, 'index.html'), 'utf8');
const landing = render(index, 'index.html');
const translations = vm.runInContext('LP', landing.context);
const saving = Math.floor((1 - 19.99 / (2.99 * 12)) * 100);
const savingLabels = { it: `Risparmi il ${saving}%`, en: `Save ${saving}%`, fr: `Économisez ${saving}%`, es: `Ahorra el ${saving}%`, pt: `Poupe ${saving}%`, de: `${saving}% sparen` };
// Keep the runtime and prerendered translations identical.
for (const [language, label] of Object.entries(savingLabels)) {
  const old = translations[language].ps_;
  index = index.replace(`"ps_": ${JSON.stringify(old)}`, `"ps_": ${JSON.stringify(label)}`);
}
const rendered = render(index, 'index.html');
const body = rendered.elements.get('app')?.innerHTML;
if (!body?.includes('<h1')) throw new Error('Landing prerender produced no H1');
index = index.replace('<div id="app" class="hidden"></div>', `<div id="app">${body}</div>`)
  .replace('<div id="loading">', '<div id="loading" class="hidden">')
  .replace('<meta name="theme-color" content="#080E1C"/>', '<meta name="theme-color" content="#ffffff"/>');
index = index.replaceAll('src="assets/renttrack-logo.png"', `src="assets/renttrack-logo.png" width="${width}" height="${height}"`);
const homeMeta = {
  title: 'RentTrack | Gestionale affitti per proprietari',
  description: 'Gestisci immobili, inquilini, canoni, incassi e scadenze con RentTrack. Avvisi e ricevute PDF, report e annunci. Gratis fino a 3 immobili, su Web e Android.',
  url: `${origin}/`,
};
// This HTML also serves listing/showcase queries; their canonical is selected at runtime.
index = addHead(index, { ...homeMeta, includeCanonical: false });
const org = { '@type': 'Organization', '@id': `${origin}/#renttrack`, name: 'RentTrack', url: `${origin}/`, logo, sameAs: [instagram, play] };
const graph = { '@context': 'https://schema.org', '@graph': [
  org,
  { '@type': 'Person', '@id': `${origin}/chi-siamo.html#gianluca`, name: 'Gianluca Delfini', url: `${origin}/chi-siamo.html` },
  { '@type': 'WebSite', '@id': `${origin}/#website`, name: 'RentTrack', url: `${origin}/`, inLanguage: 'it', publisher: { '@id': org['@id'] } },
  { '@type': 'SoftwareApplication', name: 'RentTrack', url: `${origin}/`, applicationCategory: 'BusinessApplication', operatingSystem: 'Android, Web browser', description: homeMeta.description, installUrl: play,
    offers: [
      { '@type': 'Offer', name: 'Free fino a 3 immobili', price: '0', priceCurrency: 'EUR', url: `${origin}/#pricing` },
      { '@type': 'Offer', name: 'Pro mensile', price: '2.99', priceCurrency: 'EUR', priceSpecification: { '@type': 'UnitPriceSpecification', price: '2.99', priceCurrency: 'EUR', unitText: 'MONTH', valueAddedTaxIncluded: true }, url: `${origin}/#pricing` },
      { '@type': 'Offer', name: 'Pro annuale', price: '19.99', priceCurrency: 'EUR', priceSpecification: { '@type': 'UnitPriceSpecification', price: '19.99', priceCurrency: 'EUR', unitText: 'YEAR', valueAddedTaxIncluded: true }, url: `${origin}/#pricing` },
    ], publisher: { '@id': org['@id'] } },
  { '@type': 'FAQPage', mainEntity: [1,2,3,4,5].map(i => ({ '@type': 'Question', name: plain(translations.it[`q${i}`]), acceptedAnswer: { '@type': 'Answer', text: plain(translations.it[`a${i}`]) } })) },
] };
index = index.replace('</head>', `<script id="landing-structured-data" type="application/ld+json">${json(graph)}</script>\n<noscript><style>.landing .faq-a{max-height:none}.landing .faq-arrow{display:none}</style></noscript>\n</head>`);
await writeFile(path.join(out, 'index.html'), growthScript(index));

let privacy = await readFile(path.join(root, 'privacy.html'), 'utf8');
privacy = privacy.replace('const GROWTH_ANALYTICS_ENABLED = false;', `const GROWTH_ANALYTICS_ENABLED = ${Boolean(growth.enabled)};`);
const privacyRendered = render(privacy, 'privacy.html');
for (const id of ['main-content', 'footer-content', 'lang-sel']) privacy = privacy.replace(new RegExp(`(<(?:main|footer|div)[^>]*id="${id}"[^>]*>)(</(?:main|footer|div)>)`), (_, a, b) => a + privacyRendered.elements.get(id).innerHTML + b);
const privacyTitle = 'Privacy e trattamento dei dati | RentTrack';
const privacyDescription = 'Informativa RentTrack: dati di account, immobili e inquilini, statistiche di visita, conservazione e contatti per esercitare i propri diritti.';
privacy = privacy.replace('<title>Privacy Policy — RentTrack</title>', `<title>${privacyTitle}</title>`)
  .replace('<meta name="description" content="Privacy Policy — RentTrack"/>', `<meta name="description" content="${privacyDescription}"/>`);
privacy = addHead(privacy, { title: privacyTitle, description: privacyDescription, url: `${origin}/privacy.html` });
await writeFile(path.join(out, 'privacy.html'), growthScript(privacy));

function infoPage(title, description, content) {
  return growthScript(`<!doctype html><html lang="it"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(title)}</title><meta name="description" content="${esc(description)}"/>${head({title, description, url: `${origin}/${content.slug}.html`, type: content.type})}${content.structuredData ? `<script type="application/ld+json">${json(content.structuredData)}</script>` : ''}<style>
*{box-sizing:border-box}body{margin:0;background:#f5f7f3;color:#24352d;font:16px/1.7 system-ui,sans-serif}header,main,footer{max-width:820px;margin:auto;padding:24px}header{border-bottom:1px solid #dce5dc}a{color:#126c60;overflow-wrap:anywhere}h1{font-size:clamp(30px,5vw,44px);line-height:1.2}h2{font-size:22px;scroll-margin-top:24px}main{min-height:65vh}header nav,footer{display:flex;gap:20px;flex-wrap:wrap}header nav a{display:inline-flex;align-items:center;min-height:44px}.card{background:white;border:1px solid #dce5dc;border-radius:16px;padding:24px;margin:24px 0}.button{display:inline-block;background:#126c60;color:white;border-radius:12px;padding:12px 20px;text-decoration:none}.eyebrow,.article-date{color:#627269;font-size:14px}.article-toc ol{margin:12px 0 0;padding-left:22px}.article-toc li+li{margin-top:8px}article section{margin-top:32px}a:focus-visible{outline:3px solid #126c60;outline-offset:4px}@media(max-width:480px){header,main,footer{padding:20px}.card{padding:20px}header nav,footer{gap:12px}}</style></head><body><header><nav aria-label="Navigazione principale"><a href="/">RentTrack</a><a href="/blog.html">Blog</a><a href="/chi-siamo.html">Chi siamo</a><a href="/contatti.html">Contatti</a></nav></header><main>${content.html}</main><footer><a href="/">Gestionale affitti RentTrack</a><a href="/blog.html">Blog</a><a href="/privacy.html">Informativa privacy</a><a href="${instagram}" rel="noopener noreferrer">Instagram</a><a href="${play}" rel="noopener noreferrer">Google Play</a></footer></body></html>`);
}
await writeFile(path.join(out, 'chi-siamo.html'), infoPage('Chi sviluppa RentTrack | Gestionale affitti', 'RentTrack è sviluppato da Gianluca Delfini. Scopri il gestionale per organizzare immobili, inquilini, incassi e scadenze su Android e Web.', {
  slug: 'chi-siamo', html: `<h1>Chi sviluppa RentTrack</h1><p id="gianluca"><strong>Gianluca Delfini</strong> è lo sviluppatore di RentTrack.</p><p>RentTrack aiuta i proprietari privati a organizzare immobili, inquilini, canoni, incassi registrati e scadenze. Include avvisi e ricevute PDF, report e annunci condivisibili.</p><div class="card"><h2>Android e Web, lo stesso account</h2><p>L’app Android è disponibile su Google Play. La versione Web funziona dal browser anche su PC e iPhone. Puoi provare la demo con dati di esempio prima di inserire i tuoi dati.</p><p>Il piano Free include fino a 3 immobili. Pro costa in Italia 2,99 € al mese oppure 19,99 € all’anno, IVA inclusa, e si acquista nell’app Android tramite Google Play.</p><a class="button" href="https://app.renttrack.it/">Apri RentTrack sul Web</a></div><h2>Informazioni e assistenza</h2><p>Per domande o segnalazioni visita la <a href="/contatti.html">pagina dei contatti</a>. Le modalità di trattamento dei dati sono descritte nell’<a href="/privacy.html">informativa privacy</a>.</p>`,
}));
await writeFile(path.join(out, 'contatti.html'), infoPage('Contatti e assistenza RentTrack | Supporto', 'Contatta l’assistenza RentTrack per domande sul gestionale affitti, segnalazioni sul funzionamento e richieste relative alla privacy.', {
  slug: 'contatti', html: `<h1>Contatti e assistenza RentTrack</h1><p>Per domande sul funzionamento di RentTrack o per segnalare un problema, scrivi a <a href="mailto:support@renttrack.it">support@renttrack.it</a>.</p><div class="card"><h2>Come descrivere un problema</h2><p>Indica se usi Android o la versione Web, il passaggio in cui si verifica il problema e il messaggio visualizzato. Evita di inviare password, documenti o dati degli inquilini.</p><h2>Richieste sui dati personali</h2><p>Puoi usare lo stesso indirizzo per le richieste descritte nell’<a href="/privacy.html">informativa privacy</a>.</p></div><p><a href="/chi-siamo.html">Scopri chi sviluppa RentTrack</a> oppure <a href="https://app.renttrack.it/">apri la versione Web</a>.</p>`,
}));
const blogPaths = await buildBlogPages({ root, out, origin, org, logo, infoPage });
const pages = ['/', '/privacy.html', '/chi-siamo.html', '/contatti.html', ...blogPaths];
await writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `  <url><loc>${origin}${p}</loc><lastmod>2026-12-04</lastmod></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${pages.length} static pages; landing and privacy are readable without JavaScript.`);
// GitHub Pages cannot send a 302 from static hosting. Serve reserved
// HeyCatch short paths as small noindex redirect pages, even without JS.
for (const character of 'abcdefghijklmnopqrstuvwxyz0123456789') {
  const target = `${origin}/?utm_source=heycatch&utm_campaign=${character}`;
  const dir = path.join(out, character);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0;url=${esc(target)}"><link rel="canonical" href="${origin}/"><title>Apri RentTrack</title></head><body><a href="${esc(target)}">Apri RentTrack</a></body></html>`);
}
console.log(`HeyCatch analytics: ${growth.enabled ? 'enabled with visitor consent' : 'OFF pending owner approval'}. 36 short-link redirects prepared.`);
