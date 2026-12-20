// Reality Strike V17 — Physical-Modeling Web Audio Foley & Acoustic Engine
// Features: Master DynamicsCompressor, Procedural Stone-Temple Convolution Reverb,
// Karplus-Strong Plucked Bowstring, Wood-Creak Draw Foley, Formant-Filtered Rakshas Roars,
// Inharmonic Metallic Steel/Bronze Clashes & Temple Bells, Stochastic Fire Crackle,
// and Mahabharat Rolling Thundercloud + Shankh (Conch) Acoustics.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterIn = null;
    this.reverbSend = null;
    this.noiseBuffer = null;
    this.brownBuffer = null;
    this.crackleBuffer = null;
    this.enabled = true;
    this.ambientNodes = null;
    this.ambientGain = null;
    this.drawLoop = null;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    if (!this.enabled) {
      this.stopAmbience();
      this.stopAstraDraw();
    }
  }

  unlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        this.ctx = new AC();
        this._initMasterBus();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {}
  }

  _initMasterBus() {
    const ctx = this.ctx;
    if (!ctx || this.masterIn) return;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.16;

      const outGain = ctx.createGain();
      outGain.gain.value = 0.92;
      comp.connect(outGain).connect(ctx.destination);

      this.masterIn = ctx.createGain();
      this.masterIn.gain.value = 1.0;
      this.masterIn.connect(comp);

      // Procedural Stone-Temple Courtyard Convolution Reverb (1.15s warm decaying IR)
      if (ctx.createConvolver) {
        const sr = ctx.sampleRate;
        const len = Math.floor(sr * 1.15);
        const ir = ctx.createBuffer(2, len, sr);
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < len; i++) {
            const t = i / len;
            const env = Math.pow(1 - t, 2.7);
            const raw = (Math.random() * 2 - 1) * env;
            // Warm stone absorption (lowpass smooths harsh highs in tail)
            lp = lp * (0.45 + 0.42 * t) + raw * (0.55 - 0.42 * t);
            data[i] = lp * 0.55;
          }
          // Subtle early stone-pillar reflections
          for (const ms of [18, 37, 64, 92]) {
            const idx = Math.floor((ms / 1000) * sr);
            if (idx < len) data[idx] += (ch === 0 ? 0.24 : 0.20) * (1 - ms / 140);
          }
        }
        const conv = ctx.createConvolver();
        conv.buffer = ir;
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.24;
        this.reverbSend = ctx.createGain();
        this.reverbSend.gain.value = 1.0;
        this.reverbSend.connect(conv).connect(wetGain).connect(comp);
      }
    } catch {
      this.masterIn = ctx.destination;
    }
  }

  _out(dest) {
    return dest || this.masterIn || this.ctx?.destination;
  }

  _noiseBuffer() {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 2.0);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  // Deep rolling thundercloud brown-noise buffer
  _brownBuffer() {
    if (!this.ctx) return null;
    if (!this.brownBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 3.0);
      this.brownBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.brownBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.035 * white) / 1.035;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
      }
    }
    return this.brownBuffer;
  }

  // Stochastic fire-crackle micro-impulse buffer (realistic burning wood/ember pops)
  _crackleBuffer() {
    if (!this.ctx) return null;
    if (!this.crackleBuffer) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 1.5);
      this.crackleBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.crackleBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        if (Math.random() < 0.0022) {
          const amp = (0.4 + Math.random() * 0.6) * (Math.random() < 0.5 ? 1 : -1);
          const decay = Math.floor(sr * (0.0015 + Math.random() * 0.004));
          for (let k = 0; k < decay && i + k < len; k++) {
            data[i + k] += amp * Math.exp(-k / (decay * 0.28)) * (Math.random() * 0.6 + 0.4);
          }
        }
      }
    }
    return this.crackleBuffer;
  }

  // Physical Karplus-Strong plucked bowstring buffer (authentic damped sinew twang!)
  _bowstringPluck(freq = 118, dur = 0.32, vol = 0.22, dest = null) {
    const ctx = this.ctx;
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * dur));
    const period = Math.max(16, Math.floor(sr / freq));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    // Excite string with short filtered pluck impulse
    for (let i = 0; i < period; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / period) * Math.PI);
    }
    // Damped Karplus-Strong feedback loop (simulates taut sinew string losing highs over time)
    const damp = 0.986;
    for (let i = period; i < len; i++) {
      data[i] = damp * 0.5 * (data[i - period] + data[i - period + 1]);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const target = this._out(dest);
    src.connect(g).connect(target);
    if (this.reverbSend && !dest) g.connect(this.reverbSend);
    src.start(t);
  }

  // Realistic inharmonic metallic strike (steel sword/arrow parry or temple bronze bell)
  _metalClash(baseFreq, ratios, dur, vol, dest = null, reverbAmt = 0.35) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const target = this._out(dest);
    ratios.forEach((ratio, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const f = baseFreq * ratio;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.992, t + dur);
      const pVol = vol / (1 + idx * 0.55);
      const pDur = dur / (1 + idx * 0.25);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(pVol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, t + pDur);
      o.connect(g).connect(target);
      if (this.reverbSend && reverbAmt > 0 && !dest) {
        const rs = ctx.createGain();
        rs.gain.value = reverbAmt;
        g.connect(rs).connect(this.reverbSend);
      }
      o.start(t);
      o.stop(t + pDur + 0.03);
    });
  }

  // Formant-filtered organic guttural Rakshas vocal roar/groan
  _rakshasRoar(startHz, endHz, dur, vol, dest = null) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const target = this._out(dest);

    // Glottal source with rough vocal-fry frequency modulation
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endHz), t + dur);

    const fry = ctx.createOscillator();
    const fryGain = ctx.createGain();
    fry.frequency.value = 26 + Math.random() * 10;
    fryGain.gain.value = startHz * 0.16;
    fry.connect(fryGain).connect(osc.frequency);

    // Throat breath noise layer
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this._noiseBuffer();
    const nGain = ctx.createGain();
    nGain.gain.value = 0.35;

    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.0001, t);
    mix.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur * 0.2));
    mix.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(mix);
    nSrc.connect(nGain).connect(mix);

    // 3 parallel vocal-tract formant filters (deep chest, pharyngeal growl, raspy snarl)
    const formants = [
      [310, 4.2, 0.9],
      [740, 5.0, 0.55],
      [1420, 4.5, 0.25]
    ];
    for (const [fHz, q, gVal] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fHz, t);
      bp.frequency.exponentialRampToValueAtTime(fHz * 0.78, t + dur);
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = gVal;
      mix.connect(bp).connect(fg).connect(target);
      if (this.reverbSend && !dest) fg.connect(this.reverbSend);
    }

    osc.start(t);
    fry.start(t);
    nSrc.start(t);
    osc.stop(t + dur + 0.03);
    fry.stop(t + dur + 0.03);
    nSrc.stop(t + dur + 0.03);
  }

  updateListener(pos, forward, up) {
    if (!this.ctx || !this.ctx.listener) return;
    try {
      const l = this.ctx.listener;
      const t = this.ctx.currentTime;
      if (l.positionX) {
        l.positionX.setValueAtTime(pos.x, t);
        l.positionY.setValueAtTime(pos.y, t);
        l.positionZ.setValueAtTime(pos.z, t);
        l.forwardX.setValueAtTime(forward.x, t);
        l.forwardY.setValueAtTime(forward.y, t);
        l.forwardZ.setValueAtTime(forward.z, t);
        l.upX.setValueAtTime(up.x, t);
        l.upY.setValueAtTime(up.y, t);
        l.upZ.setValueAtTime(up.z, t);
      } else if (l.setPosition) {
        l.setPosition(pos.x, pos.y, pos.z);
        l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      }
    } catch {}
  }

  _makePanner(worldPos) {
    if (!this.ctx || !worldPos || !this.ctx.createPanner) return this._out(null);
    try {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 2.4;
      p.maxDistance = 32;
      p.rolloffFactor = 1.15;
      const t = this.ctx.currentTime;
      if (p.positionX) {
        p.positionX.setValueAtTime(worldPos.x, t);
        p.positionY.setValueAtTime(worldPos.y, t);
        p.positionZ.setValueAtTime(worldPos.z, t);
      } else if (p.setPosition) {
        p.setPosition(worldPos.x, worldPos.y, worldPos.z);
      }
      p.connect(this._out(null));
      if (this.reverbSend) p.connect(this.reverbSend);
      setTimeout(() => { try { p.disconnect(); } catch {} }, 2000);
      return p;
    } catch {
      return this._out(null);
    }
  }

  _tone(freq, toFreq, dur, vol, type = 'sine', delay = 0, dest = null, reverb = false) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this._out(dest));
    if (reverb && this.reverbSend && !dest) g.connect(this.reverbSend);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(freq, dur, vol, type = 'bandpass', q = 0.85, delay = 0, toFreq = null, bufKind = 'white', dest = null, reverb = false) {
    const buf = bufKind === 'brown' || bufKind === true ? this._brownBuffer() : bufKind === 'crackle' ? this._crackleBuffer() : this._noiseBuffer();
    if (!buf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const offset = Math.random() * Math.max(0, buf.duration - dur - 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (toFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(30, toFreq), t + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(filter).connect(g).connect(this._out(dest));
    if (reverb && this.reverbSend && !dest) g.connect(this.reverbSend);
    src.start(t, offset, dur + 0.03);
  }

  startAmbience() {
    if (!this.enabled || !this.ctx || this.ambientNodes) return;
    try {
      const ctx = this.ctx;
      const buf = this._brownBuffer();
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 180;
      filter.Q.value = 0.65;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 70;
      lfo.connect(lfoGain).connect(filter.frequency);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 1.4);

      src.connect(filter).connect(master).connect(this._out(null));
      src.start();
      lfo.start();
      this.ambientNodes = { src, lfo };
      this.ambientGain = master;
    } catch {}
  }

  stopAmbience() {
    if (!this.ambientNodes) return;
    try {
      const { src, lfo } = this.ambientNodes;
      src.stop();
      lfo.stop();
    } catch {}
    this.ambientNodes = null;
    this.ambientGain = null;
  }

  // Mahabharat-style Divya Astra draw loop: rolling storm thunderclouds + warm Shankh/Om drone + elemental aura
  startAstraDraw(astraId) {
    this.stopAstraDraw();
    if (!this.enabled || !this.ctx || !astraId || astraId === 'steel') return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const brown = this._brownBuffer();
      const white = this._noiseBuffer();
      const crackle = this._crackleBuffer();
      if (!brown || !white) return;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, t);
      master.gain.linearRampToValueAtTime(0.28, t + 0.35);
      master.connect(this._out(null));
      if (this.reverbSend) master.connect(this.reverbSend);

      const stopList = [];

      // 1. Deep Rolling Mahabharat Thunderclouds
      const cloudSrc = ctx.createBufferSource();
      cloudSrc.buffer = brown;
      cloudSrc.loop = true;
      const cloudFilter = ctx.createBiquadFilter();
      cloudFilter.type = 'lowpass';
      cloudFilter.frequency.setValueAtTime(140, t);
      cloudFilter.Q.value = 1.2;
      const cloudLfo = ctx.createOscillator();
      const cloudLfoGain = ctx.createGain();
      cloudLfo.frequency.value = 0.38;
      cloudLfoGain.gain.value = 60;
      cloudLfo.connect(cloudLfoGain).connect(cloudFilter.frequency);
      const cloudGain = ctx.createGain();
      cloudGain.gain.value = astraId === 'brahma' ? 0.95 : 0.78;
      cloudSrc.connect(cloudFilter).connect(cloudGain).connect(master);
      cloudSrc.start(t);
      cloudLfo.start(t);
      stopList.push(cloudSrc, cloudLfo);

      // 2. Warm Shankh (Conch) & 136.1Hz Sacred Om Resonance
      const baseHz = astraId === 'brahma' ? 136.1 : astraId === 'vajra' ? 146.8 : astraId === 'vayu' ? 164.8 : 130.8;
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'bandpass';
      droneFilter.frequency.setValueAtTime(baseHz * 2.1, t);
      droneFilter.Q.value = 2.0;
      const droneGain = ctx.createGain();
      droneGain.gain.value = astraId === 'brahma' ? 0.24 : 0.13;
      droneFilter.connect(droneGain).connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(baseHz, t);
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseHz * 1.5, t);
      osc1.connect(droneFilter);
      osc2.connect(droneFilter);
      osc1.start(t);
      osc2.start(t);
      stopList.push(osc1, osc2);

      // 3. Organic Elemental Aura Layer (Real Fire Crackle / Howling Wind / Electric Arc / Solar Choir)
      const elemSrc = ctx.createBufferSource();
      elemSrc.buffer = astraId === 'agni' && crackle ? crackle : white;
      elemSrc.loop = true;
      const elemFilter = ctx.createBiquadFilter();
      elemFilter.type = 'bandpass';
      const elemGain = ctx.createGain();
      if (astraId === 'agni') {
        elemFilter.frequency.setValueAtTime(1400, t);
        elemFilter.Q.value = 0.8;
        elemGain.gain.value = 0.42;
      } else if (astraId === 'vayu') {
        elemFilter.frequency.setValueAtTime(920, t);
        elemFilter.Q.value = 3.4;
        elemGain.gain.value = 0.22;
      } else if (astraId === 'vajra') {
        elemFilter.frequency.setValueAtTime(2600, t);
        elemFilter.Q.value = 1.9;
        elemGain.gain.value = 0.16;
      } else {
        elemFilter.frequency.setValueAtTime(1350, t);
        elemFilter.Q.value = 1.4;
        elemGain.gain.value = 0.20;
      }
      elemSrc.connect(elemFilter).connect(elemGain).connect(master);
      elemSrc.start(t);
      stopList.push(elemSrc);

      this.drawLoop = { master, cloudFilter, droneFilter, elemFilter, osc1, osc2, baseHz, astraId, stopList };
    } catch {}
  }

  updateAstraDraw(charge = 0) {
    if (!this.drawLoop || !this.ctx) return;
    try {
      const c = Math.max(0, Math.min(1, charge));
      const t = this.ctx.currentTime;
      const d = this.drawLoop;
      d.master.gain.setTargetAtTime(0.18 + c * 0.25, t, 0.06);
      d.cloudFilter.frequency.setTargetAtTime(125 + c * 165, t, 0.08);
      d.droneFilter.frequency.setTargetAtTime(d.baseHz * (1.8 + c * 2.3), t, 0.08);
      if (d.astraId === 'vayu') d.elemFilter.frequency.setTargetAtTime(780 + c * 1600, t, 0.06);
      else if (d.astraId === 'agni') d.elemFilter.frequency.setTargetAtTime(1100 + c * 1100, t, 0.06);
    } catch {}
  }

  stopAstraDraw() {
    if (!this.drawLoop) return;
    const d = this.drawLoop;
    this.drawLoop = null;
    try {
      const ctx = this.ctx;
      if (ctx) {
        const t = ctx.currentTime;
        d.master.gain.cancelScheduledValues(t);
        d.master.gain.setTargetAtTime(0.0001, t, 0.05);
        setTimeout(() => {
          for (const n of d.stopList) { try { n.stop(); } catch {} }
        }, 180);
      } else {
        for (const n of d.stopList) { try { n.stop(); } catch {} }
      }
    } catch {}
  }

  playSpatial(kind, worldPos, power = 1) {
    if (!this.enabled || !this.ctx) return;
    const dest = this._makePanner(worldPos);
    this.play(kind, power, dest);
  }

  play(kind, power = 1, dest = null) {
    if (!this.enabled || !this.ctx) return;
    const p = Math.max(0.25, Math.min(1.25, power));
    const jit = 0.94 + Math.random() * 0.12; // subtle organic pitch variation so repeated hits never sound robotic
    try {
      switch (kind) {
        case 'draw':
          // Real recurve wood-bend creak + taut leather grip stretch (no synth sweep!)
          this._noise(620 * jit, 0.36, 0.085, 'bandpass', 4.2, 0, 960 * jit, 'white', dest);
          this._noise(1450 * jit, 0.24, 0.045, 'bandpass', 6.5, 0.07, 1180 * jit, 'crackle', dest);
          this._noise(240, 0.34, 0.065, 'lowpass', 1.1, 0, 140, 'brown', dest);
          break;
        case 'ready':
          // Crisp horn-nock & leather full-draw lock click (no microwave beep!)
          this._noise(1950 * jit, 0.045, 0.09, 'bandpass', 3.5, 0, 900, 'white', dest);
          this._bowstringPluck(165 * jit, 0.12, 0.07, dest);
          break;
        case 'thunder_crack':
          // Authentic sky-splitting lightning whip-crack + rolling reverberant thunderclap
          this._noise(3600, 0.11, 0.26, 'bandpass', 0.9, 0, 750, 'white', dest, true);
          this._noise(2600, 0.16, 0.18, 'highpass', 0.7, 0.045, 620, 'white', dest, true);
          this._noise(195, 1.35, 0.36, 'lowpass', 0.65, 0.02, 42, 'brown', dest, true);
          this._metalClash(220, [1.0, 2.0, 2.76, 4.07], 0.85, 0.065, dest, 0.55);
          break;
        case 'astra_select':
          // Authentic bronze temple bell + subtle distant storm swell
          this._noise(150, 0.45, 0.12, 'lowpass', 0.8, 0, 65, 'brown', dest, true);
          this._metalClash(432, [1.0, 2.0, 2.756, 4.07], 0.65, 0.075, dest, 0.5);
          break;
        case 'shot':
          // Physical Karplus-Strong plucked bowstring + wooden riser thump + crisp fletching air-whip!
          this._bowstringPluck((108 + 26 * p) * jit, 0.26, 0.26 * p, dest);
          this._tone(115 * jit, 42, 0.09, 0.18 * p, 'sine', 0, dest); // woody riser thump
          this._noise(3400 * jit, 0.13, 0.14 * p + 0.03, 'bandpass', 1.1, 0.008, 1100, 'white', dest, true); // arrow fletching whoosh
          break;
        case 'shot_agni':
          this._bowstringPluck(115 * jit, 0.22, 0.22 * p, dest);
          this._noise(320, 0.55, 0.28 * p, 'lowpass', 0.7, 0, 85, 'brown', dest, true); // deep flame whoosh
          this._noise(1650, 0.42, 0.22 * p, 'bandpass', 0.8, 0.01, 480, 'crackle', dest, true); // roaring fire crackle
          this._noise(1100, 0.32, 0.15 * p, 'bandpass', 0.7, 0, 320, 'white', dest, true);
          break;
        case 'shot_vayu':
          this._bowstringPluck(142 * jit, 0.20, 0.20 * p, dest);
          this._noise(3600, 0.44, 0.20 * p, 'bandpass', 2.4, 0, 620, 'white', dest, true); // cutting wind blade
          this._noise(290, 0.48, 0.18 * p, 'lowpass', 0.8, 0, 90, 'brown', dest, true);
          break;
        case 'shot_vajra':
          this._bowstringPluck(130 * jit, 0.18, 0.20 * p, dest);
          this._noise(4800, 0.16, 0.24 * p, 'highpass', 0.8, 0, 900, 'white', dest, true); // electric whip snap
          this._noise(210, 0.78, 0.28 * p, 'lowpass', 0.65, 0.02, 48, 'brown', dest, true); // thunder boom
          this._metalClash(920, [1.0, 1.73, 2.91], 0.18, 0.07 * p, dest, 0.35);
          break;
        case 'shot_brahma':
          // Majestic Mahabharat Shankh (conch) + heavens roaring + resonant bronze gong
          this._bowstringPluck(96, 0.32, 0.26, dest);
          this._noise(220, 1.15, 0.34, 'lowpass', 0.55, 0, 48, 'brown', dest, true);
          this._noise(1600, 0.55, 0.16, 'bandpass', 0.9, 0, 380, 'white', dest, true);
          this._tone(136.1, 136.1, 0.85, 0.14, 'sawtooth', 0, dest, true);
          this._metalClash(272.2, [1.0, 1.5, 2.0, 3.01], 0.95, 0.09, dest, 0.65);
          break;
        case 'impact_agni':
          // Heavy fiery detonation + roaring turbulent flames + crackling embers
          this._noise(260, 0.82, 0.34, 'lowpass', 0.6, 0, 58, 'brown', dest, true);
          this._noise(1900, 0.65, 0.26, 'bandpass', 0.9, 0.03, 520, 'crackle', dest, true);
          this._tone(92, 26, 0.42, 0.24, 'sine', 0, dest, true);
          break;
        case 'burn_crackle':
          // Realistic crackling fire & ember pops on burning Rakshas
          this._noise(2400 * jit, 0.24, 0.18, 'bandpass', 1.1, 0, 820, 'crackle', dest);
          this._noise(320, 0.26, 0.09, 'lowpass', 0.75, 0, 120, 'brown', dest);
          break;
        case 'impact_vayu':
          this._noise(2600, 0.52, 0.22, 'bandpass', 1.8, 0, 320, 'white', dest, true);
          this._noise(210, 0.56, 0.24, 'lowpass', 0.75, 0, 72, 'brown', dest, true);
          break;
        case 'impact_vajra':
          this._noise(4400, 0.18, 0.26, 'highpass', 0.8, 0, 600, 'white', dest, true);
          this._noise(190, 0.95, 0.34, 'lowpass', 0.6, 0.02, 44, 'brown', dest, true);
          this._tone(88, 26, 0.38, 0.22, 'sine', 0, dest, true);
          break;
        case 'impact_brahma':
          this._noise(240, 1.45, 0.40, 'lowpass', 0.52, 0, 38, 'brown', dest, true);
          this._noise(1400, 0.75, 0.22, 'bandpass', 0.7, 0.02, 220, 'crackle', dest, true);
          this._tone(82, 22, 0.75, 0.28, 'sine', 0, dest, true);
          this._metalClash(272.2, [1.0, 2.0, 2.76, 4.07], 1.15, 0.11, dest, 0.75);
          break;
        case 'hit':
          // Real heavy arrow impact into flesh/leather armor (sub-thud + wooden shaft snap)
          this._tone(112 * jit, 34, 0.16, 0.24, 'sine', 0, dest);
          this._noise(680 * jit, 0.11, 0.18, 'bandpass', 1.3, 0, 180, 'white', dest);
          this._noise(2200 * jit, 0.05, 0.10, 'highpass', 0.9, 0, 900, 'crackle', dest);
          break;
        case 'critical':
          // Visceral headshot crunch + deep bronze impact resonance + sub-drop
          this._tone(135 * jit, 30, 0.22, 0.26, 'sine', 0, dest, true);
          this._noise(2600 * jit, 0.16, 0.22, 'bandpass', 0.9, 0, 620, 'crackle', dest, true);
          this._noise(1200 * jit, 0.14, 0.16, 'bandpass', 1.2, 0, 240, 'white', dest, true);
          this._metalClash(520 * jit, [1.0, 2.18, 3.44], 0.34, 0.085, dest, 0.45);
          break;
        case 'limb':
          // Crisp armor/bone graze
          this._noise(1350 * jit, 0.09, 0.14, 'bandpass', 1.8, 0, 460, 'white', dest);
          this._tone(145 * jit, 52, 0.11, 0.14, 'sine', 0, dest);
          break;
        case 'parry':
          // Authentic steel-on-steel / arrow-vs-spear metallic clash + spark crack!
          this._noise(4200 * jit, 0.09, 0.18, 'highpass', 0.9, 0, 1200, 'white', dest, true);
          this._metalClash(1380 * jit, [1.0, 1.54, 2.38, 3.31, 4.42], 0.38, 0.13, dest, 0.55);
          this._tone(140, 48, 0.12, 0.14, 'sine', 0, dest);
          break;
        case 'kill':
          // Authentic dying Rakshas guttural collapse + heavy body thud on stone!
          this._rakshasRoar(82 * jit, 34, 0.48, 0.22, dest);
          this._noise(180, 0.38, 0.20, 'lowpass', 0.7, 0.14, 48, 'brown', dest, true);
          this._tone(74, 24, 0.28, 0.20, 'sine', 0.16, dest, true);
          break;
        case 'waveclear':
          // Deep mythic temple war-horn + resonant bronze temple gong
          this._metalClash(196, [1.0, 2.0, 2.756, 4.07], 1.1, 0.09, dest, 0.7);
          this._noise(260, 0.75, 0.14, 'bandpass', 1.6, 0, 180, 'brown', dest, true);
          this._tone(146.8, 148.5, 0.78, 0.09, 'sawtooth', 0.02, dest, true);
          break;
        case 'growl':
          // Terrifying organic formant-filtered Rakshas snarl/roar
          this._rakshasRoar(64 * jit, 86 * jit, 0.44, 0.24, dest);
          break;
        case 'footstep':
          // Heavy monster stomp on temple stone + subtle grit
          this._tone(64 * jit, 26, 0.14, 0.14 * p, 'sine', 0, dest);
          this._noise(260 * jit, 0.11, 0.12 * p, 'lowpass', 0.9, 0, 90, 'brown', dest);
          break;
        case 'hurt':
          // Visceral player impact thud + sharp breath shock
          this._tone(92, 28, 0.28, 0.28, 'sine', 0, dest);
          this._noise(360, 0.24, 0.24, 'lowpass', 0.75, 0, 80, 'brown', dest, true);
          break;
        case 'reload':
          // Realistic wooden arrows clacking inside leather quiver (3 staggered wood clicks)
          this._noise(1850, 0.05, 0.09, 'bandpass', 3.8, 0, 950, 'white', dest);
          this._noise(2250, 0.055, 0.10, 'bandpass', 4.2, 0.11, 1100, 'white', dest);
          this._noise(1650, 0.06, 0.095, 'bandpass', 3.4, 0.23, 820, 'white', dest);
          break;
        case 'dhyana_on':
          // Cinematic time-dilation bass drop + deep temple bowl hum
          this._tone(180, 38, 0.45, 0.24, 'sine', 0, dest, true);
          this._noise(520, 0.38, 0.14, 'lowpass', 1.1, 0, 75, 'brown', dest, true);
          this._metalClash(256, [1.0, 2.756], 0.72, 0.055, dest, 0.65);
          break;
        case 'dhyana_off':
          // Crisp time-resume air rush
          this._noise(180, 0.22, 0.14, 'bandpass', 1.2, 0, 1400, 'white', dest);
          this._tone(65, 190, 0.18, 0.10, 'sine', 0, dest);
          break;
        case 'combo_blast':
          // Massive Mahabharat Elemental Combo detonation
          this._noise(280, 1.15, 0.38, 'lowpass', 0.55, 0, 44, 'brown', dest, true);
          this._noise(2200, 0.65, 0.24, 'bandpass', 0.9, 0.02, 420, 'crackle', dest, true);
          this._tone(105, 24, 0.62, 0.28, 'sine', 0, dest, true);
          this._metalClash(330, [1.0, 2.0, 2.76], 0.85, 0.09, dest, 0.65);
          break;
        case 'boon_pick':
          // Sacred temple bronze bell blessing resonance
          this._metalClash(396, [1.0, 1.5, 2.0, 2.756], 0.95, 0.085, dest, 0.7);
          this._metalClash(528, [1.0, 2.0], 0.85, 0.06, dest, 0.7);
          break;
        default:
          break;
      }
    } catch {}
  }

  // V28 Phase 3: Lightweight procedural temple war-drum pulse (Mridangam/Taiko cadence).
  // Scales intensity from normal waves (1) to Boss waves (2) and drops to a deep heartbeat in slow-mo.
  stepBattlePulse(dt, intensity = 0, slowMo = false) {
    if (!this.enabled || !this.ctx || intensity <= 0 || !Number.isFinite(dt) || dt <= 0) {
      this._pulseTimer = 0;
      return false;
    }
    const bpm = slowMo ? 58 : intensity >= 2 ? 128 : 102;
    const stepSec = 60 / (bpm * 2); // eighth-note grid
    this._pulseTimer = (this._pulseTimer || 0) + dt;
    if (this._pulseTimer < stepSec) return false;
    this._pulseTimer -= stepSec;
    this._pulseBeat = ((this._pulseBeat || 0) + 1) % 8;
    const b = this._pulseBeat;
    try {
      if (this.ctx.state === 'suspended') return false;
      if (slowMo) {
        if (b === 0 || b === 2) {
          this._tone(58, 28, 0.22, b === 0 ? 0.14 : 0.09, 'sine', 0);
        }
        return true;
      }
      if (b === 0 || (intensity >= 2 && b === 3) || b === 4) {
        // Deep resonant temple war-drum thump
        const vol = (b === 0 ? 0.11 : 0.075) * (intensity >= 2 ? 1.25 : 0.9);
        this._tone(b === 0 ? 74 : 64, 30, 0.17, vol, 'sine', 0);
        this._noise(220, 0.08, vol * 0.65, 'lowpass', 0.9, 0, 80, 'brown');
      } else if (b === 2 || b === 6 || (intensity >= 2 && b === 7)) {
        // Crisp wooden Mridangam rim accent
        this._noise(1150, 0.045, intensity >= 2 ? 0.055 : 0.038, 'bandpass', 2.4, 0, 520, 'white');
      }
      return true;
    } catch {
      return false;
    }
  }
}
