/**
 * ParticlesOrb (Adapted from https://voiceorbs.vercel.app/orbs/particles-orb)
 * 720-particle Fibonacci Sphere on HTML5 2D Canvas with smooth state blending.
 */

(function () {
  const PARTICLE_COUNT = 720;
  const TWO_PI = Math.PI * 2;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const TIME_OFFSET = 1.7;
  const TONE_BUCKETS = 6;
  const ALPHA_BUCKETS = 10;
  const BUCKETS = TONE_BUCKETS * ALPHA_BUCKETS;
  const ANGLE_X = 0.32;

  const STATES = {
    idle: { tempo: 1, spin: 0.16, breathe: 0.05, drift: 1, ripple: 0, swell: 0.04, flow: 0, swirl: 0, pulse: 0, pulseRate: 1, ring: 0, jitter: 0, shake: 0, alpha: 0.85, rest: 0 },
    listening: { tempo: 1, spin: 0.55, breathe: 0.012, drift: 0, ripple: 1, swell: 0.14, flow: 0, swirl: 0, pulse: 0, pulseRate: 1, ring: 0, jitter: 0, shake: 0, alpha: 0.96, rest: 0.65 },
    thinking: { tempo: 1, spin: 0.38, breathe: 0.01, drift: 0, ripple: 0, swell: 0, flow: 0, swirl: 0, pulse: 1, pulseRate: 1, ring: 0, jitter: 0, shake: 0, alpha: 0.88, rest: 0.35 },
    speaking: { tempo: 1, spin: 0.28, breathe: 0.01, drift: 0, ripple: 0, swell: 0.08, flow: 1, swirl: 1, pulse: 0, pulseRate: 1, ring: 0, jitter: 0.6, shake: 0, alpha: 0.98, rest: 0.65 },
    error: { tempo: 1, spin: 0.08, breathe: 0, drift: 0, ripple: 0, swell: 0, flow: 0, swirl: 0, pulse: 0, pulseRate: 1, ring: 0, jitter: 0.7, shake: 1, alpha: 0.85, rest: 0.2 },
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
    ];
  }

  function rgba(rgb, a) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  }

  function buildSphere(count) {
    const sphere = {
      x: new Float32Array(count),
      y: new Float32Array(count),
      z: new Float32Array(count),
      ringFrac: new Float32Array(count),
      seed: new Float32Array(count),
      toneBucket: new Uint8Array(count),
      tone: new Float32Array(count),
    };
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (i / (count - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = GOLDEN_ANGLE * i;
      const tone = (i * 0.5436890126) % 1;
      sphere.x[i] = Math.cos(theta) * radiusAtY;
      sphere.y[i] = y;
      sphere.z[i] = Math.sin(theta) * radiusAtY;
      sphere.ringFrac[i] = (i * 0.61803398875) % 1;
      sphere.seed[i] = ((i * 0.7548776662) % 1) * TWO_PI;
      sphere.tone[i] = tone;
      sphere.toneBucket[i] = Math.min(TONE_BUCKETS - 1, Math.floor(tone * TONE_BUCKETS));
    }
    return sphere;
  }

  const SPHERE = buildSphere(PARTICLE_COUNT);

  class ParticlesOrbController {
    constructor() {
      this.state = 'idle';
      this.weights = { idle: 1, listening: 0, thinking: 0, speaking: 0, error: 0 };
      this.colorFrom = '#f59e0b'; // Rich Golden Amber
      this.colorTo = '#b45309';   // Deep Warm Gold
      this.phase = 0;
      this.clock = 0;
      this.pulseClock = 0;
      this.angleY = 0;
      this.ringPhase = 0;
      this.level = 0;

      this.canvas = document.getElementById('orb-canvas');
      if (this.canvas) {
        this.init();
      }
    }

    init() {
      this.ctx = this.canvas.getContext('2d');
      if (!this.ctx) return;

      const n = PARTICLE_COUNT;
      this.px = new Float32Array(n);
      this.py = new Float32Array(n);
      this.pr = new Float32Array(n);
      this.bucketOf = new Uint8Array(n);
      this.order = new Uint16Array(n);
      this.counts = new Uint16Array(BUCKETS);
      this.starts = new Uint16Array(BUCKETS);

      this.toneStyles = new Array(TONE_BUCKETS);
      const fromRgb = hexToRgb(this.colorFrom);
      const toRgb = hexToRgb(this.colorTo);
      for (let b = 0; b < TONE_BUCKETS; b += 1) {
        this.toneStyles[b] = rgba(mixRgb(fromRgb, toRgb, (b + 0.5) / TONE_BUCKETS), 1);
      }

      this.startLoop();
    }

    setState(newState) {
      if (STATES[newState]) {
        this.state = newState;
      } else {
        this.state = 'idle';
      }
    }

    blendStateParams() {
      const w = this.weights;
      const keys = Object.keys(STATES.idle);
      const blended = {};
      for (const k of keys) {
        let sum = 0;
        for (const s of Object.keys(w)) {
          sum += (STATES[s] ? STATES[s][k] : 0) * w[s];
        }
        blended[k] = sum;
      }
      return blended;
    }

    startLoop() {
      let lastTime = performance.now();

      const render = (now) => {
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        // Smoothly interpolate state weights
        const lerpRate = Math.min(1, dt * 6);
        for (const s of Object.keys(this.weights)) {
          const target = s === this.state ? 1 : 0;
          this.weights[s] += (target - this.weights[s]) * lerpRate;
        }

        const p = this.blendStateParams();
        const dPhase = dt;
        this.phase += dPhase;

        // Simulated audio reactivity during speaking / listening
        const targetLevel = (this.state === 'speaking' || this.state === 'listening')
          ? p.rest * (0.6 + 0.4 * Math.sin(now * 0.012))
          : p.rest;
        this.level += (targetLevel - this.level) * Math.min(1, dt * 8);

        this.clock += dPhase * p.tempo;
        this.pulseClock += dPhase * p.tempo * p.pulseRate;
        this.angleY += dPhase * p.spin * (1 + p.ripple * this.level * 1.8);
        this.ringPhase = (this.ringPhase + dPhase * 0.7) % TWO_PI;

        this.draw(p);
        requestAnimationFrame(render);
      };

      requestAnimationFrame(render);
    }

    draw(p) {
      const rect = this.canvas.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      if (size <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(size * dpr);
      const targetH = Math.round(size * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }

      const ctx = this.ctx;
      const center = size / 2;
      const smallness = Math.min(1, size / 140);
      const dotScale = 0.65 + 0.45 * smallness;
      const alphaScale = Math.max(0.6, smallness * smallness);
      const baseRadius = center * 0.72;

      const t = this.clock + TIME_OFFSET;
      const pt = this.pulseClock + TIME_OFFSET;
      const level = this.level;

      const beat = Math.sin(pt * 2.6) * 0.5 + 0.5;
      const beatSharp = beat * beat * beat;
      const breathe = p.breathe * Math.sin(t * 1.1);
      const conv = p.pulse * (0.06 + 0.12 * beatSharp);
      const radius = baseRadius * (1 + breathe + level * p.swell - conv);

      const shakeAmp = p.shake * radius * 0.05;
      const shakeX = shakeAmp * (Math.sin(t * 26) + 0.5 * Math.sin(t * 15.7));
      const shakeY = shakeAmp * (Math.cos(t * 22.5) + 0.5 * Math.sin(t * 13.1));

      const driftAmp = p.drift * radius * 0.055;
      const jitterAmp = p.jitter * radius * (0.012 + level * 0.07);
      const rippleAmp = p.ripple * (0.04 + level * 0.22);
      const pulseAmp = p.pulse * 0.16 * (0.4 + 0.6 * beat);
      const flowAmp = p.flow * (0.18 + level * 0.4);
      const swirlAmp = p.swirl * (0.35 + level * 0.9);
      const ringW = clamp01(p.ring);
      const ringBreath = 1 + p.pulse * 0.4 * Math.sin(pt * 2.6);

      const cosX = Math.cos(ANGLE_X);
      const sinX = Math.sin(ANGLE_X);
      const n = PARTICLE_COUNT;
      this.counts.fill(0);

      for (let i = 0; i < n; i += 1) {
        const sx = SPHERE.x[i];
        const sy = SPHERE.y[i];
        const sz = SPHERE.z[i];
        const seed = SPHERE.seed[i];
        const ringFrac = SPHERE.ringFrac[i];

        const twist = swirlAmp > 0.002 ? this.angleY + swirlAmp * Math.sin(sy * 2.4 + t * 1.6) : this.angleY;
        const cy = Math.cos(twist);
        const sny = Math.sin(twist);
        const x1 = sx * cy - sz * sny;
        const z1 = sx * sny + sz * cy;
        const y1 = sy * cosX - z1 * sinX;
        const z2 = sy * sinX + z1 * cosX;

        const depth = (z2 + 1) / 2;
        const perspective = 0.65 + depth * 0.45;

        let pointRadius = radius;
        if (rippleAmp > 0.002) {
          pointRadius *= 1 + rippleAmp * (0.5 + 0.5 * Math.sin(sy * 4.5 - t * 6.5));
        }
        if (pulseAmp > 0.002) {
          pointRadius *= 1 - pulseAmp * (0.5 + 0.5 * Math.sin(ringFrac * TWO_PI + pt * 3.1));
        }
        if (flowAmp > 0.002) {
          const stream = 0.5 + 0.5 * Math.sin(seed * 3 - t * 3.4);
          pointRadius *= 1 - flowAmp * stream * stream;
        }

        let ox = shakeX;
        let oy = shakeY;
        if (driftAmp > 0.01) {
          ox += driftAmp * (Math.sin(t * 0.55 + seed * 3.7) + 0.5 * Math.sin(t * 1.3 + seed * 1.3));
          oy += driftAmp * (Math.cos(t * 0.62 + seed * 2.9) + 0.5 * Math.sin(t * 1.05 + seed * 5.1));
        }
        if (jitterAmp > 0.01) {
          ox += jitterAmp * Math.sin(t * 14 + seed * 9.3);
          oy += jitterAmp * Math.cos(t * 17 + seed * 6.1);
        }

        let screenX = center + x1 * pointRadius * perspective + ox;
        let screenY = center + y1 * pointRadius * perspective + oy;
        let alpha = 0.18 + depth * depth * 0.78;
        let dot = 0.7 + depth * 1.5;

        if (ringW > 0.004) {
          const tone = SPHERE.tone[i];
          const ringAngle = (i / n) * TWO_PI + this.ringPhase + 0.05 * Math.sin(t * 1.3 + seed);
          const ringR = center * (0.58 + 0.13 * ringFrac) * (1 + 0.05 * Math.sin(t + seed * 1.7)) * ringBreath;
          const circleX = center + Math.cos(ringAngle) * ringR;
          const circleY = center + Math.sin(ringAngle) * ringR;
          screenX += (circleX - screenX) * ringW;
          screenY += (circleY - screenY) * ringW;
          alpha += (0.35 + tone * 0.5 - alpha) * ringW;
          dot += (0.75 + tone * 0.9 - dot) * ringW;
        }

        this.px[i] = screenX;
        this.py[i] = screenY;
        this.pr[i] = dot * dotScale;
        alpha *= alphaScale;
        const ab = Math.min(ALPHA_BUCKETS - 1, Math.floor(alpha * ALPHA_BUCKETS));
        const b = SPHERE.toneBucket[i] * ALPHA_BUCKETS + ab;
        this.bucketOf[i] = b;
        this.counts[b] += 1;
      }

      let acc = 0;
      for (let b = 0; b < BUCKETS; b += 1) {
        this.starts[b] = acc;
        acc += this.counts[b];
      }
      for (let i = 0; i < n; i += 1) {
        const b = this.bucketOf[i];
        this.order[this.starts[b]] = i;
        this.starts[b] += 1;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.globalCompositeOperation = 'source-over';

      let cursor = 0;
      for (let b = 0; b < BUCKETS; b += 1) {
        const count = this.counts[b];
        if (count === 0) continue;
        const ab = b % ALPHA_BUCKETS;
        ctx.globalAlpha = clamp01(((ab + 0.5) / ALPHA_BUCKETS) * p.alpha);
        ctx.fillStyle = this.toneStyles[(b - ab) / ALPHA_BUCKETS];
        ctx.beginPath();
        for (let k = cursor; k < cursor + count; k += 1) {
          const i = this.order[k];
          ctx.moveTo(this.px[i] + this.pr[i], this.py[i]);
          ctx.arc(this.px[i], this.py[i], this.pr[i], 0, TWO_PI);
        }
        ctx.fill();
        cursor += count;
      }

      ctx.globalAlpha = 1;
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.aiOrbFace = new ParticlesOrbController();
  });
})();
