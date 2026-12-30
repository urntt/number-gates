export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private mood: 'menu' | 'fight' | 'boss' = 'menu';
  private hitFlip = 0;
  sfx = true;
  music = true;

  setMood(mood: 'menu' | 'fight' | 'boss'): void {
    if (this.mood === mood) return;
    this.mood = mood;
    if (this.musicTimer !== null) {
      this.stopMusic();
      this.startMusic();
    }
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 12;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.92;
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.78;
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.96;
      this.musicBus.connect(compressor);
      this.sfxBus.connect(compressor);
      compressor.connect(this.master);
      this.master.connect(this.ctx.destination);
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
    const pace = this.mood === 'boss' ? 210 : this.mood === 'fight' ? 240 : 320;
    this.musicTimer = window.setInterval(() => this.tickMusic(), pace);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  click(): void {
    this.tone(620, 0.06, 'triangle', 0.07);
  }

  buy(): void {
    this.tone(523, 0.08, 'sine', 0.07);
    this.tone(784, 0.12, 'triangle', 0.06, 0.07);
  }

  shoot(weapon = 'rifle'): void {
    if (weapon === 'mg') {
      this.tone(640, 0.025, 'triangle', 0.034);
      return;
    }
    if (weapon === 'pierce') {
      this.tone(880, 0.05, 'sine', 0.042);
      return;
    }
    if (weapon === 'blast') {
      this.tone(160, 0.08, 'sine', 0.062);
      return;
    }
    if (weapon === 'spread') {
      this.tone(520, 0.035, 'triangle', 0.038);
      this.tone(660, 0.035, 'triangle', 0.03, 0.02);
      return;
    }
    this.tone(560, 0.04, 'triangle', 0.062);
  }

  hit(): void {
    this.hitFlip = (this.hitFlip + 1) % 3;
    const freq = this.hitFlip === 0 ? 220 : this.hitFlip === 1 ? 260 : 196;
    this.tone(freq, 0.05, 'triangle', 0.04);
  }

  gate(kind = 'add'): void {
    if (kind === 'mul') {
      this.tone(392, 0.08, 'sine', 0.07);
      this.tone(587, 0.1, 'triangle', 0.06, 0.06);
      this.tone(784, 0.12, 'sine', 0.052, 0.12);
      return;
    }
    if (kind === 'atk' || kind === 'rate' || kind === 'weapon') {
      this.tone(440, 0.08, 'triangle', 0.06);
      this.tone(659, 0.12, 'sine', 0.052, 0.07);
      return;
    }
    if (kind === 'sub' || kind === 'div') {
      this.tone(196, 0.1, 'triangle', 0.055);
      this.tone(147, 0.12, 'sine', 0.046, 0.06);
      return;
    }
    this.tone(523, 0.08, 'sine', 0.062);
    this.tone(659, 0.1, 'triangle', 0.052, 0.06);
  }

  coin(): void {
    this.tone(880, 0.06, 'sine', 0.055);
    this.tone(1174, 0.08, 'sine', 0.046, 0.05);
  }

  merge(): void {
    this.tone(330, 0.08, 'triangle', 0.055);
    this.tone(494, 0.1, 'sine', 0.05, 0.06);
  }

  explode(): void {
    this.tone(140, 0.14, 'sine', 0.07);
    this.tone(90, 0.16, 'triangle', 0.048, 0.03);
  }

  shield(): void {
    this.tone(740, 0.08, 'sine', 0.055);
    this.tone(988, 0.1, 'triangle', 0.046, 0.05);
  }

  win(): void {
    this.tone(523, 0.12, 'sine', 0.07);
    this.tone(659, 0.12, 'sine', 0.066, 0.12);
    this.tone(784, 0.2, 'triangle', 0.062, 0.24);
  }

  lose(): void {
    this.tone(247, 0.16, 'triangle', 0.062);
    this.tone(185, 0.22, 'sine', 0.054, 0.14);
  }

  private tickMusic(): void {
    if (!this.music || !this.ctx) return;
    const scales = {
      menu: [262, 330, 392, 330, 294, 349, 392, 440],
      fight: [294, 349, 392, 440, 392, 349, 330, 294],
      boss: [196, 233, 262, 220, 196, 175, 196, 165],
    };
    const scale = scales[this.mood];
    const note = scale[this.musicStep % scale.length] ?? 262;
    const low = this.mood === 'boss' ? 98 : this.mood === 'fight' ? 110 : 131;
    this.tone(note, 0.28, 'sine', this.mood === 'menu' ? 0.048 : 0.054, 0, 'music');
    if (this.musicStep % 2 === 0) this.tone(low, 0.36, 'sine', 0.05, 0, 'music');
    if (this.mood === 'boss' && this.musicStep % 4 === 0) this.tone(note * 0.5, 0.22, 'triangle', 0.032, 0.02, 'music');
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
    if (!this.ctx || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(channel === 'music' ? this.musicBus : this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
}
