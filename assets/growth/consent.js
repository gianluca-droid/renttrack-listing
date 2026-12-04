const preferenceKey = 'renttrack_optional_analytics_v1';
export function installGrowthConsent(analytics, options) {
    if (!options.enabled || !['renttrack.it', 'www.renttrack.it', 'app.renttrack.it'].includes(location.hostname))
        return;
    // Public listing and showcase links are not marketing visits.
    if (options.surface === 'landing' && /(?:[?&])(?:id|showcase)=/.test(location.search))
        return;
    analytics.init({
        projectKey: 'hck_pk_YUTPDx015ba7BH9mIoEjCbJ3SwJxH69Z',
        install: { framework: options.framework, frameworkVersion: options.version, agent: 'codex' },
        ...(options.surface === 'landing' ? { site: 'landing' } : {}),
        autocapture: false, maskAllText: true, maskAllElementAttributes: true,
        collectIp: false, respectDnt: true, persistence: 'sessionStorage',
        optOutCapturingByDefault: true, requestBatching: false,
        beforeSend: (event) => options.sanitize(event, location.origin, options.surface),
    });
    let allowed = false;
    const dnt = navigator.doNotTrack === '1';
    const track = (event, screen) => {
        if (allowed && !dnt)
            analytics.trackEvent(event, screen ? { screen } : undefined);
    };
    function readPreference() { try {
        return localStorage.getItem(preferenceKey);
    }
    catch {
        return null;
    } }
    function choose(value, persist = true) {
        const wasAllowed = allowed;
        allowed = value === 'accepted' && !dnt;
        if (persist) {
            try {
                localStorage.setItem(preferenceKey, value);
            }
            catch { /* Consent remains page-local. */ }
        }
        if (allowed && !wasAllowed) {
            analytics.optInCapturing();
            window.dispatchEvent(new CustomEvent('renttrack-growth-consent'));
        }
        else if (!allowed) {
            analytics.optOutCapturing();
            analytics.resetIdentity();
        }
        document.getElementById('growth-consent')?.remove();
    }
    const copy = {
        it: ['Statistiche facoltative', 'Con il tuo consenso, HeyCatch misura visite e azioni generiche per migliorare RentTrack. Nessun nome, email, dato di immobili o inquilini viene inviato. Puoi cambiare scelta in qualsiasi momento.', 'Accetta', 'Rifiuta', 'Preferenze statistiche', 'Privacy'],
        en: ['Optional analytics', 'With your consent, HeyCatch measures visits and general actions to improve RentTrack. No names, emails, property or tenant data are sent. You can change your choice at any time.', 'Accept', 'Reject', 'Analytics preferences', 'Privacy'],
        fr: ['Statistiques facultatives', 'Avec votre accord, HeyCatch mesure les visites et actions générales pour améliorer RentTrack. Aucun nom, email ou donnée de biens ou locataires n’est envoyé. Vous pouvez changer votre choix à tout moment.', 'Accepter', 'Refuser', 'Préférences statistiques', 'Confidentialité'],
        es: ['Estadísticas opcionales', 'Con tu consentimiento, HeyCatch mide visitas y acciones generales para mejorar RentTrack. No se envían nombres, emails ni datos de inmuebles o inquilinos. Puedes cambiar tu elección en cualquier momento.', 'Aceptar', 'Rechazar', 'Preferencias de estadísticas', 'Privacidad'],
        pt: ['Estatísticas opcionais', 'Com o seu consentimento, o HeyCatch mede visitas e ações gerais para melhorar o RentTrack. Não são enviados nomes, emails nem dados de imóveis ou inquilinos. Pode alterar a sua escolha a qualquer momento.', 'Aceitar', 'Recusar', 'Preferências de estatísticas', 'Privacidade'],
        de: ['Optionale Statistiken', 'Mit Ihrer Zustimmung misst HeyCatch Besuche und allgemeine Aktionen zur Verbesserung von RentTrack. Namen, E-Mails sowie Immobilien- und Mieterdaten werden nicht gesendet. Sie können Ihre Auswahl jederzeit ändern.', 'Akzeptieren', 'Ablehnen', 'Statistikeinstellungen', 'Datenschutz'],
    };
    const strings = () => copy[(document.documentElement.lang || 'it').slice(0, 2)] || copy.en;
    function show() {
        if (document.getElementById('growth-consent'))
            return;
        const [title, body, accept, reject, , privacy] = strings();
        const panel = document.createElement('section');
        panel.id = 'growth-consent';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', title);
        panel.style.cssText = 'position:fixed;inset:auto 12px 12px;max-width:760px;margin:auto;z-index:10000;background:#fff;color:#24352d;border:1px solid #dce5dc;border-radius:16px;padding:20px;box-shadow:0 6px 32px #0002;font:16px/1.5 system-ui';
        const heading = document.createElement('strong');
        heading.textContent = title;
        const text = document.createElement('p');
        text.textContent = body;
        text.style.margin = '8px 0 16px';
        panel.append(heading, text);
        for (const [label, value] of [[accept, 'accepted'], [reject, 'rejected']]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.style.cssText = 'font:inherit;padding:10px 18px;margin:0 8px 8px 0;border:1px solid #126c60;border-radius:10px;background:#fff;color:#126c60;cursor:pointer';
            button.onclick = () => choose(value);
            panel.append(button);
        }
        const link = document.createElement('a');
        link.href = 'https://renttrack.it/privacy.html';
        link.textContent = privacy;
        link.style.color = '#126c60';
        panel.append(link);
        document.body.append(panel);
    }
    function mount() {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = strings()[4];
        button.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:9900;font:14px system-ui;padding:8px 12px;border:1px solid #dce5dc;border-radius:9px;background:#fff;color:#126c60;cursor:pointer';
        button.onclick = show;
        document.body.append(button);
        const saved = readPreference();
        if (saved === 'accepted' && !dnt)
            choose('accepted');
        else if (!saved && !dnt)
            show();
    }
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', mount, { once: true });
    else
        mount();
    window.addEventListener('storage', event => {
        if ((event.key === preferenceKey || event.key === null) && event.newValue !== 'accepted')
            choose('rejected', false);
    });
    window.addEventListener('renttrack-growth', event => {
        const detail = event.detail;
        if (detail && ['demo_started', 'account_session_started', 'signup_requested', 'signup_completed', 'plans_viewed'].includes(detail.event))
            track(detail.event, detail.screen);
    });
    if (options.surface === 'landing') {
        document.addEventListener('click', event => {
            const link = event.target?.closest?.('a');
            if (!link)
                return;
            try {
                const url = new URL(link.href, location.href);
                if (url.hostname === 'app.renttrack.it')
                    track('web_app_opened');
                if (url.hostname === 'play.google.com' && url.searchParams.get('id') === 'com.gianlucadelfini.renttrack')
                    track('play_store_opened');
            }
            catch { /* Non-URL links carry no marketing event. */ }
        });
        const pricing = document.getElementById('pricing');
        if (pricing) {
            const observer = new IntersectionObserver(entries => {
                if (allowed && entries.some(e => e.isIntersecting)) {
                    track('pricing_viewed');
                    observer.disconnect();
                }
            }, { threshold: 0.25 });
            observer.observe(pricing);
        }
    }
}
