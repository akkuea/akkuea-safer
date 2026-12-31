import type { Noises } from './tower.ts';

type Filter = 'lowpass' | 'highpass' | 'bandpass';

/** What the tower sounds like, made here from tones and noise. Silent until somebody asks for it. */
class Sound implements Noises {
  isOn = false;
  #context: AudioContext | undefined;
  #out: AudioNode | undefined;
  #noise: AudioBuffer | undefined;

  /** Browsers allow sound only after a press, so this has to come from one. */
  toggle(): void {
    this.isOn = !this.isOn;
    if (!this.#context) {
      const context = new AudioContext();
      const squash = context.createDynamicsCompressor();
      const out = context.createGain();
      out.gain.value = 0.7;
      out.connect(squash).connect(context.destination);
      const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.#context = context;
      this.#out = out;
      this.#noise = noise;
    }
    void this.#context.resume();
    this.#tone(90, 45, 0.3, 0.5);
  }

  thud(loudness: number): void {
    this.#tone(105, 38, 0.28, 0.75 * loudness);
    this.#hiss('lowpass', 900, 150, 0.12, 0.5 * loudness);
  }
  crack(): void {
    this.#hiss('highpass', 1400, 500, 0.09, 0.35);
    this.#hiss('lowpass', 1500, 120, 0.4, 0.7);
    this.#tone(72, 30, 0.4, 0.7);
  }
  brick(step: number): void {
    // Each layer a tone higher than the one under it.
    const pitch = 2 ** (Math.max(0, step) / 6);
    this.#tone(110 * pitch, 100 * pitch, 0.16, 0.4, 'triangle');
    this.#hiss('lowpass', 700, 200, 0.07, 0.4);
  }
  zip(): void {
    this.#hiss('bandpass', 500, 3800, 0.22, 0.7);
  }
  twang(): void {
    this.#tone(98, 196, 0.1, 0.5, 'triangle');
    this.#tone(196, 190, 0.9, 0.35, 'triangle', 0.08);
    this.#tone(294, 288, 0.7, 0.2, 'triangle', 0.08);
  }
  splash(): void {
    this.#hiss('lowpass', 2600, 160, 1.6, 1);
    this.#tone(62, 24, 1.5, 0.8);
  }

  #tone(
    from: number,
    to: number,
    seconds: number,
    loudness: number,
    type: OscillatorType = 'sine',
    wait = 0,
  ): void {
    if (!this.isOn || !this.#context || !this.#out) return;
    const start = this.#context.currentTime + wait;
    const source = this.#context.createOscillator();
    const volume = this.#context.createGain();
    source.type = type;
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + seconds);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(loudness, start + 0.006);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(volume).connect(this.#out);
    source.start(start);
    source.stop(start + seconds);
  }

  #hiss(type: Filter, from: number, to: number, seconds: number, loudness: number): void {
    if (!this.isOn || !this.#context || !this.#out || !this.#noise) return;
    const start = this.#context.currentTime;
    const source = this.#context.createBufferSource();
    const filter = this.#context.createBiquadFilter();
    const volume = this.#context.createGain();
    source.buffer = this.#noise;
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
    volume.gain.setValueAtTime(loudness, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(volume).connect(this.#out);
    source.start(start, Math.random());
    source.stop(start + seconds);
  }
}

/** One for the whole visit, so that it stays on from one page to the next. */
export const sound = new Sound();
