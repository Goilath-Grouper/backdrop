'use strict';
// Turns "something calm for a rainy night" into YouTube search words, using a model running in LM Studio.
// Only this PC or the home network is ever asked, so what you type isn't sent to an online AI.
const HOST = /^(?:localhost|(?:127|10)(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?::\d{1,5})?$/i;
const isHost = (h) => typeof h === 'string' && HOST.test(h);
/** What someone typed ("http://192.168.1.20:1234/v1") -> "192.168.1.20:1234". Empty means this PC. null if it isn't a home address. */
function tidyHost(t) {
  const h = String(t || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!h) return '';
  return isHost(h) ? (h.includes(':') ? h : h + ':1234') : null;
}
const base = (host) => 'http://' + (host || '127.0.0.1:1234');

async function json(url, opts, ms) {
  const res = await fetch(url, { ...opts, redirect: 'error', signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw Object.assign(new Error('http'), { status: res.status });
  return res.json();
}
/** The model already loaded in LM Studio, so asking doesn't load another one. Otherwise the first that can chat. */
async function model(host) {
  try {
    const all = (await json(base(host) + '/api/v0/models', {}, 4000)).data.filter((m) => m.type !== 'embeddings');
    const m = all.find((x) => x.state === 'loaded') || all[0]; if (m) return m.id;
  } catch { /* an older LM Studio: use the plain list */ }
  const m = (await json(base(host) + '/v1/models', {}, 4000)).data.find((x) => !/embed/i.test(x.id));
  if (!m) throw new Error('nomodel');
  return m.id;
}
/** The model's answer -> one clean line of search words, or ''. */
function tidy(text) {
  let s = String(text || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, ' ').trim();
  s = (s.split('\n').map((l) => l.trim()).filter(Boolean)[0] || '').replace(/^(search( query| words)?|query)\s*:\s*/i, '').replace(/^["'“‘`*]+|["'”’`*.]+$/g, '').trim();
  return s.length > 120 ? '' : s;
}
const ASK = "You turn a person's description of what they want to hear or watch into one YouTube search query. Reply with the query only: a single line of at most 10 words, no quotes and no explanation. Keep any names they gave. Don't add artists or song titles unless you are sure they are real and fit.";
async function chat(host, system, user, ms) {
  const body = { model: await model(host), temperature: 0.5, max_tokens: 3000, stream: false, messages: [{ role: 'system', content: system }, { role: 'user', content: String(user).slice(0, 500) }] };
  const out = await json(base(host) + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, ms);
  return (out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content) || '';
}
async function searchWords(host, request, site, ms = 90000) {
  const words = tidy(await chat(host, ASK + (site === 'youtube' ? ' The search is on YouTube.' : ' The search is on YouTube Music.'), request, ms));
  if (!words) throw new Error('empty');
  return words;
}
const Compose = require('./compose');
const MUSIC = 'You choose settings for a simple music generator. Reply with JSON only: {"style":' + Object.keys(Compose.STYLES).map((k) => `"${k}"`).join('|') + ',"bpm":50-160,"minor":true|false,"key":"C".."B"}. Pick what best fits the description.';
async function musicSettings(host, request, ms = 90000) {
  const text = (await chat(host, MUSIC, request, ms)).replace(/<think>[\s\S]*?(<\/think>|$)/gi, ' ');
  const m = /\{[^{}]*\}/.exec(text);
  try { const o = JSON.parse(m[0]); return { style: o.style, bpm: o.bpm, minor: o.minor, key: o.key }; } catch { throw new Error('empty'); }
}
const LYRICS = 'Write short spoken words to play over an instrumental: 4 to 8 short lines, original, no headings, no notes, plain text only. Never quote existing songs or poems.';
async function lyrics(host, about, ms = 120000) {
  const text = (await chat(host, LYRICS, about, ms)).replace(/<think>[\s\S]*?(<\/think>|$)/gi, ' ').replace(/[*_#`]/g, '').trim().slice(0, 900);
  if (!text) throw new Error('empty');
  return text;
}
/** Why it didn't work, in plain words. */
function why(e) {
  if (e.status === 401 || e.status === 403) return 'LM Studio is asking for a key. Turn off "Require Authentication" in its server settings.';
  if (e.message === 'nomodel' || e.status === 404) return 'LM Studio has no model ready. Load one in LM Studio.';
  if (e.message === 'empty') return "The model didn't give a usable answer. Try a smaller or non-thinking model.";
  if (e.name === 'TimeoutError') return 'LM Studio took too long. Try a smaller model.';
  if (e.status) return `LM Studio couldn't answer (error ${e.status}). Check that a model is loaded.`;
  return "Can't reach LM Studio. Open it and start its server.";
}
module.exports = { isHost, tidyHost, model, tidy, searchWords, musicSettings, lyrics, why };
