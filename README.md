# renttrack-listing

Landing RentTrack e pagine pubbliche degli annunci. GitHub Pages pubblica `dist/`, generata dai template esistenti senza dipendenze esterne.

```text
node scripts/check-site.mjs
node scripts/preview.mjs
```

Il primo comando genera e controlla le pagine statiche, le sei lingue e le rotte `?id=` / `?showcase=`. L'anteprima locale su http://127.0.0.1:4187 disabilita Cloudflare Analytics per non alterare le statistiche.

Modificare `index.html`, `privacy.html`, `landing-refresh.css` e `scripts/build-site.mjs`; non modificare direttamente `dist/`. Il build aggiunge canonical, anteprime social, dati strutturati, pagine Chi siamo/Contatti e sitemap. Annunci e vetrine continuano a caricare i dati pubblici nel browser. Prezzi e dati strutturati sono riferiti all'Italia.
