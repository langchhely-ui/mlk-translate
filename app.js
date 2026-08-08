// ===== MLK Translate App =====
// Architecture: parse file into structured blocks → translate text per block
// → rebuild output file with ORIGINAL timestamps intact

// ── DOM refs ──────────────────────────────────────────────────────────────────
const inputText      = document.getElementById('inputText');
const outputText     = document.getElementById('outputText');
const sourceLang     = document.getElementById('sourceLang');
const targetLang     = document.getElementById('targetLang');
const translateBtn   = document.getElementById('translateBtn');
const translateBtnM  = document.getElementById('translateBtnMobile');
const clearBtn       = document.getElementById('clearBtn');
const pasteBtn       = document.getElementById('pasteBtn');
const copyBtn        = document.getElementById('copyBtn');
const downloadBtn    = document.getElementById('downloadBtn');
const swapBtn        = document.getElementById('swapBtn');
const charCount      = document.getElementById('charCount');
const detectedLang   = document.getElementById('detectedLang');
const copySuccess    = document.getElementById('copySuccess');
const speakInputBtn  = document.getElementById('speakInputBtn');
const speakOutputBtn = document.getElementById('speakOutputBtn');
const toast          = document.getElementById('toast');
const fileDropZone   = document.getElementById('fileDropZone');
const fileInput      = document.getElementById('fileInput');
const browseBtn      = document.getElementById('browseBtn');
const fileInfo       = document.getElementById('fileInfo');
const dropContent    = document.getElementById('dropContent');
const fileName       = document.getElementById('fileName');
const fileSize       = document.getElementById('fileSize');
const fileRemoveBtn  = document.getElementById('fileRemoveBtn');
const exportModal    = document.getElementById('exportModal');
const modalClose     = document.getElementById('modalClose');
const exportFileName = document.getElementById('exportFileName');

// ── State ─────────────────────────────────────────────────────────────────────
let lastTranslatedText = '';   // plain text result (for copy/speak)
let isTranslating      = false;
let currentFileName    = '';
let currentFileType    = 'txt';
// Structured blocks from parsed file: [{index, timestamp, lines:[]}]
// null when input is plain text (not a file)
let parsedBlocks       = null;
// Translated blocks after file translation
let translatedBlocks   = null;

// ── Particles ─────────────────────────────────────────────────────────────────
function createParticles() {
  const container = document.getElementById('particles');
  const colors = ['#6C63FF','#FF6584','#43E97B','#8B85FF','#FFD700'];
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.width = p.style.height = (Math.random() * 4 + 1) + 'px';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDuration = (Math.random() * 15 + 8) + 's';
    p.style.animationDelay    = (Math.random() * 10) + 's';
    container.appendChild(p);
  }
}
createParticles();

// ── File Drop Zone ────────────────────────────────────────────────────────────
fileDropZone.addEventListener('click', (e) => {
  if (e.target === browseBtn || fileRemoveBtn.contains(e.target)) return;
  fileInput.click();
});
browseBtn.addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleFile(fileInput.files[0]); });

fileDropZone.addEventListener('dragover',  (e) => { e.preventDefault(); fileDropZone.classList.add('drag-over'); });
fileDropZone.addEventListener('dragleave', (e) => { e.preventDefault(); fileDropZone.classList.remove('drag-over'); });
fileDropZone.addEventListener('drop', (e) => {
  e.preventDefault(); fileDropZone.classList.remove('drag-over');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});
fileRemoveBtn.addEventListener('click', (e) => { e.stopPropagation(); clearFileState(); });

// ── Handle loaded file ────────────────────────────────────────────────────────
function handleFile(file) {
  const allowed = ['srt','txt','sub','ass','ssa','vtt','csv','md','json'];
  const ext = file.name.split('.').pop().toLowerCase();
  if (!allowed.includes(ext)) { showToast(`ប្រភេទ .${ext} មិនគាំទ្រ!`); return; }
  if (file.size > 10 * 1024 * 1024) { showToast('ហ្វាលធំពេក! (អតិបរមា 10MB)'); return; }

  const reader = new FileReader();
  reader.onload = (e) => {
    const raw = e.target.result;
    parsedBlocks = null;
    translatedBlocks = null;

    // Structured parse for subtitle formats
    if (ext === 'srt' || ext === 'sub') {
      parsedBlocks = parseSRTBlocks(raw);
      const preview = parsedBlocks.map(b => b.lines.join(' ')).join('\n');
      inputText.value = preview;
    } else if (ext === 'vtt') {
      parsedBlocks = parseVTTBlocks(raw);
      inputText.value = parsedBlocks.map(b => b.lines.join(' ')).join('\n');
    } else if (ext === 'ass' || ext === 'ssa') {
      parsedBlocks = parseASSBlocks(raw);
      inputText.value = parsedBlocks.map(b => b.lines.join(' ')).join('\n');
    } else {
      // Plain text formats
      inputText.value = ext === 'json' ? parseJSONText(raw) : raw;
    }

    charCount.textContent = inputText.value.length;
    currentFileName = file.name;
    currentFileType = ext;
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size) + ' · ' +
      (parsedBlocks ? `${parsedBlocks.length} blocks` : ext.toUpperCase());
    fileInfo.classList.remove('hidden');
    dropContent.style.display = 'none';
    showToast(`✓ បានទាញ: ${file.name}` + (parsedBlocks ? ` (${parsedBlocks.length} subtitle blocks)` : ''));
  };
  reader.onerror = () => showToast('មានបញ្ហាអានហ្វាល!');
  reader.readAsText(file, 'UTF-8');
}

function clearFileState() {
  fileInfo.classList.add('hidden');
  dropContent.style.display = '';
  fileInput.value = '';
  currentFileName = '';
  parsedBlocks = null;
  translatedBlocks = null;
  inputText.value = '';
  charCount.textContent = '0';
  lastTranslatedText = '';
  outputText.innerHTML = `<div class="placeholder-output"><i class="fas fa-globe"></i><p>លទ្ធផលបកប្រែនឹងបង្ហាញនៅទីនេះ...</p></div>`;
  detectedLang.textContent = '';
  showToast('បានលុបហ្វាល');
}

// ── SRT block parser (keeps timestamps) ──────────────────────────────────────
// Returns [{index:"1", timestamp:"00:00:01,000 --> 00:00:03,000", lines:["text","text2"]}]
function parseSRTBlocks(raw) {
  const blocks = [];
  // Split on blank lines between blocks
  const sections = raw.replace(/\r\n/g,'\n').trim().split(/\n\s*\n/);
  for (const sec of sections) {
    const rows = sec.split('\n').map(r => r.trim()).filter(r => r);
    if (rows.length < 2) continue;
    const idx = rows[0];
    const ts  = rows[1];
    if (!ts.includes('-->')) continue;
    const lines = rows.slice(2)
      .map(l => l.replace(/<[^>]+>/g,'').replace(/\{[^}]+\}/g,'').trim())
      .filter(l => l);
    if (lines.length) blocks.push({ index: idx, timestamp: ts, lines });
  }
  return blocks;
}

// ── VTT block parser ──────────────────────────────────────────────────────────
function parseVTTBlocks(raw) {
  const blocks = [];
  const sections = raw.replace(/\r\n/g,'\n').trim().split(/\n\s*\n/);
  let counter = 1;
  for (const sec of sections) {
    const rows = sec.split('\n').map(r => r.trim()).filter(r => r);
    if (!rows.length || rows[0].startsWith('WEBVTT') || rows[0].startsWith('NOTE') || rows[0].startsWith('STYLE')) continue;
    let tsRow = -1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].includes('-->')) { tsRow = i; break; }
    }
    if (tsRow < 0) continue;
    const idx   = tsRow > 0 ? rows[tsRow - 1] : String(counter++);
    const ts    = rows[tsRow];
    const lines = rows.slice(tsRow + 1)
      .map(l => l.replace(/<[^>]+>/g,'').trim()).filter(l => l);
    if (lines.length) blocks.push({ index: idx, timestamp: ts, lines });
  }
  return blocks;
}

// ── ASS/SSA dialogue parser ───────────────────────────────────────────────────
function parseASSBlocks(raw) {
  const blocks = [];
  let counter = 1;
  raw.split('\n').forEach(line => {
    if (!line.startsWith('Dialogue:')) return;
    const parts = line.split(',');
    if (parts.length < 10) return;
    // parts[1]=start parts[2]=end
    const ts    = `${parts[1].trim()} --> ${parts[2].trim()}`;
    const text  = parts.slice(9).join(',').replace(/\{[^}]+\}/g,'').replace(/\\N/gi,'\n').trim();
    const lines = text.split('\n').map(l=>l.trim()).filter(l=>l);
    if (lines.length) blocks.push({ index: String(counter++), timestamp: ts, lines, _raw: line });
  });
  return blocks;
}

// ── JSON text extractor ───────────────────────────────────────────────────────
function parseJSONText(raw) {
  try {
    const obj = JSON.parse(raw);
    const out = [];
    const walk = (v) => {
      if (typeof v === 'string') out.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(obj);
    return out.filter(s=>s.trim()).join('\n');
  } catch { return raw; }
}

function formatFileSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(1) + ' MB';
}

// ── Translate button wiring ───────────────────────────────────────────────────
translateBtn.addEventListener('click', doTranslate);
translateBtnM.addEventListener('click', doTranslate);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doTranslate(); }
});

// ── Main translate dispatcher ─────────────────────────────────────────────────
async function doTranslate() {
  if (isTranslating) return;
  const text = inputText.value.trim();
  if (!text) { showToast('សូមសរសេរអត្ថបទ!'); inputText.focus(); return; }

  isTranslating = true;
  setLoadingState(true);

  const src = sourceLang.value;
  const tgt = targetLang.value;

  try {
    if (parsedBlocks && parsedBlocks.length > 0) {
      // ── Structured mode: translate block by block, keep timestamps ───────
      await translateBlocks(parsedBlocks, src, tgt);
    } else {
      // ── Plain text mode ───────────────────────────────────────────────────
      const result = await translatePlainText(text, src, tgt);
      displayPlainResult(result.translation, result.detectedLang);
    }
  } catch (err) {
    console.error(err);
    outputText.innerHTML = `<div class="placeholder-output" style="color:#FF6584;">
      <i class="fas fa-circle-exclamation"></i>
      <p>មានបញ្ហា! សូមសាកល្បងម្ដងទៀត</p>
      <small style="font-size:11px;opacity:0.6;">${err.message}</small></div>`;
    showToast('មានបញ្ហា! សូមព្យាយាមម្ដងទៀត');
  } finally {
    isTranslating = false;
    setLoadingState(false);
  }
}

// ── Core single-text translator (tries Google → fallback MyMemory) ────────────
async function translateSingleText(text, src, tgt) {
  // ── Primary: Google Translate unofficial (no key, no daily limit) ──────────
  try {
    const sl = (src === 'auto' || !src) ? 'auto' : src;
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tgt}&dt=t&q=${encodeURIComponent(text)}`;
    const res  = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      // Response format: [[[translated, original], ...], ...]
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const translated = data[0]
          .filter(seg => Array.isArray(seg) && seg[0])
          .map(seg => seg[0])
          .join('');
        if (translated && translated.trim()) return translated.trim();
      }
    }
  } catch { /* fall through to MyMemory */ }

  // ── Fallback: MyMemory API ─────────────────────────────────────────────────
  try {
    const from     = (!src || src === 'auto') ? 'zh-CN' : src;
    const langPair = `${from}|${tgt}`;
    const url  = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`;
    const res  = await fetch(url);
    const data = await res.json();
    if ((data.responseStatus == 200 || data.responseStatus == '200') && data.responseData.translatedText) {
      return data.responseData.translatedText.trim();
    }
  } catch { /* ignore */ }

  return text; // last resort: return original
}

// ── Block-by-block translation (subtitle files) ───────────────────────────────
async function translateBlocks(blocks, src, tgt) {
  const total = blocks.length;
  translatedBlocks = [];

  outputText.innerHTML = `
    <div id="progressWrap" style="padding:16px 0;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
        <i class="fas fa-spinner fa-spin" style="color:var(--primary-light);font-size:18px;"></i>
        <span id="progressLabel" style="font-family:'Noto Sans Khmer',sans-serif;font-size:14px;color:var(--text);">
          កំពុងបកប្រែ 0 / ${total}...
        </span>
      </div>
      <div style="background:var(--bg-input);border-radius:999px;height:8px;overflow:hidden;">
        <div id="progressBar" style="height:100%;width:0%;background:linear-gradient(90deg,var(--primary),var(--accent));border-radius:999px;transition:width 0.3s ease;"></div>
      </div>
      <p id="progressEst" style="font-size:12px;color:var(--text-muted);margin-top:8px;font-family:'Noto Sans Khmer',sans-serif;"></p>
    </div>`;

  const label   = document.getElementById('progressLabel');
  const bar     = document.getElementById('progressBar');
  const est     = document.getElementById('progressEst');
  const started = Date.now();

  // ── Batch: group blocks whose combined text fits under 800 chars ────────────
  // Google Translate handles up to ~5000 chars but we keep batches small
  // to preserve newline alignment when splitting the response back.
  const CHAR_LIMIT = 800;
  let groupStart = 0;

  while (groupStart < total) {
    // Build group
    let groupText = '';
    let groupEnd  = groupStart;
    const blockTexts = [];

    while (groupEnd < total) {
      const bt = blocks[groupEnd].lines.join(' ');
      const candidate = groupText ? groupText + '\n' + bt : bt;
      if (candidate.length > CHAR_LIMIT && groupEnd > groupStart) break;
      groupText = candidate;
      blockTexts.push(bt);
      groupEnd++;
      if (groupEnd - groupStart >= 15) break; // max 15 blocks per request
    }

    const groupSize = groupEnd - groupStart;

    // Translate the whole group as one request
    const translatedGroup = await translateSingleText(groupText, src, tgt);

    // Split result back — one line per block
    const resultLines = translatedGroup.split('\n');

    for (let j = 0; j < groupSize; j++) {
      const block = blocks[groupStart + j];
      let tText   = (resultLines[j] || '').trim();

      // If line is empty or suspiciously same as source → retry this block alone
      if (!tText || tText === blockTexts[j]) {
        tText = await translateSingleText(blockTexts[j], src, tgt);
        await sleep(100);
      }

      translatedBlocks.push({
        ...block,
        translatedLines: tText ? [tText] : block.lines
      });
    }

    // Progress
    const done    = groupEnd;
    const pct     = Math.round((done / total) * 100);
    bar.style.width = pct + '%';
    label.textContent = `កំពុងបកប្រែ ${done} / ${total} blocks...`;
    const elapsed = (Date.now() - started) / 1000;
    const speed   = elapsed > 0 ? done / elapsed : 1;
    const remain  = Math.round((total - done) / speed);
    est.textContent = `${pct}%${remain > 0 ? ` · ~${remain > 60 ? Math.round(remain/60)+' នាទី' : remain+' វិ'}` : ' · ✓'}`;

    groupStart = groupEnd;
    if (groupStart < total) await sleep(150);
  }

  const preview = translatedBlocks
    .map(b => `${b.index}\n${b.timestamp}\n${b.translatedLines.join('\n')}`)
    .join('\n\n');
  lastTranslatedText = translatedBlocks.map(b => b.translatedLines.join(' ')).join('\n');
  outputText.innerHTML = `<div class="fade-in" style="white-space:pre-wrap;font-size:13px;max-height:360px;overflow-y:auto;">${escapeHTML(preview)}</div>`;
  detectedLang.textContent = `${total} blocks · ✓`;
  showToast(`✓ បកប្រែរួច ${total} blocks!`);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Plain text translation ────────────────────────────────────────────────────
async function translatePlainText(text, src, tgt) {
  const chunks  = splitTextChunks(text, 800);
  const results = [];
  for (const chunk of chunks) {
    const translated = await translateSingleText(chunk, src, tgt);
    results.push(translated);
    if (chunks.length > 1) await sleep(100);
  }
  return { translation: results.join('\n'), detectedLang: '' };
}

function displayPlainResult(translation, detected) {
  lastTranslatedText = translation;
  outputText.innerHTML = `<div class="fade-in" style="white-space:pre-wrap;">${escapeHTML(translation)}</div>`;
  if (detected) detectedLang.textContent = `ភាសា: ${getLangName(detected)}`;
  showToast('បកប្រែបានជោគជ័យ! ✓');
}

function splitTextChunks(text, max) {
  if (text.length <= max) return [text];
  const chunks = [];
  const lines  = text.split('\n');
  let cur = '';
  for (const line of lines) {
    if ((cur + '\n' + line).length <= max) { cur += (cur ? '\n' : '') + line; }
    else { if (cur) chunks.push(cur); cur = line; }
  }
  if (cur) chunks.push(cur);
  return chunks.filter(c => c.trim());
}

function getLangName(code) {
  const map = {
    en:'🇬🇧 អង់គ្លេស', zh:'🇨🇳 ចិន', 'zh-CN':'🇨🇳 ចិន', 'zh-TW':'🇹🇼 ចិន',
    th:'🇹🇭 ថៃ', vi:'🇻🇳 វៀតណាម', ja:'🇯🇵 ជប៉ុន', ko:'🇰🇷 កូរ៉េ',
    fr:'🇫🇷 បារាំង', de:'🇩🇪 អាល្លឺម៉ង់', es:'🇪🇸 អេស្ប៉ាញ', ru:'🇷🇺 រុស្ស៊ី',
    km:'🇰🇭 ខ្មែរ', ar:'🇸🇦 អារ៉ាប់',
  };
  const c = code.toLowerCase();
  return map[c] || map[c.split('-')[0]] || code;
}

// ── Export Modal ──────────────────────────────────────────────────────────────
downloadBtn.addEventListener('click', () => {
  if (!lastTranslatedText && !translatedBlocks) { showToast('មិនទាន់មានលទ្ធផល!'); return; }
  const base = currentFileName ? currentFileName.replace(/\.[^.]+$/, '') + '_km' : 'translated_km';
  exportFileName.value = base;
  exportModal.classList.add('open');
});
modalClose.addEventListener('click', () => exportModal.classList.remove('open'));
exportModal.addEventListener('click', (e) => { if (e.target === exportModal) exportModal.classList.remove('open'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') exportModal.classList.remove('open'); });

document.querySelectorAll('.export-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const fmt  = btn.dataset.format;
    const name = exportFileName.value.trim() || 'translated_km';
    exportFile(fmt, name, btn);
  });
});

function exportFile(format, baseName, btn) {
  let content  = '';
  let mimeType = 'text/plain;charset=utf-8';
  let ext      = format;

  if (format === 'srt') {
    // Use real timestamps if we have them
    content = translatedBlocks ? rebuildSRT(translatedBlocks) : buildSRTFromText(lastTranslatedText);
  } else if (format === 'vtt') {
    content = translatedBlocks ? rebuildVTT(translatedBlocks) : buildVTTFromText(lastTranslatedText);
  } else if (format === 'ass') {
    content = translatedBlocks ? rebuildASS(translatedBlocks) : buildASSFromText(lastTranslatedText);
  } else if (format === 'sub') {
    content = buildSUBFromText(lastTranslatedText);
  } else if (format === 'csv') {
    content  = buildCSV(translatedBlocks || lastTranslatedText);
    mimeType = 'text/csv;charset=utf-8';
  } else {
    content = lastTranslatedText;
  }

  const bom  = '\uFEFF';
  const blob = new Blob([bom + content], { type: mimeType });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${baseName}.${ext}`; a.click();
  URL.revokeObjectURL(url);

  btn.classList.add('downloaded');
  setTimeout(() => btn.classList.remove('downloaded'), 800);
  showToast(`✓ ទាញយក ${baseName}.${ext} បានជោគជ័យ!`);
  setTimeout(() => exportModal.classList.remove('open'), 1000);
}

// ── Rebuild subtitle files WITH original timestamps ───────────────────────────

// SRT with real timestamps from parsed blocks
function rebuildSRT(blocks) {
  return blocks.map(b =>
    `${b.index}\n${b.timestamp}\n${b.translatedLines.join('\n')}`
  ).join('\n\n') + '\n';
}

// VTT with real timestamps
function rebuildVTT(blocks) {
  let out = 'WEBVTT\n\n';
  blocks.forEach(b => {
    out += `${b.index}\n${b.timestamp}\n${b.translatedLines.join('\n')}\n\n`;
  });
  return out;
}

// ASS with real timestamps
function rebuildASS(blocks) {
  const header = `[Script Info]\nTitle: MLK Translate\nScriptType: v4.00+\n\n` +
    `[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Default,Noto Sans Khmer,36,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,0,2,10,10,30,1\n\n` +
    `[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  const dialogues = blocks.map(b => {
    const parts = b.timestamp.split(' --> ');
    const start = (parts[0] || '0:00:00.00').trim();
    const end   = (parts[1] || '0:00:03.00').trim();
    return `Dialogue: 0,${start},${end},Default,,0,0,0,,${b.translatedLines.join('\\N')}`;
  }).join('\n');
  return header + dialogues + '\n';
}

// ── Fallback builders (no original timestamps) ────────────────────────────────
function buildSRTFromText(text) {
  const lines = text.split('\n').filter(l=>l.trim());
  return lines.map((line, i) => {
    const s = formatSRTTime(i * 3);
    const e = formatSRTTime(i * 3 + 3);
    return `${i+1}\n${s} --> ${e}\n${line}`;
  }).join('\n\n') + '\n';
}

function buildVTTFromText(text) {
  const lines = text.split('\n').filter(l=>l.trim());
  let out = 'WEBVTT\n\n';
  lines.forEach((line, i) => {
    const s = formatVTTTime(i*3);
    const e = formatVTTTime(i*3+3);
    out += `${i+1}\n${s} --> ${e}\n${line}\n\n`;
  });
  return out;
}

function buildASSFromText(text) {
  return rebuildASS(text.split('\n').filter(l=>l.trim()).map((line,i) => ({
    index: String(i+1),
    timestamp: `${formatASSTime(i*3)} --> ${formatASSTime(i*3+3)}`,
    translatedLines: [line]
  })));
}

function buildSUBFromText(text) {
  return text.split('\n').filter(l=>l.trim()).map((line, i) => {
    const s = i * 75;
    return `{${s}}{${s+75}}${line}`;
  }).join('\n');
}

function buildCSV(source) {
  let rows = 'Index,Timestamp,Text\n';
  if (Array.isArray(source)) {
    source.forEach((b,i) => {
      const escaped = b.translatedLines.join(' ').replace(/"/g,'""');
      rows += `${i+1},"${b.timestamp}","${escaped}"\n`;
    });
  } else {
    source.split('\n').filter(l=>l.trim()).forEach((line,i) => {
      rows += `${i+1},,"${line.replace(/"/g,'""')}"\n`;
    });
  }
  return rows;
}

// ── Time formatters ───────────────────────────────────────────────────────────
function formatSRTTime(s) {
  const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sc=s%60;
  return `${pad(h)}:${pad(m)}:${pad(sc)},000`;
}
function formatVTTTime(s) {
  const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sc=s%60;
  return `${pad(h)}:${pad(m)}:${pad(sc)}.000`;
}
function formatASSTime(s) {
  const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sc=s%60;
  return `${h}:${pad(m)}:${pad(sc)}.00`;
}
function pad(n){ return String(n).padStart(2,'0'); }

// ── UI helpers ────────────────────────────────────────────────────────────────
function setLoadingState(loading) {
  if (loading) {
    translateBtn.classList.add('loading');
    translateBtn.querySelector('i').className = 'fas fa-spinner';
    translateBtnM.innerHTML = '<i class="fas fa-spinner fa-spin"></i> កំពុងបកប្រែ...';
    translateBtnM.disabled = true;
  } else {
    translateBtn.classList.remove('loading');
    translateBtn.querySelector('i').className = 'fas fa-wand-magic-sparkles';
    translateBtnM.innerHTML = '<i class="fas fa-wand-magic-sparkles"></i> បកប្រែ';
    translateBtnM.disabled = false;
  }
}

inputText.addEventListener('input', () => { charCount.textContent = inputText.value.length; });
inputText.addEventListener('paste', () => { setTimeout(() => { charCount.textContent = inputText.value.length; }, 10); });

clearBtn.addEventListener('click', () => {
  inputText.value = ''; charCount.textContent = '0'; lastTranslatedText = '';
  parsedBlocks = null; translatedBlocks = null;
  outputText.innerHTML = `<div class="placeholder-output"><i class="fas fa-globe"></i><p>លទ្ធផលបកប្រែនឹងបង្ហាញនៅទីនេះ...</p></div>`;
  detectedLang.textContent = ''; inputText.focus();
});

pasteBtn.addEventListener('click', async () => {
  try {
    const t = await navigator.clipboard.readText();
    inputText.value = t; charCount.textContent = t.length; inputText.focus();
    showToast('បានបិទភ្ជាប់!');
  } catch { showToast('មិនអាចបិទភ្ជាប់បានទេ'); }
});

copyBtn.addEventListener('click', () => {
  if (!lastTranslatedText) return;
  navigator.clipboard.writeText(lastTranslatedText).then(() => {
    copySuccess.classList.remove('hidden');
    showToast('បានចម្លង!');
    setTimeout(() => copySuccess.classList.add('hidden'), 2500);
  });
});

swapBtn.addEventListener('click', () => {
  if (sourceLang.value === 'auto') { showToast('សូមជ្រើសភាសាប្រភពជាក់លាក់!'); return; }
  const s = sourceLang.value, t = targetLang.value;
  sourceLang.value = t; targetLang.value = s;
  if (lastTranslatedText) { inputText.value = lastTranslatedText; charCount.textContent = lastTranslatedText.length; }
  showToast('បានប្តូរភាសា!');
});

speakInputBtn.addEventListener('click', () => {
  const t = inputText.value.trim();
  if (!t) { showToast('គ្មានអត្ថបទ!'); return; }
  speak(t, sourceLang.value === 'auto' ? 'en' : sourceLang.value);
});
speakOutputBtn.addEventListener('click', () => {
  if (!lastTranslatedText) { showToast('គ្មានអត្ថបទ!'); return; }
  speak(lastTranslatedText, targetLang.value);
});
function speak(text, lang) {
  if (!window.speechSynthesis) { showToast('Browser មិនគាំទ្រ TTS'); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = 0.9; u.pitch = 1;
  window.speechSynthesis.speak(u);
  showToast('កំពុងបញ្ចេញសំឡេង...');
}

let toastTimer;
function showToast(msg) {
  toast.textContent = msg; toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function escapeHTML(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}

window.addEventListener('load', () => {
  setTimeout(() => showToast('ស្វាគមន៍មក MLK Translate! 🎉'), 800);
});
