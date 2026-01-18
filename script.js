const fileInput = document.getElementById('file-input');
const createBtn = document.getElementById('create-btn');
const durationInput = document.getElementById('duration');
const fpsInput = document.getElementById('fps');
const statusEl = document.getElementById('status');
const canvas = document.getElementById('canvas');
const videoPreview = document.getElementById('video-preview');

let images = [];

fileInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  statusEl.textContent = `Loading ${files.length} image(s)...`;
  images = await loadImages(files);
  statusEl.textContent = `Loaded ${images.length} image(s). Ready.`;
  createBtn.disabled = images.length === 0;
});

async function loadImages(files) {
  // Sort by name by default (you can add reorder UI)
  files.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
  const promises = files.map(f => readImage(f));
  return Promise.all(promises);
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
    img.src = url;
  });
}

createBtn.addEventListener('click', async () => {
  if (!images.length) return;
  createBtn.disabled = true;
  statusEl.textContent = 'Creating video...';
  try {
    const dur = Math.max(0.1, parseFloat(durationInput.value) || 2);
    const fps = Math.max(1, Math.min(60, parseInt(fpsInput.value) || 25));
    const blob = await imagesToWebM(images, { perImageSeconds: dur, fps });
    statusEl.textContent = 'Done — preparing download and preview.';
    // preview
    const url = URL.createObjectURL(blob);
    videoPreview.hidden = false;
    videoPreview.src = url;
    // download
    const a = document.createElement('a');
    a.href = url;
    a.download = `images-to-video_${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Error: ' + (err.message || err);
  } finally {
    createBtn.disabled = false;
  }
});

async function imagesToWebM(imgs, { perImageSeconds = 2, fps = 25 } = {}) {
  // Set canvas size to first image (you can add resizing/cropping)
  const first = imgs[0];
  const width = first.naturalWidth;
  const height = first.naturalHeight;
  canvas.width = width;
  canvas.height = height;
  canvas.hidden = true;

  const stream = canvas.captureStream(fps);
  let recordedChunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm; codecs=vp8' });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size) recordedChunks.push(e.data);
  };

  const wait = ms => new Promise(res => setTimeout(res, ms));

  recorder.start();

  // Draw each image and wait perImageSeconds
  for (const img of imgs) {
    // draw with cover behavior (center & cover)
    drawCover(img, canvas);
    // keep it for perImageSeconds
    await wait(Math.round(perImageSeconds * 1000));
  }

  // stop and finish
  recorder.stop();
  // Wait for onstop to flush data
  await new Promise(resolve => recorder.onstop = resolve);

  return new Blob(recordedChunks, { type: 'video/webm' });
}

function drawCover(img, canvas) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0,0,cw,ch);
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  // cover fit
  const scale = Math.max(cw/iw, ch/ih);
  const nw = iw * scale;
  const nh = ih * scale;
  const dx = (cw - nw) / 2;
  const dy = (ch - nh) / 2;
  ctx.drawImage(img, dx, dy, nw, nh);
}