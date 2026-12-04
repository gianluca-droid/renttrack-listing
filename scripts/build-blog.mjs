import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headingId = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const demoUrl = 'https://app.renttrack.it/?demo=1';
const paragraphHtml = value => `<p>${esc(value).replaceAll(esc(demoUrl), `<a href="${demoUrl}">${demoUrl}</a>`)}</p>`;

export async function buildBlogPages({ root, out, origin, org, logo, infoPage }) {
  const article = JSON.parse(await readFile(path.join(root, 'content/blog/pagamenti-parziali-affitto.json'), 'utf8'));
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug), 'blog: safe article slug');
  assert(/^\d{4}-\d{2}-\d{2}$/.test(article.published), 'blog: publication date');
  assert(article.title && article.description && article.sections?.length, 'blog: article content');
  const articlePath = `/blog/${article.slug}.html`;
  const ids = article.sections.map(section => headingId(section.heading));
  assert(ids.every(Boolean) && new Set(ids).size === ids.length, 'blog: unique section anchors');
  const date = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).format(new Date(`${article.published}T12:00:00Z`));
  const intro = (article.introduction || []).map(paragraphHtml).join('');
  const sections = article.sections.map((section, index) => `<section aria-labelledby="${ids[index]}"><h2 id="${ids[index]}">${esc(section.heading)}</h2>${section.paragraphs.map(paragraphHtml).join('')}</section>`).join('\n');
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${origin}${articlePath}#article`,
    headline: article.title,
    description: article.description,
    url: `${origin}${articlePath}`,
    mainEntityOfPage: `${origin}${articlePath}`,
    inLanguage: 'it',
    datePublished: article.published,
    image: logo,
    author: { '@type': 'Organization', name: org.name, url: org.url },
    publisher: org,
  };
  const articleHtml = infoPage(`${article.title} | RentTrack`, article.description, {
    slug: `blog/${article.slug}`,
    type: 'article',
    structuredData,
    html: `<article><p class="eyebrow"><a href="/blog.html">Guide RentTrack</a></p><h1>${esc(article.title)}</h1><p class="article-date">Pubblicato il <time datetime="${article.published}">${esc(date)}</time></p>${intro}<nav class="article-toc card" aria-label="Indice dell’articolo"><strong>In questa guida</strong><ol>${article.sections.map((section, index) => `<li><a href="#${ids[index]}">${esc(section.heading)}</a></li>`).join('')}</ol></nav>${sections}</article>`,
  });
  await mkdir(path.join(out, 'blog'), { recursive: true });
  await writeFile(path.join(out, 'blog', `${article.slug}.html`), articleHtml);
  const blogHtml = infoPage('Guide per gestire gli affitti | Blog RentTrack', 'Guide pratiche per organizzare canoni, incassi e scadenze degli affitti con RentTrack, su Android e Web.', {
    slug: 'blog',
    html: `<h1>Guide per gestire gli affitti</h1><p>Indicazioni pratiche per organizzare scadenze e pagamenti con RentTrack.</p><article class="card"><p class="article-date"><time datetime="${article.published}">${esc(date)}</time></p><h2><a href="${articlePath}">${esc(article.title)}</a></h2><p>${esc(article.description)}</p><a href="${articlePath}">Leggi la guida sui pagamenti parziali</a></article><p>Puoi anche <a href="https://app.renttrack.it/?demo=1">esplorare la demo senza registrazione</a>, con dati di esempio.</p>`,
  });
  await writeFile(path.join(out, 'blog.html'), blogHtml);
  return ['/blog.html', articlePath];
}
