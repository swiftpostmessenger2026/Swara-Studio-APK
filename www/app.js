function openPage(pageId, pushHist = true) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  if (pageId === 'homePage') document.getElementById('navHome').classList.add('active');
  if (pageId === 'mixerPage') document.getElementById('navMixer').classList.add('active');
  if (pageId === 'libraryPage') { document.getElementById('navLib').classList.add('active'); refreshLibraryUI(); }
  if (pushHist && pageId !== 'homePage') history.pushState({ page: pageId }, '', '#' + pageId);
}

window.addEventListener('popstate', () => openPage('homePage', false));

let currentFontSize = 18;
function changeFontSize(delta) {
  currentFontSize = Math.max(14, Math.min(28, currentFontSize + delta));
  document.getElementById('lyricsArea').style.fontSize = currentFontSize + 'px';
}

let autoScrollEnabled = false, scrollTimer = null;
function toggleAutoScroll() {
  autoScrollEnabled = !autoScrollEnabled;
  const btn = document.getElementById('autoScrollBtn');
  btn.innerText = autoScrollEnabled ? '⏬ Scroll: ON' : '⏬ Scroll: OFF';
  btn.style.background = autoScrollEnabled ? '#16a34a' : '#334155';
  if (autoScrollEnabled) {
    scrollTimer = setInterval(() => { if (!songVideo.paused) document.getElementById('lyricsArea').scrollTop += 1; }, 120);
  } else { clearInterval(scrollTimer); }
}

function seekSong(sec) { if (songVideo.src) songVideo.currentTime = Math.max(0, songVideo.currentTime + sec); }

// --- INDEXED DB ---
let db;
const dbReq = indexedDB.open('SwaraStudioDB', 2);
dbReq.onupgradeneeded = e => {
  db = e.target.result;
  if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'id', autoIncrement: true });
  if (!db.objectStoreNames.contains('recordings')) db.createObjectStore('recordings', { keyPath: 'id', autoIncrement: true });
};
dbReq.onsuccess = e => { db = e.target.result; refreshLibraryUI(); };

let currentLoadedFile = null;

function saveCurrentSongToDB() {
  if (!currentLoadedFile || !db) { alert('ముందుగా పాట సెలెక్ట్ చేయండి!'); return; }
  const tx = db.transaction('songs', 'readwrite');
  tx.objectStore('songs').add({ name: currentLoadedFile.name, blob: currentLoadedFile, lyrics: document.getElementById('lyricsArea').value, date: new Date().toLocaleDateString() });
  tx.oncomplete = () => { alert('✅ పాట + లిరిక్స్ Library లో సేవ్ అయ్యాయి!'); refreshLibraryUI(); };
}

function triggerDirectDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

function saveMusicOnlyTrackToDB(blob) {
  const baseName = currentLoadedFile ? currentLoadedFile.name.replace(/\.[^/.]+$/, "") : 'Song';
  const trackName = `${baseName}_0PercentVocal.wav`;
  triggerDirectDownload(blob, trackName);
  if (!db) return;
  const tx = db.transaction('songs', 'readwrite');
  tx.objectStore('songs').add({ name: trackName, blob: blob, lyrics: document.getElementById('lyricsArea').value, date: new Date().toLocaleDateString() });
  tx.oncomplete = () => {
    alert('✅ 0% Vocal Music Track మీ Downloads ఫోల్డర్ మరియు Library లో సేవ్ అయింది!');
    refreshLibraryUI();
  };
}

function saveRecordingToDB(blob) {
  if (!db) return;
  const title = currentLoadedFile ? currentLoadedFile.name.replace(/\.[^/.]+$/, "") : 'My_Song';
  const recName = `${title}_${new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}.webm`;
  const tx = db.transaction('recordings', 'readwrite');
  tx.objectStore('recordings').add({ name: recName, blob: blob, date: new Date().toLocaleDateString() });
  tx.oncomplete = () => { alert('🎉 మీరు పాడిన పాట Library లో సేవ్ అయింది!'); refreshLibraryUI(); };
}

function refreshLibraryUI() {
  if (!db) return;
  const sList = document.getElementById('savedSongsList');
  db.transaction('songs', 'readonly').objectStore('songs').getAll().onsuccess = e => {
    const items = e.target.result;
    if (!items.length) { sList.innerHTML = '<div style="font-size:12px;color:#94a3b8;">ఇంకా ఏ ట్రాక్ సేవ్ చేయలేదు.</div>'; return; }
    sList.innerHTML = '';
    items.reverse().forEach(item => {
      const url = URL.createObjectURL(item.blob);
      const div = document.createElement('div');
      div.className = 'lib-item';
      div.innerHTML = `<div class="lib-info"><div class="lib-title">🎵 ${item.name}</div><div class="lib-meta">${item.date}</div></div>
        <div style="display:flex;gap:5px;">
          <button class="sm-btn" style="background:#16a34a;" onclick="loadSongFromDB(${item.id})">▶ Load</button>
          <a class="sm-btn" style="background:#0284c7;" href="${url}" download="${item.name}">⬇</a>
          <button class="sm-btn" style="background:#dc2626;" onclick="deleteItem('songs', ${item.id})">🗑️</button>
        </div>`;
      sList.appendChild(div);
    });
  };

  const rList = document.getElementById('savedRecsList');
  db.transaction('recordings', 'readonly').objectStore('recordings').getAll().onsuccess = e => {
    const items = e.target.result;
    if (!items.length) { rList.innerHTML = '<div style="font-size:12px;color:#94a3b8;">ఇంకా ఏ రికార్డింగ్ లేదు.</div>'; return; }
    rList.innerHTML = '';
    items.reverse().forEach(item => {
      const url = URL.createObjectURL(item.blob);
      const div = document.createElement('div');
      div.className = 'lib-item';
      div.innerHTML = `<div class="lib-info"><div class="lib-title">🎙️ ${item.name}</div><div class="lib-meta">${item.date}</div></div>
        <div style="display:flex;gap:5px;">
          <button class="sm-btn" style="background:#0284c7;" onclick="playRecording('${url}')">▶</button>
          <a class="sm-btn" style="background:#16a34a;" href="${url}" download="${item.name}">⬇</a>
          <button class="sm-btn" style="background:#dc2626;" onclick="deleteItem('recordings', ${item.id})">🗑️</button>
        </div>`;
      rList.appendChild(div);
    });
  };
}

const songVideo = document.getElementById('songVideo');

function applyLoadedMedia(fileObj, nameStr) {
  currentLoadedFile = fileObj;
  songVideo.src = URL.createObjectURL(fileObj);
  songVideo.load();
  if (fileObj.type && fileObj.type.startsWith('video/')) songVideo.classList.add('is-video');
  else songVideo.classList.remove('is-video');
  const statusEl = document.getElementById('fileStatus');
  statusEl.className = 'file-ok';
  statusEl.innerText = `✅ లోడ్ అయింది: ${nameStr}`;
  document.getElementById('statusText').innerText = 'READY TO SING';
}

document.getElementById('mediaInput').onchange = e => {
  if (e.target.files[0]) applyLoadedMedia(e.target.files[0], e.target.files[0].name);
};

function loadSongFromDB(id) {
  db.transaction('songs', 'readonly').objectStore('songs').get(id).onsuccess = e => {
    const item = e.target.result;
    if (item) {
      applyLoadedMedia(item.blob, item.name);
      if (item.lyrics) document.getElementById('lyricsArea').value = item.lyrics;
      openPage('homePage');
    }
  };
}

function playRecording(url) {
  const player = document.getElementById('recPreviewPlayer');
  player.style.display = 'block'; player.src = url; player.play();
}

function deleteItem(store, id) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  tx.oncomplete = refreshLibraryUI;
}

let speedRates = [1.0, 0.85, 0.75, 1.15], speedIdx = 0, loopA = null, loopB = null;
function cycleSpeed() { speedIdx = (speedIdx + 1) % speedRates.length; songVideo.playbackRate = speedRates[speedIdx]; document.getElementById('speedBtn').innerText = `🐢 Speed: ${speedRates[speedIdx]}x`; }
function setLoopPoint(pt) {
  if (pt === 'A') { loopA = songVideo.currentTime; document.getElementById('loopABtn').classList.add('active-loop'); document.getElementById('loopABtn').innerText = `🔁 A: ${Math.floor(loopA)}s`; }
  else { loopB = songVideo.currentTime; document.getElementById('loopBBtn').classList.add('active-loop'); document.getElementById('loopBBtn').innerText = `🔁 B: ${Math.floor(loopB)}s`; }
}
function clearLoop() { loopA = null; loopB = null; document.getElementById('loopABtn').classList.remove('active-loop'); document.getElementById('loopBBtn').classList.remove('active-loop'); document.getElementById('loopABtn').innerText = '🔁 Loop A'; document.getElementById('loopBBtn').innerText = '🔁 Loop B'; }
songVideo.addEventListener('timeupdate', () => { if (loopA !== null && loopB !== null && loopB > loopA && songVideo.currentTime >= loopB) songVideo.currentTime = loopA; });

// --- FFT SPECTRAL VOCAL REMOVER ---
function fft1024(re, im, invert) {
  const n = 1024;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI / len) * (invert ? -1 : 1);
    const wlenRe = Math.cos(ang), wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1, wIm = 0;
      for (let j = 0; j < len / 2; j++) {
        const uRe = re[i + j], uIm = im[i + j];
        const vRe = re[i + j + len / 2] * wRe - im[i + j + len / 2] * wIm;
        const vIm = re[i + j + len / 2] * wIm + im[i + j + len / 2] * wRe;
        re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
        re[i + j + len / 2] = uRe - vRe; im[i + j + len / 2] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe; wRe = nextWRe;
      }
    }
  }
  if (invert) { for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } }
}

async function startSpectralWavExport() {
  if (!currentLoadedFile) { alert('ముందుగా Home లో పాట సెలెక్ట్ చేయండి!'); return; }
  const statusEl = document.getElementById('exportStatus');
  const mode = document.getElementById('cutStrength').value;
  statusEl.innerText = '⏳ FFT Spectral Engine వోకల్స్ 0% చేస్తోంది (దయచేసి ఆగండి)...';
  await new Promise(r => setTimeout(r, 60));

  try {
    const arrayBuf = await currentLoadedFile.arrayBuffer();
    const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
    const audioBuf = await tempCtx.decodeAudioData(arrayBuf);
    const numChannels = audioBuf.numberOfChannels, len = audioBuf.length, sampleRate = audioBuf.sampleRate;
    const leftIn = audioBuf.getChannelData(0), rightIn = numChannels > 1 ? audioBuf.getChannelData(1) : leftIn;
    const outBuf = tempCtx.createBuffer(2, len, sampleRate);
    const outL = outBuf.getChannelData(0), outR = outBuf.getChannelData(1);

    const N = 1024, hop = 256, win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
    const lRe = new Float32Array(N), lIm = new Float32Array(N), rRe = new Float32Array(N), rIm = new Float32Array(N);
    const binHz = sampleRate / N, subBassBin = Math.floor(75 / binHz), vocalLowBin = Math.floor(85 / binHz), vocalHighBin = Math.floor(6500 / binHz);
    const powerExp = (mode === 'extreme') ? 3.5 : 1.8;

    for (let pos = 0; pos + N < len; pos += hop) {
      for (let i = 0; i < N; i++) { lRe[i] = leftIn[pos + i] * win[i]; lIm[i] = 0; rRe[i] = rightIn[pos + i] * win[i]; rIm[i] = 0; }
      fft1024(lRe, lIm, false); fft1024(rRe, rIm, false);

      for (let k = 0; k <= N / 2; k++) {
        const symK = (k === 0 || k === N / 2) ? k : (N - k);
        if (k <= subBassBin) {
          const mRe = (lRe[k] + rRe[k]) * 0.5, mIm = (lIm[k] + rIm[k]) * 0.5;
          lRe[k] = mRe; lIm[k] = mIm; rRe[k] = mRe; rIm[k] = mIm;
        } else if (k >= vocalLowBin && k <= vocalHighBin) {
          const dRe = lRe[k] - rRe[k], dIm = lIm[k] - rIm[k];
          const sRe = lRe[k] + rRe[k], sIm = lIm[k] + rIm[k];
          const sideMag = Math.hypot(dRe, dIm), midMag = Math.hypot(sRe, sIm);
          const mask = Math.pow(sideMag / (sideMag + midMag + 1e-7), powerExp);
          const cRe = dRe * 0.75 * mask, cIm = dIm * 0.75 * mask;
          lRe[k] = cRe; lIm[k] = cIm; rRe[k] = -cRe; rIm[k] = -cIm;
        } else {
          const dRe = (lRe[k] - rRe[k]) * 0.6, dIm = (lIm[k] - rIm[k]) * 0.6;
          lRe[k] = dRe; lIm[k] = dIm; rRe[k] = -dRe; rIm[k] = -dIm;
        }
        if (symK !== k) { lRe[symK] = lRe[k]; lIm[symK] = -lIm[k]; rRe[symK] = rRe[k]; rIm[symK] = -rIm[k]; }
      }
      fft1024(lRe, lIm, true); fft1024(rRe, rIm, true);
      for (let i = 0; i < N; i++) { outL[pos + i] += (lRe[i] * win[i]) / 1.5; outR[pos + i] += (rRe[i] * win[i]) / 1.5; }
    }

    let maxPeak = 0.01;
    for (let i = 0; i < len; i++) { const p = Math.max(Math.abs(outL[i]), Math.abs(outR[i])); if (p > maxPeak) maxPeak = p; }
    const normGain = Math.min(2.8, 0.94 / maxPeak);
    for (let i = 0; i < len; i++) { outL[i] = Math.max(-0.98, Math.min(0.98, outL[i] * normGain)); outR[i] = Math.max(-0.98, Math.min(0.98, outR[i] * normGain)); }

    saveMusicOnlyTrackToDB(audioBufferToWavBlob(outBuf));
    statusEl.innerText = '✅ 0% Vocal ట్రాక్ తయారైంది! Downloads & Library లో సేవ్ అయింది.';
  } catch (err) {
    alert('ఈ ఫైల్‌ను ప్రాసెస్ చేయలేకపోయాము. దయచేసి MP3 ఫైల్ వాడండి.');
    statusEl.innerText = '';
  }
}

function audioBufferToWavBlob(buffer) {
  const numOfChan = buffer.numberOfChannels, length = buffer.length * numOfChan * 2 + 44;
  const out = new ArrayBuffer(length), view = new DataView(out), channels = [];
  let sample, offset = 0, pos = 0;
  function setUint16(d) { view.setUint16(pos, d, true); pos += 2; }
  function setUint32(d) { view.setUint32(pos, d, true); pos += 4; }
  setUint32(0x46464952); setUint32(length - 8); setUint32(0x45564157);
  setUint32(0x20746d66); setUint32(16); setUint16(1); setUint16(numOfChan);
  setUint32(buffer.sampleRate); setUint32(buffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2); setUint16(16); setUint32(0x61746164); setUint32(length - pos - 4);
  for (let i = 0; i < numOfChan; i++) channels.push(buffer.getChannelData(i));
  while (pos < length) {
    for (let i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
      view.setInt16(pos, sample, true); pos += 2;
    }
    offset++;
  }
  return new Blob([out], { type: 'audio/wav' });
}

// --- REALTIME AUDIO & PITCH ---
let audioCtx, mediaSourceNode, directGain, karaokeGain, micBoostGain, echoGain, audioGraphBuilt = false;
let refAnalyser, micAnalyser, mediaRecorder, recordedChunks = [], isRunning = false, camStream = null, pitchInterval = null;
let vocalEnabled = true, musicEnabled = true, userPitchHistory = [], songPitchHistory = [], lastValidSongPitch = 0;

const swaraNames = ['స (Sa)', 'రి1 (Ri1)', 'రి2 (Ri2)', 'గ1 (Ga1)', 'గ2 (Ga2)', 'మ1 (Ma1)', 'మ2 (Ma2)', 'ప (Pa)', 'ద1 (Dha1)', 'ద2 (Dha2)', 'ని1 (Ni1)', 'ని2 (Ni2)'];
function freqToSwara(freq) { if (freq <= 0) return '--'; return swaraNames[((Math.round(12 * Math.log2(freq / 261.63)) % 12) + 12) % 12]; }

function updateAudioRouting() {
  if (!audioGraphBuilt) return;
  const vVol = parseFloat(document.getElementById('vocalVol').value), mVol = parseFloat(document.getElementById('musicVol').value);
  if (!musicEnabled) { directGain.gain.value = 0; karaokeGain.gain.value = 0; }
  else if (vocalEnabled) { directGain.gain.value = Math.max(vVol, mVol); karaokeGain.gain.value = 0; }
  else { directGain.gain.value = 0; karaokeGain.gain.value = mVol * 1.4; }
}

function toggleTrack(type) {
  if (type === 'vocal') { vocalEnabled = !vocalEnabled; const b = document.getElementById('vocalToggle'); b.innerText = vocalEnabled ? 'ON' : 'OFF'; b.className = 'toggle-btn ' + (vocalEnabled ? 'on' : 'off'); }
  else { musicEnabled = !musicEnabled; const b = document.getElementById('musicToggle'); b.innerText = musicEnabled ? 'ON' : 'OFF'; b.className = 'toggle-btn ' + (musicEnabled ? 'on' : 'off'); }
  updateAudioRouting();
}

document.getElementById('vocalVol').oninput = updateAudioRouting;
document.getElementById('musicVol').oninput = updateAudioRouting;
document.getElementById('micBoostVol').oninput = e => { if (micBoostGain) micBoostGain.gain.value = parseFloat(e.target.value); };
document.getElementById('echoVol').oninput = e => { if (echoGain) echoGain.gain.value = parseFloat(e.target.value); };

function setupAudioGraph() {
  if (audioGraphBuilt) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  mediaSourceNode = audioCtx.createMediaElementSource(songVideo);
  const pitchFilter = audioCtx.createBiquadFilter(); pitchFilter.type = 'bandpass'; pitchFilter.frequency.value = 260; pitchFilter.Q.value = 1.2;
  mediaSourceNode.connect(pitchFilter);
  refAnalyser = audioCtx.createAnalyser(); refAnalyser.fftSize = 2048; pitchFilter.connect(refAnalyser);

  directGain = audioCtx.createGain(); directGain.gain.value = 1.0;
  mediaSourceNode.connect(directGain); directGain.connect(audioCtx.destination);

  const splitter = audioCtx.createChannelSplitter(2); mediaSourceNode.connect(splitter);
  const monoDiffSum = audioCtx.createGain(); monoDiffSum.gain.value = 0.9;
  const invertR = audioCtx.createGain(); invertR.gain.value = -1.0;
  splitter.connect(monoDiffSum, 0); splitter.connect(invertR, 1); invertR.connect(monoDiffSum);
  const hpCut = audioCtx.createBiquadFilter(); hpCut.type = 'highpass'; hpCut.frequency.value = 85;
  monoDiffSum.connect(hpCut);

  karaokeGain = audioCtx.createGain(); karaokeGain.gain.value = 0;
  hpCut.connect(karaokeGain); karaokeGain.connect(audioCtx.destination);
  audioGraphBuilt = true; updateAudioRouting();
}

function prepareSession(recordMode) {
  if (!currentLoadedFile) { alert('ముందుగా పాట సెలెక్ట్ చేయండి!'); return; }
  if (!recordMode) { startSession(false); return; }
  const overlay = document.getElementById('countdownOverlay'), numEl = document.getElementById('countdownNum');
  let count = 3; numEl.innerText = count; overlay.style.display = 'flex';
  const timer = setInterval(() => {
    count--;
    if (count > 0) numEl.innerText = count;
    else { clearInterval(timer); overlay.style.display = 'none'; startSession(true); }
  }, 850);
}

async function startSession(recordMode) {
  setupAudioGraph();
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  if (!camStream) camStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const micSource = audioCtx.createMediaStreamSource(camStream);

  const highPass = audioCtx.createBiquadFilter(); highPass.type = 'highpass'; highPass.frequency.value = 85;
  const presenceBoost = audioCtx.createBiquadFilter(); presenceBoost.type = 'peaking'; presenceBoost.frequency.value = 3200; presenceBoost.Q.value = 1.0; presenceBoost.gain.value = 5.5;
  const compressor = audioCtx.createDynamicsCompressor(); compressor.threshold.value = -24; compressor.ratio.value = 4;
  micBoostGain = audioCtx.createGain(); micBoostGain.gain.value = parseFloat(document.getElementById('micBoostVol').value);

  micSource.connect(highPass); highPass.connect(presenceBoost); presenceBoost.connect(compressor); compressor.connect(micBoostGain);
  micAnalyser = audioCtx.createAnalyser(); micAnalyser.fftSize = 2048; micBoostGain.connect(micAnalyser);

  const delay = audioCtx.createDelay(); delay.delayTime.value = 0.2;
  const feedback = audioCtx.createGain(); feedback.gain.value = 0.25;
  echoGain = audioCtx.createGain(); echoGain.gain.value = parseFloat(document.getElementById('echoVol').value);
  micBoostGain.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(echoGain);

  if (recordMode) {
    const mixDest = audioCtx.createMediaStreamDestination();
    directGain.connect(mixDest); karaokeGain.connect(mixDest); micBoostGain.connect(mixDest); echoGain.connect(mixDest);
    recordedChunks = [];
    const options = MediaRecorder.isTy
