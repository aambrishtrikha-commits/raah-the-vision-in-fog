'use strict';

const $ = id => document.getElementById(id);
const frame = $('frame');
const state = { mode: 'auto', manualMode: 'dense', auto: true, compare: true, split: .48, p: null };
const names = { near: 'Near Zero v2', light: 'Light fog', dense: 'Dense fog', night: 'Low light', lane: 'Edge detail', off: 'Original' };
const descriptions = {
  near: 'Reduces glare and boosts faint detail. Compare with the original. Hidden objects may remain invisible.',
  light: 'Mild contrast and haze reduction.', dense: 'Stronger haze and contrast adjustment.',
  night: 'Lift shadows and smooth low-light noise.', lane: 'Highlight visible edges.',
  off: 'Show the original frame.'
};
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const toolButtons = [...document.querySelectorAll('[data-tool]')];
const compact = window.matchMedia('(max-width: 700px), (max-width: 1100px) and (max-height: 480px)');
const drawerOverlay = window.matchMedia('(max-width: 620px) and (max-height: 480px)');
const controls = new Map();
let renderer, demo, active = null, pending = 0, settle = 0, lastTime = -1;
let recording = null, downloadURL = '', raf = 0;
let currentTool = '';

function status(message = '', error = false) {
  $('status').textContent = message;
  $('status').toggleAttribute('data-error', error);
}

function updateMode() {
  const effective = state.auto ? state.effective : state.mode;
  modeButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === state.mode));
  $('modeDetail').textContent = state.auto
    ? effective ? 'Auto selected ' + names[effective] + ' from the image.' : 'Analyzing image tones…'
    : state.mode === 'custom' ? 'Custom adjustments.' : descriptions[state.mode];
  const comparing = state.compare && effective !== 'off' && !recording;
  $('compare').setAttribute('aria-pressed', comparing);
  $('compare').disabled = effective === 'off' || Boolean(recording);
  $('split').disabled = !comparing;
  $('originalLabel').hidden = !comparing;
  $('enhancedLabel').textContent = effective === 'off' ? 'Original' : effective === 'near' ? 'Near Zero v2' : 'Enhanced';
  $('handle').hidden = !comparing;
  positionHandle();
}

function positionHandle() {
  if ($('handle').hidden) return;
  const bounds = frame.getBoundingClientRect();
  const parent = $('stage').getBoundingClientRect();
  const width = Math.min(bounds.width, bounds.height * frame.width / frame.height);
  $('handle').style.left = (bounds.left - parent.left + (bounds.width - width) / 2 + width * state.split) + 'px';
}

function showTool(tool, focus = false) {
  currentTool = tool;
  $('toolPanel').hidden = compact.matches && !tool;
  for (const button of toolButtons) {
    const selected = button.dataset.tool === tool;
    button.setAttribute('aria-expanded', selected);
    const panel = $(button.getAttribute('aria-controls'));
    panel.hidden = compact.matches && !selected;
    if (selected) {
      $('panelTitle').textContent = button.textContent.trim();
      if (focus) panel.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }
  }
  positionHandle();
}

function closeTool() {
  if (!currentTool || !compact.matches) return;
  const trigger = toolButtons.find(button => button.dataset.tool === currentTool);
  showTool('');
  trigger.focus({ preventScroll: true });
}

function schedule(frames = 1) {
  settle = Math.max(settle, frames);
  if (!raf) raf = requestAnimationFrame(draw);
}

function draw() {
  raf = 0;
  if (!active || !renderer) return;
  const video = active.media instanceof HTMLVideoElement ? active.media : null;
  const nextFrame = video && !video.paused && !video.ended && lastTime !== video.currentTime;
  if (settle || nextFrame) {
    if (settle) settle--;
    const previousMode = state.effective;
    try {
      if (renderer.render()) {
        if (video) lastTime = video.currentTime;
        if (recording?.recorder.state === 'recording') copyRecordingFrame(recording.surface);
        const label = frame.width + ' × ' + frame.height;
        if ($('resolution').textContent !== label) {
          $('resolution').textContent = label;
          positionHandle();
        }
        if (previousMode !== state.effective) {
          updateMode();
          if ($('settings').open) syncSliders();
        }
      }
    } catch {
      status('This frame could not be processed. Try another source.', true);
      return;
    }
  }
  if (settle || (video && !video.paused && !video.ended)) raf = requestAnimationFrame(draw);
}

function selectMode(mode) {
  state.mode = mode;
  state.auto = mode === 'auto';
  if (mode !== 'auto') state.manualMode = mode;
  state.p = { ...renderer.presets[mode === 'auto' ? 'dense' : mode] };
  renderer.resetHistory();
  syncSliders();
  updateMode();
  schedule(state.auto ? 14 : 1);
}

function syncSliders() {
  const values = state.auto ? renderer.presets[state.effective || 'dense'] : state.p;
  for (const [key, { input, output }] of controls) {
    input.value = values[key];
    output.value = Number(values[key]).toFixed(2);
  }
}

function configureSliders() {
  for (const param of renderer.params) {
    const label = document.createElement('label');
    const output = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    Object.assign(input, { min: param.min, max: param.max, step: param.step });
    input.setAttribute('aria-label', param.name);
    label.append(param.name, output, input);
    $('sliders').append(label);
    controls.set(param.k, { input, output });
    input.addEventListener('input', () => {
      if (state.auto || state.mode === 'off') {
        state.manualMode = state.auto ? state.effective || 'dense' : 'off';
        state.p = { ...renderer.presets[state.manualMode] };
      }
      state.mode = 'custom';
      state.auto = false;
      state.p[param.k] = Number(input.value);
      syncSliders();
      updateMode();
      schedule();
    });
  }
  $('settings').addEventListener('toggle', syncSliders);
}

function stopTracks(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

function release(source) {
  if (!source) return;
  stopTracks(source.stream);
  if (source.media instanceof HTMLVideoElement) {
    source.media.pause();
    source.media.srcObject = null;
    source.media.removeAttribute('src');
    source.media.load();
  }
  if (source.url) URL.revokeObjectURL(source.url);
}

function activate(source) {
  stopRecording();
  release(active);
  active = source;
  $('sourceName').textContent = source.name;
  $('cameraLabel').textContent = source.kind === 'camera' ? 'Stop camera' : 'Start camera';
  $('timeline').hidden = source.kind !== 'video';
  lastTime = -1;
  renderer.setSource(source.media);
  updateMode();
  updateVideo();
  updateExport();
  status();
  if (compact.matches && currentTool === 'source') closeTool();
  schedule(state.auto ? 14 : 1);
}

function sample() {
  pending++;
  $('camera').disabled = false;
  demo ??= createSample();
  activate({ kind: 'sample', media: demo, name: 'Foggy road sample' });
}

function configureVideo(video) {
  video.muted = true;
  video.playsInline = true;
  for (const event of ['playing', 'pause', 'timeupdate', 'seeking', 'seeked', 'ended', 'loadeddata']) {
    video.addEventListener(event, () => {
      if (active?.media !== video) return;
      if (event === 'seeking') renderer.resetHistory();
      if (event === 'ended' || event === 'pause') stopRecording();
      if (event === 'loadeddata' || event === 'seeked') schedule(state.auto ? 14 : 1);
      if (event === 'playing') schedule();
      updateVideo();
    });
  }
}

async function camera() {
  if (active?.kind === 'camera') { sample(); return; }
  if (!navigator.mediaDevices?.getUserMedia) {
    status('Camera access requires HTTPS or localhost and a compatible browser.', true);
    return;
  }
  const request = ++pending;
  $('camera').disabled = true;
  status('Waiting for camera permission…');
  let stream, video;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, frameRate: { ideal: 30 } }
    });
    if (request !== pending) { stopTracks(stream); return; }
    video = document.createElement('video');
    configureVideo(video);
    video.srcObject = stream;
    await video.play();
    if (request !== pending) { release({ media: video, stream }); return; }
    activate({ kind: 'camera', media: video, stream, name: 'Live camera' });
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (active?.stream !== stream) return;
        sample();
        status('The camera disconnected.');
      }, { once: true });
    }
  } catch (error) {
    release({ media: video, stream });
    if (request === pending) {
      status(error.name === 'NotAllowedError'
        ? 'Camera permission was declined. You can still open a photo or video.'
        : 'Could not start the camera. Check that it is connected and available.', true);
    }
  } finally {
    if (request === pending) $('camera').disabled = false;
  }
}

async function openFile(file) {
  const request = ++pending;
  $('camera').disabled = false;
  const isVideo = file.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|ogv|mkv)$/i.test(file.name);
  const url = URL.createObjectURL(file);
  const media = isVideo ? document.createElement('video') : new Image();
  const source = { kind: isVideo ? 'video' : 'photo', media, url, name: file.name };
  status('Opening ' + file.name + '…');
  try {
    if (isVideo) {
      configureVideo(media);
      media.preload = 'auto';
      await new Promise((resolve, reject) => {
        media.addEventListener('loadeddata', resolve, { once: true });
        media.addEventListener('error', reject, { once: true });
        media.src = url;
      });
    } else {
      media.src = url;
      await media.decode();
    }
    if (request !== pending) { release(source); return; }
    activate(source);
  } catch {
    release(source);
    if (request === pending) status('This file could not be opened. Try a PNG, JPEG, MP4 or WebM supported by your browser.', true);
  }
}

function clock(seconds) {
  const total = Math.floor(Math.max(0, Number.isFinite(seconds) ? seconds : 0));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function updateVideo() {
  if (active?.kind !== 'video') return;
  const video = active.media;
  $('play').textContent = video.paused || video.ended ? 'Play' : 'Pause';
  const canSeek = Number.isFinite(video.duration) && video.duration > 0;
  $('seek').disabled = !canSeek || Boolean(recording);
  $('seek').max = canSeek ? video.duration : 1;
  $('seek').value = video.currentTime;
  $('time').value = clock(video.currentTime) + ' / ' + clock(video.duration);
}

function setSplit(split) {
  state.split = Math.min(.99, Math.max(.01, split));
  $('split').value = state.split * 100;
  positionHandle();
  schedule();
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

function snapshot() {
  if (!active) return;
  const comparison = state.compare;
  try {
    state.compare = false;
    if (!renderer.render()) throw new Error('No frame available');
    frame.toBlob(blob => {
      if (blob) download(blob, 'raah-frame.png');
      else status('The frame could not be saved.', true);
    }, 'image/png');
  } catch {
    status('The frame could not be saved.', true);
  } finally {
    state.compare = comparison;
    schedule();
  }
}

function updateExport() {
  const motion = active?.kind === 'camera' || active?.kind === 'video';
  const supported = typeof MediaRecorder !== 'undefined' && typeof frame.captureStream === 'function';
  $('record').disabled = !recording && (!motion || !supported);
  $('record').textContent = recording ? 'Stop recording' : 'Record clip';
  $('record').toggleAttribute('data-recording', Boolean(recording));
  $('exportInfo').textContent = motion
    ? supported ? 'Enhanced video without audio, up to 5 minutes.' : 'Clip recording is unavailable in this browser.'
    : 'Save the enhanced view as a PNG.';
}

function stopRecording() {
  if (recording?.recorder.state === 'recording') recording.recorder.stop();
}

function copyRecordingFrame(surface) {
  const { context, width, height } = surface;
  const scale = Math.min(width / frame.width, height / frame.height);
  const w = frame.width * scale, h = frame.height * scale;
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);
  context.drawImage(frame, (width - w) / 2, (height - h) / 2, w, h);
}

async function record() {
  if (recording) { stopRecording(); return; }
  const source = active;
  if (!source) return;
  let capture;
  const previous = state.compare;
  try {
    if (source.kind === 'video' && source.media.ended) source.media.currentTime = 0;
    if (source.kind === 'video') await source.media.play();
    if (source !== active || recording) return;
    state.compare = false;
    if (!renderer.render()) throw new Error('No frame available');
    const output = document.createElement('canvas');
    output.width = frame.width;
    output.height = frame.height;
    const surface = { width: output.width, height: output.height, context: output.getContext('2d', { alpha: false }) };
    copyRecordingFrame(surface);
    capture = output.captureStream(24);
    const mimeType = ['video/webm;codecs=vp8', 'video/mp4', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(capture, mimeType ? { mimeType } : {});
    const chunks = [];
    const session = { recorder, capture, surface, previous, timer: 0, error: '' };
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener('error', event => {
      session.error = event.error?.message || 'The browser could not encode the clip.';
    });
    recorder.addEventListener('stop', () => {
      clearTimeout(session.timer);
      stopTracks(session.capture);
      recording = null;
      state.compare = session.previous;
      if (!session.error && chunks.length) {
        const type = recorder.mimeType || chunks[0].type || 'video/webm';
        if (downloadURL) URL.revokeObjectURL(downloadURL);
        downloadURL = URL.createObjectURL(new Blob(chunks, { type }));
        $('download').href = downloadURL;
        $('download').download = 'raah-clip.' + (type.includes('mp4') ? 'mp4' : 'webm');
        $('download').hidden = false;
        status('Clip ready to download.');
      } else {
        status(session.error || 'No clip was saved. Try recording again.', true);
      }
      updateExport();
      updateVideo();
      updateMode();
      schedule();
    });
    recorder.start(1000);
    recording = session;
    session.timer = setTimeout(stopRecording, 300_000);
    status('Recording enhanced video…');
    updateMode();
    updateExport();
    updateVideo();
    schedule();
  } catch {
    stopTracks(capture);
    state.compare = previous;
    status('Clip recording could not start in this browser.', true);
    schedule();
  }
}

async function fullscreen() {
  const stage = $('stage');
  if (document.fullscreenElement || stage.classList.contains('expanded')) {
    if (document.fullscreenElement) await document.exitFullscreen();
    else stage.classList.remove('expanded');
    $('fullscreen').focus({ preventScroll: true });
  } else {
    try {
      await stage.requestFullscreen();
    } catch {
      stage.classList.add('expanded');
    }
    $('exitFull').focus({ preventScroll: true });
  }
  positionHandle();
}

function offline() {
  if (location.protocol === 'file:') {
    $('offline').textContent = 'Local preview';
    return;
  }
  if (!('serviceWorker' in navigator)) {
    $('offline').textContent = 'Offline access unavailable';
    return;
  }
  navigator.serviceWorker.register('./sw.js?v=15').then(() => navigator.serviceWorker.ready).then(() => {
    $('offline').textContent = 'Available offline';
    $('offline').setAttribute('data-ready', '');
  }).catch(() => { $('offline').textContent = 'Offline setup unavailable'; });
}

function initialize() {
  showTool(compact.matches && !drawerOverlay.matches ? 'source' : '');
  try {
    renderer = createRenderer(frame, state);
  } catch (error) {
    status(error.message, true);
    document.querySelectorAll('main button, main input').forEach(control => { control.disabled = true; });
    offline();
    return;
  }
  state.p = { ...renderer.presets.dense };
  configureSliders();
  for (const button of toolButtons) {
    button.addEventListener('click', event => {
      if (compact.matches && currentTool === button.dataset.tool) closeTool();
      else showTool(button.dataset.tool, event.detail === 0);
    });
  }
  compact.addEventListener('change', event => showTool(event.matches && !drawerOverlay.matches ? 'source' : ''));
  $('closePanel').addEventListener('click', closeTool);
  modeButtons.forEach(button => button.addEventListener('click', () => selectMode(button.dataset.mode)));
  $('reset').addEventListener('click', () => selectMode(state.auto ? 'auto' : state.manualMode));
  $('camera').addEventListener('click', camera);
  $('sample').addEventListener('click', sample);
  $('open').addEventListener('click', () => { $('file').value = ''; $('file').click(); });
  $('file').addEventListener('change', () => { if ($('file').files[0]) openFile($('file').files[0]); });
  $('compare').addEventListener('click', () => { state.compare = !state.compare; updateMode(); schedule(); });
  $('split').addEventListener('input', event => setSplit(Number(event.target.value) / 100));
  $('handle').addEventListener('pointerdown', event => $('handle').setPointerCapture(event.pointerId));
  $('handle').addEventListener('pointermove', event => {
    if (!$('handle').hasPointerCapture(event.pointerId)) return;
    const box = frame.getBoundingClientRect();
    const width = Math.min(box.width, box.height * frame.width / frame.height);
    setSplit((event.clientX - box.left - (box.width - width) / 2) / width);
  });
  $('fullscreen').addEventListener('click', fullscreen);
  $('exitFull').addEventListener('click', fullscreen);
  $('snapshot').addEventListener('click', snapshot);
  $('record').addEventListener('click', record);
  $('play').addEventListener('click', () => {
    const video = active.media;
    if (video.paused || video.ended) video.play().catch(() => status('Video playback is unavailable.', true));
    else video.pause();
  });
  $('seek').addEventListener('input', () => { active.media.currentTime = Number($('seek').value); });
  window.addEventListener('resize', positionHandle);
  new ResizeObserver(positionHandle).observe($('stage'));
  document.addEventListener('fullscreenchange', positionHandle);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if ($('stage').classList.contains('expanded')) fullscreen();
    else closeTool();
  });
  window.addEventListener('pagehide', () => {
    pending++;
    stopRecording();
    if (active?.kind === 'camera') sample();
  });
  frame.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stopRecording();
    renderer = null;
    status('The graphics context was interrupted. Waiting for it to recover.', true);
  });
  frame.addEventListener('webglcontextrestored', () => {
    try {
      renderer = createRenderer(frame, state);
      renderer.setSource(active.media);
      status();
      schedule(14);
    } catch (error) { status(error.message, true); }
  });
  sample();
  offline();
}

initialize();
