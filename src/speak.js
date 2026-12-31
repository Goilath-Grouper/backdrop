'use strict';
// Spoken words, using the voices that come with Windows. Nothing leaves the PC.
const { execFile } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
// The words and voice travel in environment variables, so nothing typed is ever read as a command.
const LIST = "Add-Type -AssemblyName System.Speech; [Console]::OutputEncoding=[Text.Encoding]::UTF8; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | Where-Object {$_.Enabled} | ForEach-Object {$_.VoiceInfo.Name}";
const SAY = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; if($env:BD_VOICE){$s.SelectVoice($env:BD_VOICE)}; $s.Rate=[int]$env:BD_RATE; $s.SetOutputToWaveFile($env:BD_OUT); $s.Speak($env:BD_TEXT); $s.Dispose()";
const ps = (script, env) => new Promise((ok, no) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ...env }, windowsHide: true, timeout: 60000 }, (e, out) => (e ? no(e) : ok(out))));

let known = null;
async function voices() {
  if (known && known.length) return known;
  try { known = (await ps(LIST, {})).split(/\r?\n/).map((l) => l.trim()).filter(Boolean); } catch { known = []; }
  return known;
}
/** -> WAV bytes of the words. speed is -3 (slow) to 3 (fast). */
async function say(text, voice, speed = 0) {
  const out = path.join(os.tmpdir(), `backdrop-voice-${process.pid}-${Date.now()}.wav`);
  try {
    await ps(SAY, { BD_TEXT: String(text).slice(0, 1500), BD_VOICE: (await voices()).includes(voice) ? voice : '', BD_RATE: String(Math.max(-3, Math.min(3, Math.round(speed) || 0))), BD_OUT: out });
    return await fs.promises.readFile(out);
  } finally { fs.rm(out, { force: true }, () => {}); }
}
module.exports = { voices, say };
