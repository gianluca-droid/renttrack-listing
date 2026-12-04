import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const code = (await readFile(new URL('../assets/growth/consent.js', import.meta.url), 'utf8')).replace('export function ', 'function ');
function fixture({ enabled = true, host = 'renttrack.it', search = '', dnt = '0', preference = null } = {}) {
  const calls = [], nodes = [], dispatched = [], listeners = new Map();
  let saved = preference;
  const analytics = Object.fromEntries(['init', 'optInCapturing', 'optOutCapturing', 'resetIdentity', 'trackEvent'].map(key => [key, (...args) => calls.push({ key, args })]));
  function node() { const n = { style: {}, children: [], setAttribute() {}, append(...children) { this.children.push(...children); }, remove() { this.removed = true; } }; nodes.push(n); return n; }
  const document = { readyState: 'complete', documentElement: { lang: 'it' }, body: node(), createElement: node, getElementById(id) { return nodes.find(n => n.id === id && !n.removed); }, addEventListener() {} };
  function emit(type, event) { for (const listener of listeners.get(type) || []) listener(event); }
  class CustomEvent { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } }
  const window = {
    addEventListener(type, listener) { const registered = listeners.get(type) || []; registered.push(listener); listeners.set(type, registered); },
    dispatchEvent(event) { dispatched.push(event); emit(event.type, event); return true; },
  };
  const context = vm.createContext({ URL, Set, console, CustomEvent, document, location: { hostname: host, search, origin: `https://${host}` }, navigator: { doNotTrack: dnt }, localStorage: { getItem() { return saved; }, setItem(k, v) { saved = v; } }, window, analytics, options: { enabled, surface: 'landing', framework: 'web', version: 'unknown', sanitize: e => e } });
  vm.runInContext(code + '\ninstallGrowthConsent(analytics, options)', context);
  return { calls, document, nodes, dispatched, emit, saved: () => saved, storage(newValue, key = 'renttrack_optional_analytics_v1') { if (key === null || key === 'renttrack_optional_analytics_v1') saved = newValue; emit('storage', { key, newValue }); } };
}
for (const options of [{ enabled: false }, { host: 'preview.example.test' }, { search: '?id=private-listing' }, { search: '?showcase=example' }]) assert.equal(fixture(options).calls.length, 0, 'disabled, preview and listing pages never initialize');
const first = fixture();
assert.deepEqual(first.calls.map(c => c.key), ['init']);
const config = first.calls[0].args[0];
assert(config.optOutCapturingByDefault && config.respectDnt && !config.collectIp && !config.autocapture);
assert(first.document.getElementById('growth-consent'));
first.nodes.find(n => n.textContent === 'Accetta').onclick();
assert.equal(first.saved(), 'accepted'); assert(first.calls.some(c => c.key === 'optInCapturing'));
assert.equal(first.dispatched.filter(event => event.type === 'renttrack-growth-consent').length, 1, 'first consent emits a local state signal');
first.nodes.find(n => n.textContent === 'Preferenze statistiche').onclick();
first.document.getElementById('growth-consent').children.find(n => n.textContent === 'Accetta').onclick();
assert.equal(first.dispatched.filter(event => event.type === 'renttrack-growth-consent').length, 1, 'accepting again does not duplicate the state signal');
first.nodes.find(n => n.textContent === 'Preferenze statistiche').onclick();
const freshPanel = first.document.getElementById('growth-consent');
freshPanel.children.find(n => n.textContent === 'Rifiuta').onclick();
assert.equal(first.saved(), 'rejected'); assert(first.calls.some(c => c.key === 'optOutCapturing'));
assert.equal(first.dispatched.filter(event => event.type === 'renttrack-growth-consent').length, 1, 'rejection does not emit a grant signal');
first.nodes.find(n => n.textContent === 'Preferenze statistiche').onclick();
first.document.getElementById('growth-consent').children.find(n => n.textContent === 'Accetta').onclick();
assert.equal(first.dispatched.filter(event => event.type === 'renttrack-growth-consent').length, 2, 'a new consent after withdrawal emits exactly one new signal');
assert(!fixture({ dnt: '1', preference: 'accepted' }).calls.some(c => c.key === 'optInCapturing'));
assert(!fixture({ preference: 'rejected' }).calls.some(c => c.key === 'optInCapturing'));
const anotherTab = fixture({ preference: 'accepted' });
anotherTab.emit('renttrack-growth', { detail: { event: 'demo_started', screen: 'dashboard' } });
assert.equal(anotherTab.calls.filter(c => c.key === 'trackEvent').length, 1, 'consented generic event is tracked');
const outCount = anotherTab.calls.filter(c => c.key === 'optOutCapturing').length;
anotherTab.storage('rejected', 'unrelated_preference');
assert.equal(anotherTab.calls.filter(c => c.key === 'optOutCapturing').length, outCount, 'unrelated storage events do not change consent');
anotherTab.storage('rejected');
assert.equal(anotherTab.calls.filter(c => c.key === 'optOutCapturing').length, outCount + 1, 'revocation from another tab opts out immediately');
anotherTab.emit('renttrack-growth', { detail: { event: 'demo_started', screen: 'dashboard' } });
assert.equal(anotherTab.calls.filter(c => c.key === 'trackEvent').length, 1, 'no event is tracked after cross-tab revocation');
assert.equal(anotherTab.dispatched.filter(event => event.type === 'renttrack-growth-consent').length, 1, 'revocation never emits a grant signal');
const clearedTab = fixture({ preference: 'accepted' });
clearedTab.storage(null, null);
assert(clearedTab.calls.some(c => c.key === 'optOutCapturing'), 'clearing all browser preferences in another tab revokes consent');
clearedTab.emit('renttrack-growth', { detail: { event: 'demo_started', screen: 'dashboard' } });
assert.equal(clearedTab.calls.filter(c => c.key === 'trackEvent').length, 0, 'no event is tracked after cross-tab storage clear');
console.log('PASS: consent defaults off, accept/reject/withdraw, one-time grant signal, cross-tab revocation, DNT, preview and listing exclusions. SDK mocked; no transmission.');
