/**
 * РЕВОЛЮЦИЯ — Audio System
 * Procedural music using Web Audio API (no external files needed)
 */

const Audio = (() => {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let musicEnabled = true;
  let sfxEnabled = true;
  let currentMusicState = 'calm'; // calm | tense | battle
  let musicNodes = [];
  let beatInterval = null;
  let ambienceOsc = null;

  function init() {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.25;
      masterGain.connect(ctx.destination);
    } catch(e) {
      console.warn('Web Audio API not available');
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // ======== MUSIC ========

  function playNote(freq, startTime, duration, type = 'sine', vol = 0.15, detune = 0) {
    if (!ctx || !musicEnabled) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.05);
    gain.gain.setValueAtTime(vol, startTime + duration - 0.08);
    gain.gain.linearRampToValueAtTime(0, startTime + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
    return osc;
  }

  // Revolutionary anthem motif in minor key (Dm: D F A)
  const MELODY_CALM = [
    // D minor pentatonic feel: D(294) F(349) A(440) C(523) D(588)
    [293.66, 0.8], [349.23, 0.4], [293.66, 0.4], [440, 0.8],
    [392, 0.4], [349.23, 0.4], [293.66, 1.2], [0, 0.4],
    [261.63, 0.4], [293.66, 0.4], [349.23, 0.8], [440, 0.4],
    [392, 0.4], [349.23, 0.4], [293.66, 0.8], [0, 0.8]
  ];

  const MELODY_TENSE = [
    [293.66, 0.3], [311.13, 0.3], [293.66, 0.3], [277.18, 0.3],
    [293.66, 0.6], [0, 0.3], [329.63, 0.3], [311.13, 0.3],
    [293.66, 0.6], [0, 0.6], [246.94, 0.3], [261.63, 0.3],
    [277.18, 0.6], [0, 0.6], [293.66, 0.9], [0, 0.3]
  ];

  const BASS_NOTES = [73.41, 87.31, 73.41, 65.41, 73.41, 87.31, 73.41, 73.41];

  let melodyTimeout = null;
  let bassTimeout = null;

  function playMelodyLoop(state) {
    if (!ctx || !musicEnabled) return;
    const melody = state === 'battle' ? MELODY_TENSE : MELODY_CALM;
    let time = ctx.currentTime + 0.1;
    const vol = state === 'calm' ? 0.06 : state === 'tense' ? 0.09 : 0.12;

    melody.forEach(([freq, dur]) => {
      if (freq > 0) {
        playNote(freq, time, dur * 0.9, 'triangle', vol);
        // Harmony
        if (state !== 'calm') {
          playNote(freq * 1.498, time, dur * 0.85, 'triangle', vol * 0.4, 5);
        }
      }
      time += dur;
    });

    const totalDur = melody.reduce((s, [,d]) => s + d, 0) * 1000;
    melodyTimeout = setTimeout(() => playMelodyLoop(currentMusicState), totalDur - 100);
  }

  function playBassLoop(state) {
    if (!ctx || !musicEnabled) return;
    const tempo = state === 'calm' ? 0.9 : state === 'tense' ? 0.6 : 0.4;
    let time = ctx.currentTime + 0.05;
    const vol = state === 'battle' ? 0.18 : 0.1;

    BASS_NOTES.forEach((freq, i) => {
      playNote(freq, time, tempo * 0.85, 'sawtooth', vol);
      time += tempo;
    });

    const total = BASS_NOTES.length * tempo * 1000;
    bassTimeout = setTimeout(() => playBassLoop(currentMusicState), total - 50);
  }

  // Ambient drone
  function startAmbience() {
    if (!ctx || !musicEnabled || ambienceOsc) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    gain.gain.value = 0.04;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start();
    ambienceOsc = { osc, gain };
  }

  function stopAmbience() {
    if (ambienceOsc) {
      ambienceOsc.osc.stop();
      ambienceOsc = null;
    }
  }

  function setMusicState(state) {
    if (state === currentMusicState) return;
    currentMusicState = state;
  }

  function startMusic() {
    stopMusic(); // clean slate before starting
    if (!musicEnabled) return;
    startAmbience();
    playMelodyLoop(currentMusicState);
    setTimeout(() => playBassLoop(currentMusicState), 600);
  }

  function stopMusic() {
    clearTimeout(melodyTimeout);
    clearTimeout(bassTimeout);
    stopAmbience();
  }

  // ======== SFX ========

  function playBoom(intensity = 0.5) {
    if (!ctx || !sfxEnabled) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.8, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 12) * intensity;
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200 + intensity * 200;
    src.buffer = buf;
    src.connect(filter);
    filter.connect(gain);
    gain.gain.value = 0.5;
    gain.connect(masterGain);
    src.start();
  }

  function playCrowd(vol = 0.3) {
    if (!ctx || !sfxEnabled) return;
    // Crowd noise via filtered noise
    const duration = 1.5;
    const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      const env = Math.min(t * 3, 1) * Math.max(0, 1 - (t - (duration - 0.5)) * 2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 800;
    filter.Q.value = 0.3;
    src.buffer = buf;
    src.connect(filter);
    filter.connect(gain);
    gain.gain.value = vol;
    gain.connect(masterGain);
    src.start();
  }

  function playClick() {
    if (!ctx || !sfxEnabled) return;
    playNote(880, ctx.currentTime, 0.08, 'square', 0.08);
    playNote(660, ctx.currentTime + 0.04, 0.06, 'square', 0.05);
  }

  function playAlert() {
    if (!ctx || !sfxEnabled) return;
    const t = ctx.currentTime;
    playNote(440, t, 0.1, 'square', 0.12);
    playNote(550, t + 0.15, 0.1, 'square', 0.12);
    playNote(440, t + 0.3, 0.15, 'square', 0.12);
  }

  function playVictory() {
    if (!ctx) return;
    stopMusic();
    const t = ctx.currentTime;
    // Victory fanfare
    const notes = [293.66, 349.23, 440, 349.23, 440, 523.25, 587.33];
    let time = t + 0.1;
    notes.forEach(f => {
      playNote(f, time, 0.35, 'triangle', 0.2);
      playNote(f * 1.498, time, 0.3, 'triangle', 0.1);
      time += 0.35;
    });
    playCrowd(0.4);
  }

  function playDefeat() {
    if (!ctx) return;
    stopMusic();
    const t = ctx.currentTime;
    // Descending defeated motif
    const notes = [293.66, 261.63, 246.94, 220, 196];
    let time = t + 0.1;
    notes.forEach(f => {
      playNote(f, time, 0.6, 'sawtooth', 0.1);
      time += 0.5;
    });
  }

  function playMarching() {
    if (!ctx || !sfxEnabled) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      playBoom(0.3 + Math.random() * 0.2);
      setTimeout(() => {}, i * 500);
    }
  }

  function playRadio() {
    if (!ctx || !sfxEnabled) return;
    // Static + tone = radio effect
    const duration = 0.5;
    const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.3;
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 0.1;
    src.buffer = buf;
    src.connect(gain);
    gain.connect(masterGain);
    src.start();
    playNote(1200, ctx.currentTime, 0.3, 'sine', 0.05);
  }

  function toggleMusic() {
    musicEnabled = !musicEnabled;
    if (musicEnabled) {
      startMusic();
    } else {
      stopMusic();
    }
    return musicEnabled;
  }

  function toggleSFX() {
    sfxEnabled = !sfxEnabled;
    return sfxEnabled;
  }

  return {
    init,
    resume,
    startMusic,
    stopMusic,
    setMusicState,
    playBoom,
    playCrowd,
    playClick,
    playAlert,
    playVictory,
    playDefeat,
    playMarching,
    playRadio,
    toggleMusic,
    toggleSFX,
    isMusicEnabled: () => musicEnabled,
    isSFXEnabled: () => sfxEnabled
  };
})();
