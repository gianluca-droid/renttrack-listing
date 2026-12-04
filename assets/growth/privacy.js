export const growthEvents = new Set(['$pageview', '$pageleave', '$opt_in', 'web_app_opened', 'play_store_opened', 'pricing_viewed', 'demo_started', 'account_session_started', 'signup_requested', 'signup_completed', 'plans_viewed']);
const screens = new Set(['public', 'auth', 'dashboard', 'properties', 'units', 'notices', 'payments', 'expenses', 'listings', 'documents', 'reports', 'settings', 'plans']);
const randomId = /^[a-zA-Z0-9_-]{10,100}$/;
// Rebuild the payload from an allowlist. No DOM text, URL query/hash,
// referrer, account ID, email, tenant data, rent amounts or documents.
export function sanitizeGrowthEvent(event, origin, surface) {
    if (!event || !growthEvents.has(event.event))
        return null;
    let pathname = '/';
    if (surface === 'landing' && typeof event.properties.$current_url === 'string') {
        try {
            const url = new URL(event.properties.$current_url);
            if (['/', '/privacy.html', '/chi-siamo.html', '/contatti.html', '/blog.html', '/blog/pagamenti-parziali-affitto.html'].includes(url.pathname))
                pathname = url.pathname;
        }
        catch { /* Drop non-URL input. */ }
    }
    const properties = { $current_url: `${origin}${pathname}`, $pathname: pathname, $host: new URL(origin).hostname, surface };
    for (const key of ['distinct_id', '$device_id', '$session_id', '$window_id']) {
        const value = event.properties[key];
        if (typeof value === 'string' && randomId.test(value))
            properties[key] = value;
    }
    const screen = event.properties.screen;
    if (typeof screen === 'string' && screens.has(screen))
        properties.screen = screen;
    if (!event.event.startsWith('$') && event.properties.heycatch_custom_user_event === true)
        properties.heycatch_custom_user_event = true;
    if (['heycatch', 'instagram', 'tiktok', 'youtube', 'facebook', 'threads', 'x', 'reddit'].includes(String(event.properties.utm_source)))
        properties.utm_source = event.properties.utm_source;
    if (typeof event.properties.utm_campaign === 'string' && /^[a-z0-9]$/.test(event.properties.utm_campaign))
        properties.utm_campaign = event.properties.utm_campaign;
    const result = { event: event.event, properties };
    if (event.timestamp instanceof Date && Number.isFinite(event.timestamp.getTime()))
        result.timestamp = event.timestamp.toISOString();
    else if (typeof event.timestamp === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(event.timestamp))
        result.timestamp = event.timestamp;
    if (typeof event.uuid === 'string' && randomId.test(event.uuid))
        result.uuid = event.uuid;
    return result;
}
