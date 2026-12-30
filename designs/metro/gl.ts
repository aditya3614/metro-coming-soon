import type { Mesh } from "./litter-shapes";
import { VERT } from "./shaders";

export type Target = { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number };
type Value = number | number[] | WebGLTexture;

export class GL {
  readonly gl: WebGL2RenderingContext;
  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("WebGL2 with float targets is unavailable");
    this.gl = gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  program(frag: string, vert = VERT) {
    const { gl } = this;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    if (vert === VERT) gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const loc = new Map<string, WebGLUniformLocation | null>();
    return (target: { fb: WebGLFramebuffer } | null, size: [number, number], u: Record<string, Value>, draw?: () => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fb ?? null);
      gl.viewport(0, 0, size[0], size[1]);
      gl.useProgram(p);
      let unit = 0;
      for (const [k, v] of Object.entries(u)) {
        if (!loc.has(k)) loc.set(k, gl.getUniformLocation(p, k));
        const l = loc.get(k)!;
        if (typeof v === "number") gl.uniform1f(l, v);
        else if (Array.isArray(v)) {
          if (v.length === 2) gl.uniform2fv(l, v);
          else if (v.length === 3) gl.uniform3fv(l, v);
          else gl.uniform4fv(l, v);
        } else {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v);
          gl.uniform1i(l, unit++);
        }
      }
      if (draw) draw();
      else gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  target(w: number, h: number, count = 1, opts: { mips?: boolean; bytes?: boolean; repeat?: boolean } = {}): Target {
    const { gl } = this;
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex = Array.from({ length: count }, (_, i) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      const levels = opts.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, opts.bytes ? gl.RGBA8 : gl.RGBA16F, w, h);
      this.filter(!!opts.mips, !!opts.repeat);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, tex, w, h };
  }

  /** Uploads a mesh (position, normal, uv) and returns a function that draws it. */
  mesh({ data, index }: Mesh) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    [3, 3, 2].forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, i * 12);
    });
    gl.bindVertexArray(null);
    return () => {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    };
  }

  /** Antialiased layer with depth, for meshes. `finish` resolves it into `out`. */
  layer(w: number, h: number) {
    const { gl } = this;
    const out = this.target(w, h);
    const fb = gl.createFramebuffer()!;
    const most = (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array)[0] ?? 0;
    const samples = Math.min(4, most);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const buffers = ([[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([format, slot]) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, r);
      return r;
    });
    return {
      out,
      fb,
      begin() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
      },
      finish() {
        gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out.fb);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      },
      free: () => {
        buffers.forEach((b) => gl.deleteRenderbuffer(b));
        gl.deleteFramebuffer(fb);
        this.free(out);
      },
    };
  }

  private filter(mips: boolean, repeat: boolean) {
    const { gl } = this;
    const T = gl.TEXTURE_2D;
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const af = gl.getExtension("EXT_texture_filter_anisotropic");
    if (af && mips) gl.texParameterf(T, af.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  mip(t: Target) {
    for (const x of t.tex) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, x);
      this.gl.generateMipmap(this.gl.TEXTURE_2D);
    }
  }

  image(src: HTMLCanvasElement) {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(true, false);
    return t;
  }

  free(t: Target | null) {
    if (!t) return;
    t.tex.forEach((x) => this.gl.deleteTexture(x));
    this.gl.deleteFramebuffer(t.fb);
  }
}
