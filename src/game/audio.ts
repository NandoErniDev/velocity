/** Small procedural audio engine: reactor hum, boost noise, impacts, UI blips. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;

  unlock(): void {
    if (this.ctx || !this.enabled) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      this.master = master;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 620;
      filter.Q.value = 5;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      filter.connect(gain).connect(master);
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 70;
      osc.connect(filter);
      const sub = ctx.createOscillator();
      sub.type = "sine";
      sub.frequency.value = 42;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.35;
      sub.connect(subGain).connect(master);
      osc.start();
      sub.start();
      this.engineOsc = osc;
      this.engineSub = sub;
      this.engineGain = gain;
      this.filter = filter;

      const len = Math.floor(ctx.sampleRate * 0.6);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    } catch {
      this.ctx = null;
    }
  }

  resume(): void {
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.7 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setEngine(ratio: number, boost: number): void {
    if (!this.ctx || !this.engineOsc || !this.engineSub || !this.engineGain || !this.filter) return;
    const t = this.ctx.currentTime;
    const f = 58 + Math.min(1.4, ratio) * 210 + boost * 60;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(f * 0.5, t, 0.1);
    this.filter.frequency.setTargetAtTime(420 + ratio * 1500 + boost * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + Math.min(1, ratio) * 0.1 + boost * 0.05, t, 0.15);
  }

  silenceEngine(): void {
    if (!this.ctx || !this.engineGain) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
  }

  blip(freq: number, duration = 0.09, volume = 0.16, type: OscillatorType = "square"): void {
    if (!this.ctx || !this.master || !this.enabled) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  noise(duration = 0.25, volume = 0.25, cutoff = 900, q = 1.2): void {
    if (!this.ctx || !this.master || !this.noiseBuffer || !this.enabled) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = cutoff;
    filter.Q.value = q;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSub?.stop();
      void this.ctx?.close();
    } catch {
      /* already closed */
    }
    this.ctx = null;
    this.master = null;
  }
}
