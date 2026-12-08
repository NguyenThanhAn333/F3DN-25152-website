import React, { useEffect, useRef } from 'react';

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Exact "Strands" WebGL shader tuned to user's backgrounds.supply/gradient-lab preset:
// 8 Colors: #002e49, #004469, #0075af, #549ed1, #add9fa, #0067f8, #3800ff, #00ffcf
// Params: u_thickness=0.018, u_amplitude=0.18, u_frequency=1.6, u_glow=0.6, u_speed=0.4
// Grade: brightness=1.0, contrast=1.05, saturation=0.95, grain=0.03
const FRAG_SRC = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 getStrandColor(int i) {
  if (i == 0) return vec3(0.000, 0.180, 0.286); // #002e49
  if (i == 1) return vec3(0.000, 0.267, 0.412); // #004469
  if (i == 2) return vec3(0.000, 0.459, 0.686); // #0075af
  if (i == 3) return vec3(0.329, 0.620, 0.820); // #549ed1
  if (i == 4) return vec3(0.678, 0.851, 0.980); // #add9fa
  if (i == 5) return vec3(0.000, 0.404, 0.973); // #0067f8
  if (i == 6) return vec3(0.220, 0.000, 1.000); // #3800ff
  return vec3(0.000, 1.000, 0.812);             // #00ffcf
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Subtle ambient deep Oxford-Navy base gradient
  vec3 baseTop = vec3(0.006, 0.036, 0.095);
  vec3 baseBot = vec3(0.002, 0.020, 0.058);
  vec3 col = mix(baseBot, baseTop, uv.y);

  // Exact Strands preset parameters
  float t = u_time * 0.4;       // u_speed = 0.4
  float freq = 1.6;             // u_frequency = 1.6
  float amp = 0.18;             // u_amplitude = 0.18
  float thickness = 0.018;      // u_thickness = 0.018
  float glowStrength = 0.6;     // u_glow = 0.6

  // Diagonal gentle tilt for dynamic flow across the viewport
  vec2 rp = mat2(0.96, -0.28, 0.28, 0.96) * p;

  vec3 accum = vec3(0.0);

  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float norm = (fi / 7.0) - 0.5; // -0.5 .. +0.5
    float phase = fi * 0.85 + 0.4;

    // Multi-harmonic flowing ribbon curve
    float wave =
      sin(rp.x * freq * (1.0 + 0.14 * sin(fi)) + t * (0.85 + 0.07 * fi) + phase) * amp +
      cos(rp.x * freq * 0.55 - t * (0.55 + 0.05 * fi) + phase * 1.7) * (amp * 0.48) +
      sin(rp.x * freq * 2.1 + t * 0.35 - fi * 1.2) * (amp * 0.16);

    // Spread strands gracefully vertically with subtle breathing
    float centerY = norm * 0.62 + wave;
    float d = abs(rp.y - centerY);

    // Crisp luminous strand core + soft volumetric aura (u_glow = 0.6)
    float core = exp(-pow(d / thickness, 2.0));
    float halo = exp(-d / (thickness * 5.2)) * glowStrength;
    float mist = exp(-d / (thickness * 16.0)) * (glowStrength * 0.22);

    vec3 sc = getStrandColor(i);
    accum += sc * (core * 0.78 + halo * 0.46 + mist * 0.28);
  }

  // Soft tone-mapping so overlapping luminous strands never clip harshly
  vec3 strands = accum / (1.0 + accum * 0.45);
  col += strands * 0.92;

  // Color grading: brightness=1.0, contrast=1.05, saturation=0.95
  col = (col - 0.5) * 1.05 + 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 0.95);

  // Subtle edge vignette for crisp foreground text legibility
  float vig = smoothstep(1.45, 0.28, length(p));
  col *= mix(0.68, 0.96, vig);

  // Subtle film grain (g = 0.03)
  float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 131.0) - 0.5) * 0.03;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const DarkNebulaBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
    if (!gl) return undefined;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return undefined;

    const prog = gl.createProgram();
    if (!prog) return undefined;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return undefined;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');

    gl.useProgram(prog);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const elapsed = (now - start) * 0.001;
      gl.uniform1f(uTime, elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (!reducedMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && !reducedMotion && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(draw);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
      style={{
        zIndex: 0,
        transform: 'translate3d(0, 0, 0)',
        willChange: 'transform',
        contain: 'strict',
        background:
          'radial-gradient(60% 50% at 70% 35%, rgba(0,255,207,0.16), transparent 65%), radial-gradient(65% 55% at 30% 60%, rgba(56,0,255,0.22), transparent 68%), radial-gradient(70% 60% at 50% 50%, rgba(0,117,175,0.34), transparent 72%), #002e49',
      }}
    />
  );
};
