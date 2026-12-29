'use strict';

// Raah luminance-distribution renderer candidate. Copyright 2026 AppD AI.
function createRenderer(canvas, state) {
  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true
  });
  if (!gl) throw new Error('WebGL is unavailable in this browser.');

  const params = [
    { k: 'veil', name: 'Haze reduction', min: 0, max: 1, step: .01 },
    { k: 'contrast', name: 'Contrast limit', min: 1, max: 6, step: .05 },
    { k: 'exposure', name: 'Exposure', min: .5, max: 2, step: .01 },
    { k: 'gamma', name: 'Gamma', min: .45, max: 1.6, step: .01 },
    { k: 'history', name: 'Temporal smoothing', min: 0, max: .8, step: .01 },
    { k: 'smoothing', name: 'Spatial smoothing', min: 0, max: 1, step: .01 },
    { k: 'edges', name: 'Edge detail', min: 0, max: 1, step: .01 }
  ];
  const presets = {
    off: { veil: 0, contrast: 1, exposure: 1, gamma: 1, history: 0, smoothing: 0, edges: 0 },
    light: { veil: .52, contrast: 2.2, exposure: 1, gamma: .98, history: .18, smoothing: .18, edges: 0 },
    near: { veil:.92, contrast:4.4, exposure:1, gamma:1, history:.20, smoothing:.66, edges:0, nearFog:true, glare:.9 },
    dense: { veil: .88, contrast: 3.5, exposure: 1.03, gamma: .96, history: .26, smoothing: .30, edges: 0 },
    night: { veil: .08, contrast: 1.25, exposure: 1.12, gamma: .65, history: .40, smoothing: .52, edges: 0 },
    lane: { veil: .70, contrast: 2.8, exposure: 1, gamma: .96, history: .22, smoothing: .26, edges: .74 }
  };

  const vertex = `
    attribute vec2 vertexPosition;
    varying vec2 uv;
    void main() {
      uv = (vertexPosition + 1.0) * 0.5;
      gl_Position = vec4(vertexPosition, 0.0, 1.0);
    }
  `;
  const header = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    varying vec2 uv;
    float lightness(vec3 color) {
      return dot(color, vec3(0.2126, 0.7152, 0.0722));
    }
  `;
  const motionPass = link(`${header}
    uniform sampler2D nowFrame;
    uniform sampler2D pastFrame;
    uniform float persistence;
    void main() {
      vec3 nowColor = texture2D(nowFrame, uv).rgb;
      vec3 pastColor = texture2D(pastFrame, uv).rgb;
      vec3 delta = abs(nowColor - pastColor);
      float change = max(delta.r, max(delta.g, delta.b));
      float agreement = 1.0 - smoothstep(0.014, 0.095, change);
      gl_FragColor = vec4(mix(nowColor, pastColor, agreement * persistence), 1.0);
    }
  `);
  const picturePass = link(`${header}
    uniform sampler2D originalFrame;
    uniform sampler2D gradeFrame;
    uniform vec2 pixelStep;
    uniform vec3 levels;
    uniform vec4 tone;
    uniform vec2 detail;
    uniform vec4 balance;
    uniform vec4 art;
    uniform vec2 divider;
    uniform bool raw;
    uniform bool denseReview;
    uniform bool nearReview;
    // Reject unrelated bright lamps, captions and dark borders across the kernel.
    vec2 sampleTone(vec2 pos, float y) {
      float a=lightness(texture2D(gradeFrame,pos).rgb);
      float w=1.0-smoothstep(.115,.245,abs(a-y));
      return vec2(a*w,w);
    }
    float localMean(float y,vec2 stepSize) {
      vec2 d=stepSize*.7071;
      vec2 sum=vec2(y,1.);
      sum+=sampleTone(uv+vec2(stepSize.x,0.),y);
      sum+=sampleTone(uv-vec2(stepSize.x,0.),y);
      sum+=sampleTone(uv+vec2(0.,stepSize.y),y);
      sum+=sampleTone(uv-vec2(0.,stepSize.y),y);
      sum+=sampleTone(uv+d,y);
      sum+=sampleTone(uv-d,y);
      sum+=sampleTone(uv+vec2(d.x,-d.y),y);
      sum+=sampleTone(uv-vec2(d.x,-d.y),y);
      return sum.x/sum.y;
    }

    float similar(vec3 color, float center) {
      return max(0.0, 1.0 - abs(lightness(color) - center) / 0.07);
    }

    void main() {
      vec3 original = texture2D(originalFrame, uv).rgb;
      if (raw) {
        gl_FragColor = vec4(original, 1.0);
        return;
      }
      if (divider.x >= 0.0 && uv.x <= divider.x + divider.y) {
        vec3 shown = uv.x < divider.x - divider.y ? original : vec3(1.0);
        gl_FragColor = vec4(shown, 1.0);
        return;
      }

      vec3 color = texture2D(gradeFrame, uv).rgb;
      float edgeAmount = 0.0;
      if (detail.x > 0.001 || detail.y > 0.001 || art.x > 0.0) {
        vec3 west = texture2D(gradeFrame, uv - vec2(pixelStep.x, 0.0)).rgb;
        vec3 east = texture2D(gradeFrame, uv + vec2(pixelStep.x, 0.0)).rgb;
        vec3 south = texture2D(gradeFrame, uv - vec2(0.0, pixelStep.y)).rgb;
        vec3 north = texture2D(gradeFrame, uv + vec2(0.0, pixelStep.y)).rgb;
        float center = lightness(color);
        vec4 weights = vec4(similar(west, center), similar(east, center),
                            similar(south, center), similar(north, center));
        vec3 average = (color * 2.0 + west * weights.x + east * weights.y
                      + south * weights.z + north * weights.w) / (2.0 + dot(weights, vec4(1.0)));
        color = mix(color, average, detail.x);
        vec3 soft = (west+east+north+south+color*2.0)/6.0;
        color = mix(color,soft,art.x*art.w);
        float gradient = length(vec2(lightness(east) - lightness(west), lightness(north) - lightness(south)));
        edgeAmount = smoothstep(0.035, 0.20, gradient) * max(detail.y,art.x*art.z);
      }

      float luminance = lightness(color);
      float spread = max(0.12, levels.z - levels.x);
      float slope = mix(1.0, clamp(0.70 / spread, 1.0, tone.y), tone.x);
      float pivot = clamp(levels.y, 0.24, 0.78);
      float veilOffset = max(0.0, levels.x - 0.10) * tone.x * 0.35;
      float mapped = (luminance - pivot) * slope + pivot - veilOffset;

      // A smooth lower bound protects shadow separation before exposure and gamma.
      // Reduce the shadow floor only in low-contrast scenes with a raised black point.
      float fog = smoothstep(.14,.44,levels.x)*(1.0-smoothstep(.40,.72,spread));
      float shadowFloor = luminance * (1.0 - tone.x*(.10+.64*fog));
      mapped -= fog*tone.x*.10;
      float transition = min(0.14 * luminance, 0.055) * tone.x;
      float overlap = max(0.0, transition - abs(mapped - shadowFloor));
      float lifted = max(mapped, shadowFloor) + overlap * overlap / max(4.0 * transition, 0.0001);
      // Lift mid-shadows, then roll off strong highlights without changing hue.
      lifted += balance.x * .42 * (0.5-lifted)*smoothstep(.0,.18,luminance);
      float exposed = max(0.0,lifted*tone.z);
      float excess = max(0.0,exposed-.60);
      float shoulder = min(.60,exposed)+.34*excess/(.34+excess);
      float graded = pow(clamp(mix(exposed,shoulder,balance.z),0.0,1.0),tone.w);
      float chromaGain=1.;
      if (nearReview) {
        // Compress broad fog glow separately from small, supported changes in luminance.
        float y=luminance;
        vec2 px=pixelStep*clamp(.055/max(pixelStep.x,pixelStep.y),9.,42.);
        float inner=localMean(y,px*.14);
        float mid=localMean(y,px*.47);
        float wide=localMean(y,px);
        float fine=y-inner;
        float structure=inner-mid;
        float body=mid-wide;
        // Give more weight to gradients that persist over neighbouring scales.
        float support=smoothstep(.002,.018,abs(structure)+.55*abs(body));
        float ridge=fine*smoothstep(.003,.015,abs(fine));
        float signal=ridge*(.23+.50*support)+structure*.78+body*.32;
        float trust=(1.-smoothstep(.035,.12,abs(fine)))*smoothstep(.003,.015,abs(signal));
        float delta=(tone.y-1.)*tone.x*signal*trust;
        delta=delta/(1.+abs(delta)*6.);
        // Keep midtone slope and limit the brightening of isolated highlights.
        float base=y*(1.-tone.x*(.15+.20*smoothstep(.27,.79,y)));
        base+=tone.x*.022*smoothstep(.03,.18,y)*(1.-smoothstep(.23,.47,y));
        float target=base+delta*(1.-.72*smoothstep(.70,.99,y));
        target=mix(target,.5+(target-.5)*.6,balance.x);
        float adjusted=pow(clamp(target*tone.z,0.,1.),tone.w);
        float srcY=lightness(original);
        float cap=srcY*(1.-.33*balance.z*smoothstep(.32,.88,srcY));
        graded=min(adjusted,cap+.075*(1.-smoothstep(.32,.72,srcY)));
        // Expand existing colour differences in low-saturation haze, without assigning object classes.
        float span=max(max(color.r,color.g),color.b)-min(min(color.r,color.g),color.b);
        float chromatic=smoothstep(.07,.20,span)*(1.-smoothstep(.30,.63,span));
        chromaGain+=tone.x*1.20*chromatic*smoothstep(.32,.65,y);
      } else if (denseReview) {
        float y=luminance;
        float originalY=lightness(original);
        vec2 px=pixelStep*clamp(.038/max(pixelStep.x,pixelStep.y),6.,32.);
        float nearY=localMean(y,px*.28);
        float farY=localMean(y,px);
        float delta=y-mix(nearY,farY,.68);
        float mask=smoothstep(.006,.03,abs(delta));
        float gain=clamp(tone.y-1.,0.,3.0)*tone.x;
        float confidence=1.-.75*smoothstep(.06,.145,abs(y-nearY));
        float textureBoost=clamp(delta*gain*mask,-.145,.068)*confidence;
        float base=.95*y-.124*smoothstep(.04,.32,y)+.058*smoothstep(.40,.63,y);
        float target=base+textureBoost*(1.-smoothstep(.55,.78,y));
        // Limit darkening in deep shadows, and attenuate the shoulder before clipping.
        float shadow=1.-smoothstep(.28,.50,farY);
        float road=y*1.29-.047+clamp(delta*gain*mask,-.038,.125);
        target=mix(max(.52*y,target),max(.73*y,road),shadow);
        target=mix(y,target,tone.x);
        target=mix(target,.5+(target-.5)*.65,balance.x);
        float adjusted=pow(clamp(target*tone.z,0.,1.),tone.w);
        float cap=originalY*(1.-balance.z*.18*smoothstep(.56,.97,originalY));
        graded=min(adjusted,cap+.10*(1.-smoothstep(.42,.64,originalY)));
      }
      graded = mix(graded,floor(graded*(art.y-1.0)+.5)/(art.y-1.0),art.x);

      // Scale all chroma channels together only if the graded color would clip.
      vec3 chroma = (color - vec3(luminance)) * chromaGain * balance.w * (1.0-balance.y);
      float below = max(0.0, -min(min(chroma.r, chroma.g), chroma.b));
      float above = max(0.0, max(max(chroma.r, chroma.g), chroma.b));
      float colorScale = min(1.0, min(graded / max(below, 0.0001),
        (1.0 - graded) / max(above, 0.0001)));
      vec3 preservedColor = clamp(vec3(graded) + chroma * colorScale, 0.0, 1.0);
      gl_FragColor = vec4(mix(preservedColor, mix(vec3(1.0,.72,.12),vec3(.06,.09,.18),art.x), edgeAmount), 1.0);
    }
  `);

  function compile(type, text) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('Raah graphics shader failed: ' + message);
  }

  function link(fragment) {
    const program = gl.createProgram();
    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'vertexPosition');
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('Raah graphics program failed: ' + message);
    }
    const uniforms = Object.create(null);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i).name;
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
  }

  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const longEdge = Math.min(1280, gl.getParameter(gl.MAX_TEXTURE_SIZE));

  function makeCanvas(width, height, options) {
    const element = document.createElement('canvas');
    element.width = width;
    element.height = height;
    return element.getContext('2d', options);
  }

  const reduced = makeCanvas(96, 54, { alpha: false, willReadFrequently: true });
  const staging = makeCanvas(1, 1, { alpha: false });
  const histogram = new Uint32Array(256);
  const frameTexture = texture();
  let source = null;
  let width = 0;
  let height = 0;
  let frameIndex = 0;
  let levels = null;
  let pendingMode = '';
  let pendingCount = 0;
  let history = null;
  let historyRead = 0;
  let hasHistory = false;

  function texture() {
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return handle;
  }

  function historyBuffer() {
    const image = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(image);
      gl.deleteFramebuffer(buffer);
      throw new Error('Unable to allocate a Raah frame buffer.');
    }
    return { image, buffer };
  }

  function resize(nextWidth, nextHeight) {
    if (width === nextWidth && height === nextHeight) return;
    if (history) {
      for (const frame of history) {
        gl.deleteTexture(frame.image);
        gl.deleteFramebuffer(frame.buffer);
      }
    }
    history = null;
    width = canvas.width = nextWidth;
    height = canvas.height = nextHeight;
    gl.viewport(0, 0, width, height);
    resetHistory();
  }

  function bind(image, unit, uniform) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(uniform, unit);
  }

  function smoothFrame(strength) {
    gl.activeTexture(gl.TEXTURE0);
    history ??= [historyBuffer(), historyBuffer()];
    const previous = history[historyRead];
    const output = history[1 - historyRead];
    gl.bindFramebuffer(gl.FRAMEBUFFER, output.buffer);
    gl.useProgram(motionPass.program);
    const u = motionPass.uniforms;
    bind(frameTexture, 0, u.nowFrame);
    bind(hasHistory ? previous.image : frameTexture, 1, u.pastFrame);
    gl.uniform1f(u.persistence, hasHistory ? strength : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    historyRead = 1 - historyRead;
    hasHistory = true;
    return output.image;
  }

  function measure(sourceWidth, sourceHeight) {
    const { width: w, height: h } = reduced.canvas;
    reduced.drawImage(source, sourceWidth * .08, sourceHeight * .25,
      sourceWidth * .84, sourceHeight * .69, 0, 0, w, h);
    const pixels = reduced.getImageData(0, 0, w, h).data;
    histogram.fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      histogram[Math.round(.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2])]++;
    }
    const thresholds = [.08, .50, .92];
    const next = [];
    let seen = 0;
    for (let i = 0; i < histogram.length && next.length < thresholds.length; i++) {
      seen += histogram[i];
      while (next.length < thresholds.length && seen >= w * h * thresholds[next.length]) next.push(i / 255);
    }
    levels = levels ? levels.map((value, i) => value * .65 + next[i] * .35) : next;
    if (!state.auto) return;

    const [low, mid, high] = levels;
    const mode = mid < .24 ? 'night'
      : low > .37 && high - low < .44 ? 'dense'
      : low > .20 && high - low < .60 ? 'light' : 'off';
    if (mode !== pendingMode) {
      pendingMode = mode;
      pendingCount = 0;
    }
    if (++pendingCount >= 3 || !state.effective) state.effective = mode;
  }

  function render() {
    if (!source || (source instanceof HTMLVideoElement && source.readyState < 2)) return false;
    const sourceWidth = source.videoWidth || source.naturalWidth || source.width;
    const sourceHeight = source.videoHeight || source.naturalHeight || source.height;
    if (!sourceWidth || !sourceHeight) return false;
    const scale = Math.min(1, longEdge / Math.max(sourceWidth, sourceHeight));
    resize(Math.max(1, Math.round(sourceWidth * scale)), Math.max(1, Math.round(sourceHeight * scale)));

    if (!levels || frameIndex++ % 6 === 0) measure(sourceWidth, sourceHeight);
    const mode = state.auto ? state.effective : state.mode;
    const preset = state.auto ? presets[mode] : state.p;
    const raw = mode === 'off';
    let upload = source;
    if (scale < 1) {
      if (staging.canvas.width !== width || staging.canvas.height !== height) {
        staging.canvas.width = width;
        staging.canvas.height = height;
      }
      staging.drawImage(source, 0, 0, width, height);
      upload = staging.canvas;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, frameTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);

    let graded = frameTexture;
    if (!raw && preset.history > 0) graded = smoothFrame(preset.history);
    else hasHistory = false;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(picturePass.program);
    const u = picturePass.uniforms;
    bind(frameTexture, 0, u.originalFrame);
    bind(graded, 1, u.gradeFrame);
    gl.uniform2f(u.pixelStep, 1 / width, 1 / height);
    gl.uniform3fv(u.levels, levels);
    gl.uniform4f(u.tone, preset.veil, preset.contrast, preset.exposure, preset.gamma);
    gl.uniform2f(u.detail, preset.smoothing, preset.edges);
    gl.uniform4f(u.balance,preset.flat,preset.mono,preset.glare,preset.colour);
    gl.uniform4f(u.art,preset.cartoon,preset.steps,preset.ink,preset.blur);
    gl.uniform2f(u.divider, state.compare ? state.split : -1, .5 / width);
    gl.uniform1i(u.raw, raw);
    gl.uniform1i(u.nearReview,mode === "near" || preset.nearFog === true);
    gl.uniform1i(u.denseReview,mode === "dense" || preset.localFog === true);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  function resetHistory() {
    levels = null;
    frameIndex = 0;
    hasHistory = false;
    pendingMode = '';
    pendingCount = 0;
    state.effective = '';
  }

  return {
    params, presets, render, resetHistory,
    setSource(element) {
      source = element;
      resetHistory();
    }
  };
}

