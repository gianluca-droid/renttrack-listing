import { analytics } from './heycatch-sdk-0.8.5.js';
import { installGrowthConsent } from './consent.js';
import { sanitizeGrowthEvent } from './privacy.js';
installGrowthConsent(analytics, { enabled: true, surface: 'landing', framework: 'web', version: 'unknown', sanitize: sanitizeGrowthEvent });
