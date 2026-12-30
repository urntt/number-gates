export class GameAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  sfx = true;
  music = true;

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setSfx(on: boolean): void {
    this.sfx = on;
  }

  setMusic(on: boolean): void {
    this.music = on;
    if (on) this.startMusic();
    else this.stopMusic();
  }

  startMusic(): void {
    if (!this.music || this.musicTimer !== null) return;
    this.unlock();
    this.musicTimer = window.setInterval(() => this.tickMusic(), 220);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  click(): void {
    this.tone(640, 0.05, 'triangle', 0.04);
  }

  shoot(): void {
    this.tone(760, 0.03, 'square', 0.02);
    this.tone(180, 0.04, 'triangle', 0.018);
  }

  hit(): void {
    this.tone(190, 0.05, 'sawtooth', 0.035);
  }

  gate(): void {
    this.tone(520, 0.08, 'triangle', 0.05);
    this.tone(780, 0.1, 'triangle', 0.04, 0.05);
  }

  coin(): void {
    this.tone(980, 0.06, 'sine', 0.04);
    this.tone(1320, 0.08, 'sine', 0.03, 0.05);
  }

  merge(): void {
    this.tone(300, 0.08, 'triangle', 0.04);
    this.tone(450, 0.1, 'triangle', 0.04, 0.06);
  }

  explode(): void {
    this.tone(90, 0.16, 'sawtooth', 0.06);
  }

  win(): void {
    this.tone(523, 0.1, 'triangle', 0.05);
    this.tone(659, 0.1, 'triangle', 0.05, 0.1);
    this.tone(784, 0.18, 'triangle', 0.05, 0.2);
  }

  lose(): void {
    this.tone(220, 0.16, 'sawtooth', 0.05);
    this.tone(140, 0.22, 'sawtooth', 0.05, 0.12);
  }

  private tickMusic(): void {
    if (!this.music || !this.ctx) return;
    const scale = [262, 330, 392, 330, 294, 349, 392, 440, 392, 330, 294, 262];
    const bass = [131, 131, 147, 165, 131, 110];
    const note = scale[this.musicStep % scale.length] ?? 262;
    const low = bass[Math.floor(this.musicStep / 2) % bass.length] ?? 131;
    this.tone(note, 0.18, 'triangle', 0.02, 0, 'music');
    if (this.musicStep % 2 === 0) this.tone(low, 0.24, 'sine', 0.028, 0, 'music');
    if (this.musicStep % 4 === 0) this.tone(note * 1.5, 0.12, 'sine', 0.01, 0.02, 'music');
    this.musicStep += 1;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
    channel: 'sfx' | 'music' = 'sfx',
  ): void {
    if (channel === 'sfx' && !this.sfx) return;
    if (channel === 'music' && !this.music) return;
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
