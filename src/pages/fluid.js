// src/pages/fluid.js
// WebGL2 fluid simulation adapted for React canvas usage.
// Call export default initFluidSimulation(canvasElement)

export default function initFluidSimulation(canvas) {
  if (!canvas) return;

  // ---------- Config ----------
  const config = {
    SIM_RESOLUTION: 128,
    DYE_RESOLUTION: 1024,
    DENSITY_DISSIPATION: 0.98,
    VELOCITY_DISSIPATION: 0.99,
    PRESSURE: 0.8,
    PRESSURE_ITERATIONS: 20,
    CURL: 30,
    SPLAT_RADIUS: 0.25,
    SPLAT_FORCE: 6000,
    TRANSPARENT: true
  };

  // ---------- Helpers ----------
  const isWebGL2 = !!canvas.getContext("webgl2");
  let gl = canvas.getContext("webgl2", { alpha: config.TRANSPARENT }) ||
           canvas.getContext("webgl", { alpha: config.TRANSPARENT }) ||
           canvas.getContext("experimental-webgl", { alpha: config.TRANSPARENT });

  if (!gl) {
    console.warn("WebGL not available - fluid simulation disabled.");
    // fallback (do nothing) — caller may use 2D smoke instead
    return;
  }

  // Ensure float textures support
  const supportsRGBA32F = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("WEBGL_color_buffer_float");
  const supportsLinearFloat = !!gl.getExtension("OES_texture_float_linear");

  // ---------- Canvas resize ----------
  function resizeCanvas() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.floor(window.innerWidth * ratio);
    const h = Math.floor(window.innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  // ---------- Shader sources ----------
  const baseVertex = `#version 300 es
  precision highp float;
  in vec2 aPosition;
  out vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }`;

  const displayFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTexture;
  out vec4 outColor;
  void main() {
    vec4 c = texture(uTexture, vUv);
    // Gamma-ish tweak for nicer look
    c.rgb = pow(c.rgb, vec3(0.95));
    outColor = vec4(c.rgb, 1.0);
  }`;

  const clearFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTexture;
  uniform float value;
  out vec4 outColor;
  void main() {
    vec4 t = texture(uTexture, vUv);
    outColor = t * value;
  }`;

  const splatFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTarget;
  uniform vec2 point;
  uniform float radius;
  uniform vec3 color;
  out vec4 outColor;
  void main() {
    vec2 p = vUv - point;
    float r = radius;
    float influence = exp(-dot(p, p) / (r * r));
    vec4 base = texture(uTarget, vUv);
    outColor = base + vec4(color * influence, 1.0);
  }`;

  const advectFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform float dt;
  uniform float dissipation;
  out vec4 outColor;
  void main() {
    vec2 vel = texture(uVelocity, vUv).xy;
    vec2 coord = vUv - dt * vel;
    vec4 result = texture(uSource, coord);
    outColor = result * dissipation;
  }`;

  const divergenceFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 texelSize;
  out vec4 outColor;
  void main() {
    float L = texture(uVelocity, vUv - vec2(texelSize.x, 0)).x;
    float R = texture(uVelocity, vUv + vec2(texelSize.x, 0)).x;
    float B = texture(uVelocity, vUv - vec2(0, texelSize.y)).y;
    float T = texture(uVelocity, vUv + vec2(0, texelSize.y)).y;
    float div = 0.5 * (R - L + T - B);
    outColor = vec4(div, 0.0, 0.0, 1.0);
  }`;

  const jacobiFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  uniform vec2 texelSize;
  out vec4 outColor;
  void main() {
    float L = texture(uPressure, vUv - vec2(texelSize.x, 0)).x;
    float R = texture(uPressure, vUv + vec2(texelSize.x, 0)).x;
    float B = texture(uPressure, vUv - vec2(0, texelSize.y)).x;
    float T = texture(uPressure, vUv + vec2(0, texelSize.y)).x;
    float div = texture(uDivergence, vUv).x;
    float pressure = (L + R + B + T - div) * 0.25;
    outColor = vec4(pressure, 0.0, 0.0, 1.0);
  }`;

  const gradientFrag = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uPressure;
  uniform vec2 texelSize;
  out vec4 outColor;
  void main() {
    float L = texture(uPressure, vUv - vec2(texelSize.x, 0)).x;
    float R = texture(uPressure, vUv + vec2(texelSize.x, 0)).x;
    float B = texture(uPressure, vUv - vec2(0, texelSize.y)).x;
    float T = texture(uPressure, vUv + vec2(0, texelSize.y)).x;
    vec2 vel = texture(uVelocity, vUv).xy;
    vel -= vec2(R - L, T - B) * 0.5;
    outColor = vec4(vel, 0.0, 1.0);
  }`;

  // ---------- GL utilities ----------
  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(vsSource, fsSource) {
    const vs = compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  // create fullscreen quad buffer
  const quadBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

  function bindQuad(program) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    const pos = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  }

  function createTexture(w, h, internalFormat, format, type) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  function createFBO(w, h, internalFormat, format, type) {
    const tex = createTexture(w, h, internalFormat, format, type);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      console.error("Incomplete framebuffer", status);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, width: w, height: h };
  }

  function createDoubleFBO(w, h, internalFormat, format, type) {
    const fbo1 = createFBO(w, h, internalFormat, format, type);
    const fbo2 = createFBO(w, h, internalFormat, format, type);
    return {
      read: fbo1,
      write: fbo2,
      swap() { const t = this.read; this.read = this.write; this.write = t; }
    };
  }

  // ---------- Programs ----------
  const displayProgram = createProgram(baseVertex, displayFrag);
  const clearProgram = createProgram(baseVertex, clearFrag);
  const splatProgram = createProgram(baseVertex, splatFrag);
  const advectProgram = createProgram(baseVertex, advectFrag);
  const divergenceProgram = createProgram(baseVertex, divergenceFrag);
  const jacobiProgram = createProgram(baseVertex, jacobiFrag);
  const gradientProgram = createProgram(baseVertex, gradientFrag);

  // ---------- Resolution helpers ----------
  function getSizes() {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.width;
    const height = canvas.height;
    const simWidth = Math.max(64, Math.floor(width / 2));
    const simHeight = Math.max(64, Math.floor(height / 2));
    return { width, height, simWidth, simHeight };
  }
  let { width, height, simWidth, simHeight } = getSizes();

  // ---------- Create simulation FBOs ----------
  // Use float textures for velocity/pressure if available
  const texTypeFloat = supportsRGBA32F ? gl.FLOAT : gl.UNSIGNED_BYTE;
  const velIntFormat = supportsRGBA32F ? gl.RGBA32F : gl.RGBA;
  const prIntFormat  = supportsRGBA32F ? gl.RGBA32F : gl.RGBA;
  const dyeIntFormat = gl.RGBA8;
  const rgbaFormat = gl.RGBA;

  let velocity = createDoubleFBO(simWidth, simHeight, velIntFormat, rgbaFormat, texTypeFloat);
  let pressure = createDoubleFBO(simWidth, simHeight, prIntFormat, rgbaFormat, texTypeFloat);
  let divergence = createFBO(simWidth, simHeight, prIntFormat, rgbaFormat, texTypeFloat);
  let density = createDoubleFBO(width, height, dyeIntFormat, rgbaFormat, gl.UNSIGNED_BYTE);

  // ---------- Render helper ----------
  function renderTo(fbo, program, uniformsSetter) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ? fbo.fbo : null);
    if (fbo) {
      gl.viewport(0, 0, fbo.width, fbo.height);
    } else {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    bindQuad(program);
    if (uniformsSetter) uniformsSetter();
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------- Operations ----------
  function clearTarget(target, value) {
    renderTo(target.read, clearProgram, () => {
      const loc = gl.getUniformLocation(clearProgram, "uTexture");
      const locVal = gl.getUniformLocation(clearProgram, "value");
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.read.tex);
      gl.uniform1i(loc, 0);
      gl.uniform1f(locVal, value);
    });
    target.swap();
  }

  function splat(target, x, y, radius, color) {
    renderTo(target.read, splatProgram, () => {
      const loc = gl.getUniformLocation(splatProgram, "uTarget");
      const locPoint = gl.getUniformLocation(splatProgram, "point");
      const locRadius = gl.getUniformLocation(splatProgram, "radius");
      const locColor = gl.getUniformLocation(splatProgram, "color");

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.read.tex);
      gl.uniform1i(loc, 0);
      gl.uniform2f(locPoint, x, y);
      gl.uniform1f(locRadius, radius);
      gl.uniform3f(locColor, color[0], color[1], color[2]);
    });
    target.swap();
  }

  function advect(target, velocityField, source, dt, dissipation) {
    renderTo(target.read, advectProgram, () => {
      const locVel = gl.getUniformLocation(advectProgram, "uVelocity");
      const locSrc = gl.getUniformLocation(advectProgram, "uSource");
      const locDt = gl.getUniformLocation(advectProgram, "dt");
      const locDiss = gl.getUniformLocation(advectProgram, "dissipation");

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, velocityField.read.tex);
      gl.uniform1i(locVel, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, source.read.tex);
      gl.uniform1i(locSrc, 1);

      gl.uniform1f(locDt, dt);
      gl.uniform1f(locDiss, dissipation);
    });
    target.swap();
  }

  function computeDivergence(velocityField, outDiv) {
    renderTo(outDiv, divergenceProgram, () => {
      const locVel = gl.getUniformLocation(divergenceProgram, "uVelocity");
      const locTexel = gl.getUniformLocation(divergenceProgram, "texelSize");
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, velocityField.read.tex);
      gl.uniform1i(locVel, 0);
      gl.uniform2f(locTexel, 1.0 / velocityField.read.width, 1.0 / velocityField.read.height);
    });
  }

  function solvePressure(divField, pressureField) {
    // init zero
    clearTarget(pressureField, 0.0);

    for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
      renderTo(pressureField.read, jacobiProgram, () => {
        const locP = gl.getUniformLocation(jacobiProgram, "uPressure");
        const locD = gl.getUniformLocation(jacobiProgram, "uDivergence");
        const locTexel = gl.getUniformLocation(jacobiProgram, "texelSize");

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, pressureField.read.tex);
        gl.uniform1i(locP, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, divField.tex);
        gl.uniform1i(locD, 1);

        gl.uniform2f(locTexel, 1.0 / pressureField.read.width, 1.0 / pressureField.read.height);
      });
      pressureField.swap();
    }
  }

  function subtractGradient(velocityField, pressureField) {
    renderTo(velocityField.read, gradientProgram, () => {
      const locVel = gl.getUniformLocation(gradientProgram, "uVelocity");
      const locP = gl.getUniformLocation(gradientProgram, "uPressure");
      const locTexel = gl.getUniformLocation(gradientProgram, "texelSize");

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, velocityField.read.tex);
      gl.uniform1i(locVel, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, pressureField.read.tex);
      gl.uniform1i(locP, 1);

      gl.uniform2f(locTexel, 1.0 / pressureField.read.width, 1.0 / pressureField.read.height);
    });
    velocityField.swap();
  }

  // ---------- Input handling ----------
  let pointers = [];

  function createPointer() {
    return {
      id: -1,
      x: 0.5,
      y: 0.5,
      dx: 0,
      dy: 0,
      down: false,
      moved: false,
      color: [Math.random(), Math.random(), Math.random()]
    };
  }

  const mainPointer = createPointer();
  pointers.push(mainPointer);

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = 1.0 - (e.clientY - rect.top) / rect.height;
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (e) => {
    const p = mainPointer;
    const pos = getPointerPos(e);
    p.down = true;
    p.x = pos.x;
    p.y = pos.y;
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = mainPointer;
    const pos = getPointerPos(e);
    p.dx = (pos.x - p.x) * (canvas.width / canvas.height);
    p.dy = (pos.y - p.y);
    p.x = pos.x;
    p.y = pos.y;
    p.moved = true;
  });

  window.addEventListener("pointerup", () => {
    const p = mainPointer;
    p.down = false;
  });

  // ---------- Animation / Simulation loop ----------
  let last = performance.now();
  let running = true;

  function step() {
    resizeIfNeeded();
    const now = performance.now();
    let dt = Math.min((now - last) / 1000, 0.016);
    last = now;

    // If pointer moved, create splats
    for (const p of pointers) {
      if (p.moved) {
        const dx = p.dx;
        const dy = p.dy;
        const color = [dx * 200.0 + 0.5, dy * 200.0 + 0.5, Math.random() * 0.5 + 0.25];
        const radius = config.SPLAT_RADIUS;
        // velocity splat (encode velocity in rgb->xy)
        splat(velocity, p.x, p.y, radius, [dx * config.SPLAT_FORCE, dy * config.SPLAT_FORCE, 0]);
        // dye splat
        splat(density, p.x, p.y, radius * 1.5, color);
        p.moved = false;
      }
    }

    // Advect velocity by itself
    advect(velocity, velocity, velocity, dt, config.VELOCITY_DISSIPATION);
    // Advect density by velocity
    advect(density, velocity, density, dt, config.DENSITY_DISSIPATION);

    // Divergence, pressure solve, subtract gradient
    computeDivergence(velocity, divergence);
    solvePressure(divergence, pressure);
    subtractGradient(velocity, pressure);

    // Render density to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    bindQuad(displayProgram);
    const locTex = gl.getUniformLocation(displayProgram, "uTexture");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, density.read.tex);
    gl.uniform1i(locTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (running) requestAnimationFrame(step);
  }

  function resizeIfNeeded() {
    const sizes = getSizes();
    if (sizes.width !== width || sizes.height !== height) {
      width = sizes.width;
      height = sizes.height;
      simWidth = sizes.simWidth;
      simHeight = sizes.simHeight;
      // rebuild FBOs with new sizes (simple approach: recreate)
      velocity = createDoubleFBO(simWidth, simHeight, velIntFormat, rgbaFormat, texTypeFloat);
      pressure = createDoubleFBO(simWidth, simHeight, prIntFormat, rgbaFormat, texTypeFloat);
      divergence = createFBO(simWidth, simHeight, prIntFormat, rgbaFormat, texTypeFloat);
      density = createDoubleFBO(width, height, dyeIntFormat, rgbaFormat, gl.UNSIGNED_BYTE);
    }
  }

  // start
  requestAnimationFrame(step);

  // cleanup
  function destroy() {
    running = false;
    window.removeEventListener("resize", resizeCanvas);
    canvas.removeEventListener("pointerdown", () => {});
    canvas.removeEventListener("pointermove", () => {});
    window.removeEventListener("pointerup", () => {});
    try {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch (e) {}
  }

  return { destroy };
}
