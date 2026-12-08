import React, { useEffect, useRef } from 'react';

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Exact "Plasma" WebGL shader tuned to user's backgrounds.supply/gradient-lab Light Mode preset:
// 5 Colors: #003454, #00669d, #2998dd, #72c0f8, #def1ff
// Offsets: (0.2822, 0.0699), (-0.0664, 0.3875), (-0.3004, 0.0734), (-0.1040, -0.2316), (0.1456, -0.2482)
// Params: u_zoom=1.4, u_complexity=3, u_smooth=0.6, u_speed=0.4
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

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Exact Plasma parameters
  float t = u_time * 0.4; // u_speed = 0.4
  vec2 q = p * 1.4;       // u_zoom = 1.4

  // Iterative domain-folded plasma waves (u_complexity = 3, u_smooth = 0.6)
  float smoothFactor = 0.6;
  for (int i = 1; i <= 3; i++) {
    float fi = float(i);
    q.x += (smoothFactor / fi) * sin(fi * 2.2 * q.y + t * (0.75 + 0.15 * fi) + fi * 1.1);
    q.y += (smoothFactor / fi) * cos(fi * 2.2 * q.x - t * (0.65 + 0.12 * fi) + fi * 1.7);
  }

  float plasma =
    sin(q.x * 1.7 + q.y * 1.3 + t * 0.5) * 0.5 + 0.5;
  float wave2 =
    cos(length(q) * 2.1 - t * 0.65 + sin(q.x - q.y)) * 0.5 + 0.5;
  float blend = mix(plasma, wave2, 0.48);

  // Exact 5 palette stops from preset
  vec3 c0 = vec3(0.000, 0.204, 0.329); // #003454
  vec3 c1 = vec3(0.000, 0.400, 0.616); // #00669d
  vec3 c2 = vec3(0.161, 0.596, 0.867); // #2998dd
  vec3 c3 = vec3(0.447, 0.753, 0.973); // #72c0f8
  vec3 c4 = vec3(0.871, 0.945, 1.000); // #def1ff

  // Exact 5 control point offsets
  vec2 o0 = vec2( 0.282200,  0.069859);
  vec2 o1 = vec2(-0.066412,  0.387496);
  vec2 o2 = vec2(-0.300427,  0.073392);
  vec2 o3 = vec2(-0.104023, -0.231619);
  vec2 o4 = vec2( 0.145603, -0.248192);

  vec2 wp = (uv - 0.5) + (q - p * 1.4) * 0.16;
  float d0 = 1.0 / (0.18 + dot(wp - o0, wp - o0) * 2.8);
  float d1 = 1.0 / (0.18 + dot(wp - o1, wp - o1) * 2.8);
  float d2 = 1.0 / (0.16 + dot(wp - o2, wp - o2) * 2.6);
  float d3 = 1.0 / (0.14 + dot(wp - o3, wp - o3) * 2.4);
  float d4 = 1.0 / (0.12 + dot(wp - o4, wp - o4) * 2.1);

  vec3 spatial = (c0 * d0 + c1 * d1 + c2 * d2 + c3 * d3 + c4 * d4) / (d0 + d1 + d2 + d3 + d4);

  // Smooth multi-stop plasma ramp
  vec3 ramp;
  if (blend < 0.25) {
    ramp = mix(c0, c1, blend / 0.25);
  } else if (blend < 0.50) {
    ramp = mix(c1, c2, (blend - 0.25) / 0.25);
  } else if (blend < 0.75) {
    ramp = mix(c2, c3, (blend - 0.50) / 0.25);
  } else {
    ramp = mix(c3, c4, (blend - 0.75) / 0.25);
  }

  vec3 col = mix(spatial, ramp, 0.58);

  // Color grading: brightness=1.0, contrast=1.05, saturation=0.95
  col = (col - 0.5) * 1.05 + 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 0.95);

  // Soft ice-mist lift so Light Mode dark-ink typography stays effortlessly readable
  col = mix(col, c4, 0.26);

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

export const LightDotWaveBackground: React.FC = () => {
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
          'radial-gradient(60% 55% at 64% 75%, rgba(222,241,255,0.85), transparent 68%), radial-gradient(60% 55% at 20% 42%, rgba(41,152,221,0.45), transparent 70%), radial-gradient(65% 60% at 78% 43%, rgba(0,102,157,0.35), transparent 72%), #def1ff',
      }}
    />
  );
};
