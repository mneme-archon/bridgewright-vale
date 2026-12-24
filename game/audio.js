// Nonmusical procedural effects, using the method explicitly requested in
// the brief: WebAudio synthesis. No music, recordings, speech, or requests.
// All sounds are physical gestures: footfall, impact, friction, water, air.
export class AudioControl {
  constructor() {
    this.muted = false;
    this.available = typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
    this.started = false;
    this.context = null;
    this.master = null;
    this.ambient = null;
    this.noise = null;
    this.last = null;
    this.stepAt = 0;
    this.hammerAt = 0;
    this.gullAt = 0;
    this.timer = null;
  }

  start() {
    if (!this.available) return false;
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      return true;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    this.context = new Context();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.28;
    this.master.connect(this.context.destination);
    this.noise = this.makeNoise(3);
    this.ambient = this.makeAmbient();
    this.started = true;
    this.timer = window.setInterval(() => {
      this.observe(window.bridgewright?.state);
    }, 100);
    return true;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.context.currentTime, 0.05);
    }
    return this.muted;
  }

  makeNoise(seconds) {
    const rate = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, Math.floor(rate * seconds), rate);
    const samples = buffer.getChannelData(0);
    let seed = 713;
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      previous = previous * 0.88 + white * 0.12;
      samples[i] = previous;
    }
    return buffer;
  }

  makeAmbient() {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1300;
    const volume = this.context.createGain();
    volume.gain.value = 0.13;
    source.connect(filter);
    filter.connect(volume);
    volume.connect(this.master);
    source.start();
    return { source, filter, volume };
  }

  friction({ duration = 0.15, frequency = 900, gain = 0.4, highpass = false } = {}) {
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = highpass ? 'highpass' : 'lowpass';
    filter.frequency.value = frequency;
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.002, gain), now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(now, Math.random() * 1.8);
    source.stop(now + duration + 0.02);
  }

  impact(frequency, duration, amplitude, type = 'sine', bend = 0.65) {
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * bend, now + duration);
    envelope.gain.setValueAtTime(amplitude, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  footstep(cart = false) {
    this.friction({ duration: cart ? 0.24 : 0.12, frequency: cart ? 470 : 740, gain: 0.48 });
    this.impact(cart ? 75 : 92, 0.09, 0.09, 'sine', 0.55);
  }

  hammer() {
    this.friction({ duration: 0.09, frequency: 2600, gain: 0.6 });
    this.impact(174, 0.13, 0.16, 'triangle', 0.72);
  }

  creak() {
    this.friction({ duration: 0.5, frequency: 330, gain: 0.2 });
    this.impact(137, 0.6, 0.055, 'triangle', 0.53);
  }

  coin() {
    // Simultaneous inharmonic metallic partials describe one coin collision.
    this.impact(1870, 0.22, 0.13, 'sine', 0.98);
    this.impact(2941, 0.13, 0.055, 'sine', 0.99);
  }

  delivery() {
    // A single struck glass resonance, not a melody or musical cue.
    this.impact(1130, 0.85, 0.16, 'sine', 0.99);
    this.impact(2718, 0.32, 0.04, 'sine', 0.99);
    this.friction({ duration: 0.06, frequency: 1800, gain: 0.08, highpass: true });
  }

  bell() {
    // Inharmonic partials decay together as one physical dusk-bell stroke.
    for (const [frequency, decay, amplitude] of [
      [183, 2.6, 0.14],
      [397, 1.8, 0.08],
      [611, 1.1, 0.04],
      [923, 0.8, 0.02],
    ]) {
      this.impact(frequency, decay, amplitude, 'sine', 0.999);
    }
  }

  gull() {
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1350, now);
    oscillator.frequency.linearRampToValueAtTime(1900, now + 0.12);
    oscillator.frequency.exponentialRampToValueAtTime(830, now + 0.6);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.linearRampToValueAtTime(0.035, now + 0.07);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.7);
  }

  observe(state) {
    if (!state || !this.context || state.screen !== 'play' || state.paused) {
      if (this.ambient) this.ambient.volume.gain.setTargetAtTime(0.015, this.context.currentTime, 0.3);
      return;
    }
    const now = this.context.currentTime;
    this.ambient.volume.gain.setTargetAtTime(state.night ? 0.23 : 0.13, now, 1);
    this.ambient.filter.frequency.setTargetAtTime(state.night ? 780 : 1300, now, 1);
    const built = Object.values(state.built).filter((entry) => entry.complete).length;
    if (this.last) {
      if (state.coins > this.last.coins) this.coin();
      if (state.delivered > this.last.delivered || built > this.last.built) this.delivery();
      if (state.night && !this.last.night) this.bell();
    }
    if (state.player.moving && now - this.stepAt > (state.mode === 'cart' ? 0.22 : 0.36)) {
      if (state.mode === 'foot' || state.mode === 'cart') this.footstep(state.mode === 'cart');
      else if (state.mode === 'boat') this.friction({ duration: 0.5, frequency: 1800, gain: 0.18 });
      this.stepAt = now;
    }
    const working = Object.values(state.built).some((entry) => !entry.complete);
    if (working && now - this.hammerAt > 0.8) {
      this.hammer();
      this.hammerAt = now;
    }
    if (now - this.gullAt > 19) {
      if (!state.night) this.gull();
      else if (state.player.moving) this.creak();
      this.gullAt = now;
    }
    this.last = { coins: state.coins, delivered: state.delivered, built, night: state.night };
  }
}
