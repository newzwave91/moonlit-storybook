// 외부 오디오 파일 없이 Web Audio API로 잔잔한 수면 배경음을 실시간 생성합니다.
export class AmbientEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.activeNode = null;
    this.lfo = null;
    this.mode = 'off';
    this.baseVolume = 0.14;
    this.isDucked = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  createNoiseBuffer(type) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'warm') {
      // 부드러운 브라운 노이즈
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    } else {
      // 핑크 노이즈 근사 (빗소리/바람소리 기반)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  setMode(mode) {
    this.mode = mode;
    this.stopSource();
    if (mode === 'off') {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      }
      return;
    }

    this.ensureContext();
    const source = this.ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(mode);
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    if (mode === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.55;
      source.connect(filter);
      filter.connect(this.masterGain);
    } else if (mode === 'wind') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.2;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.lfo = lfo;
      source.connect(filter);
      filter.connect(this.masterGain);
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      source.connect(filter);
      filter.connect(this.masterGain);
    }

    source.start();
    this.activeNode = source;
    this.applyVolume();
  }

  setDucked(ducked) {
    this.isDucked = ducked;
    this.applyVolume();
  }

  applyVolume() {
    if (!this.masterGain || !this.ctx || this.mode === 'off') return;
    // 나레이션이 재생 중일 때는 배경음을 부드럽게 낮춰(더킹) 목소리가 선명하게 들리도록 유지
    const target = this.isDucked ? this.baseVolume * 0.55 : this.baseVolume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  fadeOutAndStop(seconds = 2.0) {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, Math.max(0.2, seconds / 4));
    setTimeout(() => {
      this.stopSource();
      this.mode = 'off';
    }, seconds * 1000);
  }

  stopSource() {
    if (this.activeNode) {
      try { this.activeNode.stop(); } catch {}
      try { this.activeNode.disconnect(); } catch {}
      this.activeNode = null;
    }
    if (this.lfo) {
      try { this.lfo.stop(); } catch {}
      try { this.lfo.disconnect(); } catch {}
      this.lfo = null;
    }
  }
}
