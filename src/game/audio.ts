export class GameAudio {
  private ctx: AudioContext | null = null;
  muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  shoot(): void {
    this.blip(740, 0.04, 'square', 0.03);
  }

  hit(): void {
    this.blip(180, 0.06, 'sawtooth', 0.04);
  }

  gate(): void {
    this.blip(520, 0.08, 'triangle', 0.05);
    this.blip(780, 0.1, 'triangle', 0.04, 0.06);
  }

  explode(): void {
    this.blip(90, 0.16, 'sawtooth', 0.06);
  }

  win(): void {
    this.blip(523, 0.1, 'triangle', 0.05);
    this.blip(659, 0.1, 'triangle', 0.05, 0.1);
    this.blip(784, 0.16, 'triangle', 0.05, 0.2);
  }

  lose(): void {
    this.blip(220, 0.18, 'sawtooth', 0.05);
    this.blip(140, 0.22, 'sawtooth', 0.05, 0.12);
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}
