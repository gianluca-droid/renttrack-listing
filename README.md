# renttrack-listing

Landing RentTrack e pagine pubbliche degli annunci. GitHub Pages pubblica `dist/`, generata dai template esistenti senza dipendenze esterne.

```text
node scripts/check-site.mjs
node scripts/preview.mjs
```

Il primo comando genera e controlla le pagine statiche, le sei lingue e le rotte `?id=` / `?showcase=`. L'anteprima locale su http://127.0.0.1:4187 disabilita Cloudflare Analytics per non alterare le statistiche.

HeyCatch è configurato in `growth-config.json`; l’invio resta bloccato fino al consenso del visitatore. `node scripts/check-consent.mjs` controlla consenso, revoca, DNT ed esclusioni con SDK simulato, senza trasmissioni. La configurazione minimizza i dati: niente autocapture, email, identificativi account, importi, documenti o URL privati. Conserva solo codici di canale predefiniti e una campagna composta da una lettera o cifra per l’attribuzione. Gli identificatori sono casuali per sessione; i conteggi non sono persone uniche. Gli acquisti Android non sono misurati da questa integrazione.

Le copie `assets/growth/consent.js` e `privacy.js` provengono dai moduli TypeScript della PWA. L'SDK locale è fissato alla versione 0.8.5 con le licenze incluse. I percorsi brevi `/a`–`/z` e `/0`–`/9` sono redirect statici noindex, esclusi dalla sitemap.

Modificare `index.html`, `privacy.html`, `landing-refresh.css` e `scripts/build-site.mjs`; non modificare direttamente `dist/`. Il build aggiunge canonical, anteprime social, dati strutturati, pagine Chi siamo/Contatti e sitemap. Annunci e vetrine continuano a caricare i dati pubblici nel browser. Prezzi e dati strutturati sono riferiti all'Italia.

Il blog è generato da `scripts/build-blog.mjs` e dai contenuti in `content/blog/`. La prima guida pubblica è `/blog/pagamenti-parziali-affitto.html`, collegata da `/blog.html` e dalla landing. Il testo coincide con la bozza revisionata in HeyCatch; il build aggiunge indice, metadati Article e sitemap. Le due nuove rotte sono consentite esplicitamente nelle statistiche facoltative: query, frammenti e percorsi non previsti restano esclusi.
