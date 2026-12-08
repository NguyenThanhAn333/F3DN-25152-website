import React, { useEffect, useRef } from 'react';

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Exact Nebula shader tuned to user's backgrounds.supply/gradient-lab preset:
// Colors: #00253b, #035e98, #64a1e2, #bcd8ff
// Offsets: (0.3511, 0.1809), (-0.1618, 0.2813), (-0.3034, -0.0998), (0.1435, -0.2325)
// Params: u_zoom=1.6, u_warp=1.4, u_gasContrast=1.6, u_stars=1.0, u_speed=0.12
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

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float starLayer(vec2 uv, float scale, float density, float t) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  float rnd = hash21(id);
  if (rnd < density) return 0.0;
  vec2 offset = vec2(hash21(id + 13.7) - 0.5, hash21(id + 47.3) - 0.5) * 0.68;
  float d = length(gv - offset);
  float size = mix(0.014, 0.042, fract(rnd * 71.3));
  float star = smoothstep(size, 0.0, d);
  float twinkle = 0.68 + 0.32 * sin(t * (1.8 + fract(rnd * 29.1) * 3.2) + rnd * 62.83);
  return star * star * twinkle;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float t = u_time * 0.12; // u_speed = 0.12
  vec2 q = p * 1.6;        // u_zoom = 1.6

  // Domain-warped nebula gas (u_warp = 1.4)
  vec2 w1 = vec2(
    fbm(q + vec2(t * 0.65, -t * 0.42)),
    fbm(q + vec2(-t * 0.51, t * 0.58) + vec2(5.2, 1.3))
  );
  vec2 w2 = vec2(
    fbm(q + 1.4 * w1 + vec2(1.7, 9.2) + t * 0.35),
    fbm(q + 1.4 * w1 + vec2(8.3, 2.8) - t * 0.28)
  );
  float gas = fbm(q + 1.4 * w2);
  gas = clamp(pow(gas, 1.6) * 1.55, 0.0, 1.0); // u_gasContrast = 1.6

  // Exact 4 palette stops from preset
  vec3 c0 = vec3(0.000, 0.145, 0.231); // #00253b
  vec3 c1 = vec3(0.012, 0.369, 0.596); // #035e98
  vec3 c2 = vec3(0.392, 0.631, 0.886); // #64a1e2
  vec3 c3 = vec3(0.737, 0.847, 1.000); // #bcd8ff

  // Exact 4 control point offsets
  vec2 o0 = vec2( 0.351078,  0.180893);
  vec2 o1 = vec2(-0.161838,  0.281337);
  vec2 o2 = vec2(-0.303380, -0.099838);
  vec2 o3 = vec2( 0.143540, -0.232512);

  vec2 wp = (uv - 0.5) + (w2 - 0.5) * 0.34;
  float d0 = 1.0 / (0.14 + dot(wp - o0, wp - o0) * 3.1);
  float d1 = 1.0 / (0.14 + dot(wp - o1, wp - o1) * 3.1);
  float d2 = 1.0 / (0.16 + dot(wp - o2, wp - o2) * 3.4);
  float d3 = 1.0 / (0.18 + dot(wp - o3, wp - o3) * 4.2);

  vec3 field = (c0 * d0 + c1 * d1 + c2 * d2 + c3 * d3) / (d0 + d1 + d2 + d3);

  // Deep cosmic void + luminous nebula filaments
  vec3 voidCol = vec3(0.008, 0.038, 0.095);
  vec3 col = mix(voidCol, field, 0.36 + 0.64 * gas);

  // Add glowing nebula ridge highlights
  float filament = smoothstep(0.42, 0.86, gas * (0.65 + 0.55 * w1.x));
  col = mix(col, mix(c2, c3, 0.55), filament * 0.42);

  // Multi-depth starfield (u_stars = 1.0)
  float stars = 0.0;
  stars += starLayer(p + vec2(t * 0.012, -t * 0.008), 18.0, 0.965, u_time) * 0.85;
  stars += starLayer(p + vec2(-t * 0.006, t * 0.005), 36.0, 0.978, u_time) * 0.65;
  stars += starLayer(p, 64.0, 0.986, u_time) * 0.45;
  col += vec3(0.84, 0.92, 1.0) * stars;

  // Color grading: brightness=1.0, contrast=1.05, saturation=0.95
  col = (col - 0.5) * 1.05 + 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 0.95);

  // Gentle vignette so foreground typography stays effortlessly readable
  float vig = smoothstep(1.35, 0.25, length(p));
  col *= mix(0.62, 0.92, vig);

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
        background:
          'radial-gradient(60% 55% at 64% 27%, rgba(188,216,255,0.22), transparent 65%), radial-gradient(55% 55% at 20% 40%, rgba(100,161,226,0.28), transparent 70%), radial-gradient(65% 60% at 34% 78%, rgba(3,94,152,0.45), transparent 72%), #00253b',
      }}
    />
  );
};
