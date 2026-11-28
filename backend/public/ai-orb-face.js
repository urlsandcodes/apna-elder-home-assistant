/**
 * SmoothUI AI Orb Face (Adapted from smoothui-cli / ai-orb-face)
 * Full WebGL2 lit marble sphere with OkLab color mixing + SVG animated expressive face.
 */

(function () {
  const VERTEX_SHADER = `#version 300 es
  void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const FRAGMENT_SHADER = `#version 300 es
  precision highp float;
  precision highp int;

  uniform vec2  uRes;
  uniform float uPhase;
  uniform vec3  uLab[4];
  uniform float uCount;
  uniform float uScaleN;
  uniform float uFlow;
  uniform float uTurb;
  uniform float uShift;
  uniform float uBalance;
  uniform float uChroma;
  uniform float uContrast;
  uniform float uRim;
  uniform float uSpec;
  uniform float uInner;
  uniform float uShading;
  uniform float uRefract;
  uniform float uIrid;
  uniform float uAberr;
  uniform float uGrain;
  uniform float uSoft;
  uniform float uWobble;
  uniform float uGlow;
  uniform vec3  uLight;

  out vec4 fragColor;

  const float TAU = 6.28318530718;
  const float RAD = 0.86;
  const float RMAX = 1.0 / RAD;

  uint hashU(uint x) {
    x ^= x >> 16; x *= 0x85EBCA6Bu;
    x ^= x >> 13; x *= 0xC2B2AE35u;
    x ^= x >> 16;
    return x;
  }
  uint hashU2(uvec2 p) { return hashU(p.x * 0x9E3779B9u ^ hashU(p.y)); }
  uint hashU3(uvec3 p) { return hashU(p.x * 0x9E3779B9u ^ hashU(p.y) ^ hashU(p.z) * 0x27D4EB2Fu); }
  float rand2(ivec2 p) { return float(hashU2(uvec2(p + 4096)) >> 8) / 16777216.0; }
  float rand3(ivec3 p) { return float(hashU3(uvec3(p + 4096)) >> 8) / 16777216.0; }

  float vnoise(vec2 p) {
    ivec2 i = ivec2(floor(p));
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rand2(i), rand2(i + ivec2(1, 0)), u.x),
               mix(rand2(i + ivec2(0, 1)), rand2(i + ivec2(1, 1)), u.x), u.y);
  }

  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 3; k++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return s / 0.875;
  }

  vec2 flowField(vec2 p) {
    float ang = TAU * vnoise(p + 11.3) + uPhase;
    float mag = 0.35 + 0.65 * vnoise(p + 27.9);
    return vec2(cos(ang), sin(ang)) * mag;
  }

  vec3 iridesce(vec3 lab, float f) {
    float a = uIrid * f * -2.2;
    float c = cos(a), s = sin(a);
    return vec3(lab.x, c * lab.y - s * lab.z, s * lab.y + c * lab.z);
  }

  vec3 labRamp(float x) {
    float xx = clamp(x, 0.0, 1.0) * (uCount - 1.0);
    vec3 c = mix(uLab[0], uLab[1], clamp(xx, 0.0, 1.0));
    c = mix(c, uLab[2], clamp(xx - 1.0, 0.0, 1.0));
    c = mix(c, uLab[3], clamp(xx - 2.0, 0.0, 1.0));
    return c;
  }

  vec3 paletteLab(float t) {
    float x = pow(clamp(0.5 + 0.5 * cos(TAU * t), 0.0, 1.0), uBalance);
    vec3 lab = labRamp(x);
    float ang = TAU * (t * 2.0 + 0.123);
    lab.yz += 0.17 * uChroma * length(lab.yz) * vec2(sin(ang), cos(ang * 1.37 + 1.1));
    float ch = length(lab.yz);
    if (ch > 0.33) { lab.yz *= 0.33 / ch; }
    lab.x = clamp(0.5 + (lab.x - 0.5) * uContrast, 0.0, 1.0);
    return lab;
  }

  vec3 oklabToLinear(vec3 c) {
    float l_ = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
    float m_ = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
    float s_ = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
    vec3 lms = vec3(l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_);
    return mat3( 4.0767416621, -1.2684380046, -0.0041960863,
                -3.3077115913,  2.6097574011, -0.7034186147,
                 0.2309699292, -0.3413193965,  1.7076147010) * lms;
  }

  vec3 linearToSrgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(0.0031308, c));
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
    uv /= RAD;

    float r = length(uv);
    vec3 n = vec3(uv, sqrt(max(0.0, 1.0 - dot(uv, uv))));

    vec2 p = uv * uScaleN;
    vec2 pd = p + uRefract * n.xy;
    vec2 f1 = flowField(pd);
    vec2 f2 = flowField(pd + f1 * uTurb + vec2(5.2, 1.3));
    float t = fbm(pd + f2 * uFlow) + uShift;

    float fres = 1.0 - n.z;
    float fres3 = fres * fres * fres;
    vec3 lab = iridesce(paletteLab(t), fres3);

    vec3 base;
    if (uAberr > 0.0) {
      float d = uAberr * fres * 0.035;
      base = vec3(oklabToLinear(iridesce(paletteLab(t - d), fres3)).r,
                  oklabToLinear(lab).g,
                  oklabToLinear(iridesce(paletteLab(t + d), fres3)).b);
    } else {
      base = oklabToLinear(lab);
    }
    base = max(base, 0.0);

    vec3 L = normalize(uLight);
    vec3 col = mix(base, vec3(clamp(dot(n, L), 0.0, 1.0)), uShading);

    vec2 op = pd + L.xy * 0.45;
    col += uInner * exp(-dot(op, op) * 2.2) * base;

    vec3 half_ = normalize(L + vec3(0.0, 0.0, 1.0));
    col += pow(1.0 - n.z, 8.0) * uRim + pow(max(dot(n, half_), 0.0), 24.3) * uSpec;

    vec3 lit = linearToSrgb(col);
    vec3 flat_ = linearToSrgb(base);

    float w = max(uSoft, 1.5 * fwidth(r));
    float body = 1.0 - smoothstep(1.0 - w, 1.0, r);

    float glowF = uGlow * exp(-max(r - 1.0, 0.0) * 20.0);
    glowF *= 1.0 - smoothstep(0.45, 1.0, (r - 1.0) / (RMAX - 1.0));
    float alpha = clamp(body + glowF * (1.0 - body), 0.0, 1.0);

    vec3 outCol = mix(flat_, lit, body);
    int frame = int(uPhase / TAU * 24.0);
    outCol += (rand3(ivec3(ivec2(gl_FragCoord.xy), frame)) - 0.5) * (uGrain * 0.1 + 1.0 / 255.0);

    outCol = clamp(outCol, 0.0, 1.0);
    fragColor = vec4(outCol * alpha, alpha);
  }`;

  // CSS Color to OkLab Converter
  function cssToOklab(input) {
    const probe = document.createElement("span");
    probe.style.color = input;
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();

    const surface = document.createElement("canvas");
    surface.width = 1;
    surface.height = 1;
    const ctx = surface.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [1, 0, 0];
    ctx.fillStyle = resolved;
    ctx.fillRect(0, 0, 1, 1);
    const [r8, g8, b8] = ctx.getImageData(0, 0, 1, 1).data;

    const [r, g, b] = [r8, g8, b8].map((channel) => {
      const u = channel / 255;
      return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
    });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("Shader compile error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  // Expression presets (mirroring SmoothUI)
  const EXPRESSIONS = {
    neutral: {
      left: { w: 1, h: 1, rotate: 0, dy: 0 },
      right: { w: 1, h: 1, rotate: 0, dy: 0 },
      mouth: false,
    },
    alert: {
      left: { w: 1.05, h: 1.22, rotate: 0, dy: -1 },
      right: { w: 1.05, h: 1.22, rotate: 0, dy: -1 },
      mouth: false,
    },
    focused: {
      left: { w: 1.05, h: 0.52, rotate: 0, dy: 0 },
      right: { w: 1.05, h: 0.52, rotate: 0, dy: 0 },
      mouth: false,
    },
    content: {
      left: { w: 1.25, h: 0.16, rotate: 0, dy: 2 },
      right: { w: 1.25, h: 0.16, rotate: 0, dy: 2 },
      mouth: true,
    },
    error: {
      left: { w: 1, h: 0.85, rotate: 18, dy: 0 },
      right: { w: 1, h: 0.85, rotate: -18, dy: 0 },
      mouth: false,
    },
  };

  class AIOrbFaceController {
    constructor() {
      this.state = "idle"; // idle, listening, thinking, speaking, error
      this.currentGaze = { x: 0, y: 0 };
      this.targetGaze = { x: 0, y: 0 };
      this.eyeScaleY = 1.0;
      this.isBlinking = false;
      this.blinkTimer = null;
      this.phase = 0;
      this.speed = 1.0;
      this.bobOffset = 0;

      // Warm Golden Yellow color palette configuration
      this.colors = ["#fbbf24", "#f59e0b", "#fde047", "#fffbeb"];
      this.gl = null;
      this.program = null;
      this.u = {};

      this.init();
    }

    init() {
      this.canvas = document.getElementById("orb-canvas");
      this.leftEye = document.getElementById("left-eye");
      this.rightEye = document.getElementById("right-eye");
      this.mouthArc = document.getElementById("mouth-arc");
      this.wrapper = document.getElementById("ai-orb-wrapper");
      this.ambientGlow = document.getElementById("orb-ambient-glow");

      if (this.canvas) {
        this.initWebGL();
      }

      this.bindEvents();
      this.scheduleNextBlink();
      this.startRenderLoop();
    }

    initWebGL() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        powerPreference: "low-power",
        premultipliedAlpha: true,
      });

      if (!gl) {
        console.warn("WebGL2 not available, using CSS gradient fallback.");
        return;
      }
      this.gl = gl;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      const program = gl.createProgram();

      if (!vs || !fs || !program) return;

      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn("WebGL program link error:", gl.getProgramInfoLog(program));
        return;
      }

      gl.useProgram(program);
      this.program = program;

      const at = (name) => gl.getUniformLocation(program, name);
      this.u = {
        aberr: at("uAberr"),
        balance: at("uBalance"),
        scaleN: at("uScaleN"),
        chroma: at("uChroma"),
        contrast: at("uContrast"),
        count: at("uCount"),
        flow: at("uFlow"),
        glow: at("uGlow"),
        grain: at("uGrain"),
        inner: at("uInner"),
        irid: at("uIrid"),
        lab: at("uLab"),
        light: at("uLight"),
        phase: at("uPhase"),
        refract: at("uRefract"),
        res: at("uRes"),
        rim: at("uRim"),
        shading: at("uShading"),
        shift: at("uShift"),
        soft: at("uSoft"),
        spec: at("uSpec"),
        turb: at("uTurb"),
        wobble: at("uWobble"),
      };

      this.updateUniforms();
    }

    updateUniforms() {
      if (!this.gl || !this.program) return;
      const gl = this.gl;
      const u = this.u;

      gl.uniform1f(u.aberr, 0.8);
      gl.uniform1f(u.balance, 0.5);
      gl.uniform1f(u.scaleN, 3.0);
      gl.uniform1f(u.chroma, 1.0);
      gl.uniform1f(u.contrast, 1.0);
      gl.uniform1f(u.flow, 0.65);
      gl.uniform1f(u.glow, 0.1);
      gl.uniform1f(u.grain, 0.4);
      gl.uniform1f(u.inner, 0.38);
      gl.uniform1f(u.irid, 0.15);
      gl.uniform3f(u.light, -0.6, -1.0, 0.65);
      gl.uniform1f(u.refract, 0.25);
      gl.uniform1f(u.rim, 1.3);
      gl.uniform1f(u.shading, 0.05);
      gl.uniform1f(u.shift, 0.23);
      gl.uniform1f(u.soft, 0.005);
      gl.uniform1f(u.spec, 0.25);
      gl.uniform1f(u.turb, 0.42);
      gl.uniform1f(u.wobble, 0.0);

      const lab = new Float32Array(4 * 3);
      for (let i = 0; i < 4; i++) {
        const [x, y, z] = cssToOklab(this.colors[Math.min(i, this.colors.length - 1)]);
        lab[i * 3] = x;
        lab[i * 3 + 1] = y;
        lab[i * 3 + 2] = z;
      }
      gl.uniform1f(u.count, this.colors.length);
      gl.uniform3fv(u.lab, lab);
    }

    bindEvents() {
      // Interactive gaze: eyes follow user's cursor pointer with spring physics
      window.addEventListener("mousemove", (e) => {
        if (this.state === "thinking") return; // during thinking, eyes look away
        if (!this.wrapper) return;

        const rect = this.wrapper.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = e.clientX - centerX;
        const dy = e.clientY - centerY;
        const dist = Math.hypot(dx, dy);

        const GAZE_RANGE = 5.2; // max deflection in viewBox units
        const GAZE_FALLOFF = 220;
        const amount = Math.min(GAZE_RANGE, (dist / GAZE_FALLOFF) * GAZE_RANGE);

        if (dist > 1) {
          this.targetGaze.x = (dx / dist) * amount;
          this.targetGaze.y = (dy / dist) * amount;
        } else {
          this.targetGaze.x = 0;
          this.targetGaze.y = 0;
        }
      });
    }

    scheduleNextBlink() {
      const minMs = 3200;
      const extraMs = 2600;
      const delay = minMs + Math.random() * extraMs;

      this.blinkTimer = setTimeout(() => {
        this.triggerBlink(() => {
          // 25% chance of double-blink
          if (Math.random() < 0.25) {
            setTimeout(() => this.triggerBlink(() => this.scheduleNextBlink()), 120);
          } else {
            this.scheduleNextBlink();
          }
        });
      }, delay);
    }

    triggerBlink(onComplete) {
      if (this.state === "speaking") {
        if (onComplete) onComplete();
        return; // eyes already content/closed
      }

      this.isBlinking = true;
      const startTime = performance.now();
      const closeDuration = 70;
      const openDuration = 140;

      const animateLid = (now) => {
        const elapsed = now - startTime;
        if (elapsed < closeDuration) {
          const t = elapsed / closeDuration;
          this.eyeScaleY = 1.0 - t * 0.92; // squash down to 0.08
          requestAnimationFrame(animateLid);
        } else if (elapsed < closeDuration + openDuration) {
          const t = (elapsed - closeDuration) / openDuration;
          this.eyeScaleY = 0.08 + t * 0.92;
          requestAnimationFrame(animateLid);
        } else {
          this.eyeScaleY = 1.0;
          this.isBlinking = false;
          if (onComplete) onComplete();
        }
      };
      requestAnimationFrame(animateLid);
    }

    setState(newState) {
      this.state = newState;

      // Adjust animation speed and colors according to state
      if (newState === "idle") {
        this.speed = 1.0;
        this.targetGaze = { x: 0, y: 0 };
        if (this.ambientGlow) {
          this.ambientGlow.style.background = "radial-gradient(circle, #fbbf24 0%, #f59e0b 45%, #fde047 75%, transparent 100%)";
          this.ambientGlow.style.opacity = "0.45";
        }
      } else if (newState === "listening") {
        this.speed = 1.6;
        if (this.ambientGlow) {
          this.ambientGlow.style.background = "radial-gradient(circle, #34d399 0%, #fbbf24 45%, #f59e0b 75%, transparent 100%)";
          this.ambientGlow.style.opacity = "0.7";
        }
      } else if (newState === "thinking") {
        this.speed = 3.2; // Fast flow while thinking
        // Thinking saccade: glance up and to the side
        this.targetGaze = { x: -3.2, y: -4.2 };
        if (this.ambientGlow) {
          this.ambientGlow.style.background = "radial-gradient(circle, #f59e0b 0%, #fbbf24 45%, #ea580c 75%, transparent 100%)";
          this.ambientGlow.style.opacity = "0.8";
        }
      } else if (newState === "speaking") {
        this.speed = 2.0;
        this.targetGaze = { x: 0, y: 0 };
        if (this.ambientGlow) {
          this.ambientGlow.style.background = "radial-gradient(circle, #fde047 0%, #fbbf24 45%, #34d399 75%, transparent 100%)";
          this.ambientGlow.style.opacity = "0.7";
        }
      }
    }

    startRenderLoop() {
      let lastTime = performance.now();

      const render = (time) => {
        const dt = Math.min((time - lastTime) / 1000, 0.1);
        lastTime = time;

        // Advance WebGL phase
        this.phase += dt * (Math.PI * 2 / 7.0) * this.speed;

        // Smooth spring gaze tracking
        this.currentGaze.x += (this.targetGaze.x - this.currentGaze.x) * 0.14;
        this.currentGaze.y += (this.targetGaze.y - this.currentGaze.y) * 0.14;

        // Voice bobbing during speaking
        if (this.state === "speaking") {
          this.bobOffset = Math.sin(time * 0.008) * 2.5;
        } else {
          this.bobOffset += (0 - this.bobOffset) * 0.1;
        }

        // Render WebGL frame
        if (this.gl && this.program) {
          const gl = this.gl;
          const rect = this.canvas.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const w = Math.round(rect.width * dpr);
          const h = Math.round(rect.height * dpr);

          if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
          }

          gl.viewport(0, 0, w, h);
          gl.uniform2f(this.u.res, w, h);
          gl.uniform1f(this.u.phase, this.phase);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // Render Face Elements
        this.renderFace();

        requestAnimationFrame(render);
      };

      requestAnimationFrame(render);
    }

    renderFace() {
      if (!this.leftEye || !this.rightEye) return;

      let exprKey = "neutral";
      if (this.state === "listening") exprKey = "alert";
      else if (this.state === "thinking") exprKey = "focused";
      else if (this.state === "speaking") exprKey = "content";
      else if (this.state === "error") exprKey = "error";

      const expr = EXPRESSIONS[exprKey];
      const BASE_W = 11;
      const BASE_H = 26;

      const leftW = BASE_W * expr.left.w;
      const leftH = BASE_H * expr.left.h * this.eyeScaleY;
      const leftX = 34 - leftW / 2 + this.currentGaze.x;
      const leftY = 44 - leftH / 2 + (expr.left.dy || 0) + this.currentGaze.y + this.bobOffset;

      const rightW = BASE_W * expr.right.w;
      const rightH = BASE_H * expr.right.h * this.eyeScaleY;
      const rightX = 66 - rightW / 2 + this.currentGaze.x;
      const rightY = 44 - rightH / 2 + (expr.right.dy || 0) + this.currentGaze.y + this.bobOffset;

      // Update Left Eye
      this.leftEye.setAttribute("x", leftX.toFixed(2));
      this.leftEye.setAttribute("y", leftY.toFixed(2));
      this.leftEye.setAttribute("width", Math.max(leftW, 0.5).toFixed(2));
      this.leftEye.setAttribute("height", Math.max(leftH, 0.5).toFixed(2));
      this.leftEye.setAttribute("rx", Math.min(5.5 * expr.left.w, Math.max(leftH, 0.5) / 2).toFixed(2));

      // Update Right Eye
      this.rightEye.setAttribute("x", rightX.toFixed(2));
      this.rightEye.setAttribute("y", rightY.toFixed(2));
      this.rightEye.setAttribute("width", Math.max(rightW, 0.5).toFixed(2));
      this.rightEye.setAttribute("height", Math.max(rightH, 0.5).toFixed(2));
      this.rightEye.setAttribute("rx", Math.min(5.5 * expr.right.w, Math.max(rightH, 0.5) / 2).toFixed(2));

      // Update Mouth
      if (this.mouthArc) {
        if (expr.mouth) {
          this.mouthArc.classList.remove("opacity-0");
          this.mouthArc.setAttribute("transform", `translate(0, ${this.bobOffset.toFixed(2)})`);
        } else {
          this.mouthArc.classList.add("opacity-0");
        }
      }
    }
  }

  // Export singleton controller
  window.addEventListener("DOMContentLoaded", () => {
    window.aiOrbFace = new AIOrbFaceController();
  });
})();
