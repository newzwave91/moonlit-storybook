import {
  saveBook,
  getBook,
  getAllBooks,
  deleteBook,
  getStorageSummary,
  exportLibraryJson,
  importLibraryJson
} from './db.js';
import { AmbientEngine } from './ambient.js';
import {
  buildSubscriptionPrompt,
  parsePastedStory,
  compressImageFile,
  fetchElevenVoicesAndQuota,
  generateElevenPageAudio
} from './api.js';

const SETTINGS_KEY = 'moonlit_storybook_settings_v2';
const UNLOCK_KEY = 'moonlit_storybook_unlocked_v1';
// SHA-256 해시 (원본 비밀번호는 소스에 평문 저장하지 않음)
const PASSCODE_HASH = 'd8bf7c0692b65c30a98810b352a47cc3e44eaeb6d5bc05e0e5b5b7d53e643c2f';

const DEFAULT_SETTINGS = {
  elevenKey: '',
  elevenModel: 'eleven_multilingual_v2',
  voiceId: '',
  customVoiceId: '',
  voices: [],
  stability: 0.55,
  similarity: 0.78,
  readerTheme: 'night',
  fontSize: 'md'
};

const TOPIC_SUGGESTIONS = {
  kids: [
    '잠들지 못하는 아기 구름이 밤하늘 별빛 기차를 타고 포근한 꿈을 찾아가는 이야기',
    '별을 주워 모으는 작은 다람쥐가 숲속 친구들에게 달빛 이불을 나눠 주는 밤',
    '말을 거는 파란 고래와 함께 바닷속 유리 도서관으로 떠나는 조용한 모험',
    '밤에만 열리는 다락방 우체국에서 잃어버린 인형의 편지를 배달하는 꼬마 부엉이',
    '눈 오는 겨울밤, 따뜻한 코코아 냄새를 따라 찾아온 아기 북극곰과 눈사람의 약속'
  ],
  adult: [
    '비 오는 금요일 밤, 바다가 보이는 작은 심야 찻집에서 따뜻한 우롱차를 마시며 마음을 내려놓는 이야기',
    '오래된 숲속 등대에 머물며 파도 소리와 별빛 아래 지나간 계절을 천천히 정리하는 어느 밤',
    '새벽 눈이 조용히 내리는 시골 기차역 대합실에서 따뜻한 난로 곁에 앉아 쉬어 가는 여행자',
    '잠들지 않는 도시의 옥상 온실에서 밤에만 피는 달맞이꽃을 돌보는 정원사의 고요한 하루 끝',
    '잔잔한 호수 위 나무 오두막에서 모닥불 소리를 들으며 아무 걱정 없이 깊게 잠드는 밤'
  ]
};

const MOOD_THEMES = {
  night_sky: {
    bg: 'linear-gradient(165deg, #10182b 0%, #1d2b4a 58%, #2a3554 100%)',
    svg: '<circle cx="290" cy="78" r="28" fill="#f5d28b" opacity="0.9"/><circle cx="302" cy="70" r="24" fill="#131d34"/><circle cx="88" cy="64" r="2.2" fill="#f7e6bf" opacity="0.8"/><circle cx="152" cy="46" r="1.6" fill="#f7e6bf" opacity="0.65"/><circle cx="220" cy="92" r="1.8" fill="#f7e6bf" opacity="0.7"/><circle cx="348" cy="120" r="1.5" fill="#f7e6bf" opacity="0.6"/><path d="M0 245 Q110 205 215 232 T400 218 L400 300 L0 300 Z" fill="#0d1322" opacity="0.78"/>'
  },
  forest: {
    bg: 'linear-gradient(165deg, #0f1d22 0%, #183236 55%, #234241 100%)',
    svg: '<circle cx="305" cy="74" r="24" fill="#ecd59b" opacity="0.82"/><path d="M0 245 L55 168 L108 245 Z" fill="#0c1a1d" opacity="0.82"/><path d="M72 252 L140 148 L210 252 Z" fill="#102327" opacity="0.88"/><path d="M225 255 L292 162 L360 255 Z" fill="#0c1a1d" opacity="0.8"/><rect x="0" y="236" width="400" height="64" fill="#0a1417"/>'
  },
  ocean: {
    bg: 'linear-gradient(165deg, #0e1a2e 0%, #173352 58%, #214969 100%)',
    svg: '<circle cx="200" cy="112" r="30" fill="#f4d79b" opacity="0.85"/><ellipse cx="200" cy="196" rx="85" ry="6" fill="#f4d79b" opacity="0.22"/><path d="M0 192 Q100 180 200 192 T400 192 L400 300 L0 300 Z" fill="#10233a" opacity="0.85"/><path d="M0 226 Q110 214 220 226 T400 222 L400 300 L0 300 Z" fill="#0b1728" opacity="0.9"/>'
  },
  snow: {
    bg: 'linear-gradient(165deg, #162033 0%, #273752 58%, #3c4f6b 100%)',
    svg: '<circle cx="90" cy="72" r="2.5" fill="#f4f7fb" opacity="0.7"/><circle cx="170" cy="108" r="2" fill="#f4f7fb" opacity="0.65"/><circle cx="265" cy="64" r="2.8" fill="#f4f7fb" opacity="0.8"/><circle cx="322" cy="128" r="2" fill="#f4f7fb" opacity="0.6"/><circle cx="130" cy="162" r="1.8" fill="#f4f7fb" opacity="0.55"/><path d="M0 228 Q125 196 245 224 T400 214 L400 300 L0 300 Z" fill="#dce5f0" opacity="0.18"/><path d="M0 248 Q160 226 400 246 L400 300 L0 300 Z" fill="#eef3f8" opacity="0.22"/>'
  },
  lantern: {
    bg: 'linear-gradient(165deg, #1b1722 0%, #2e2329 58%, #47322c 100%)',
    svg: '<circle cx="200" cy="148" r="78" fill="#e8a74c" opacity="0.18"/><circle cx="200" cy="148" r="38" fill="#f3be68" opacity="0.32"/><rect x="184" y="122" width="32" height="48" rx="10" fill="#f8d892" opacity="0.9"/><line x1="200" y1="0" x2="200" y2="122" stroke="#b99768" stroke-width="2" opacity="0.55"/>'
  },
  meadow: {
    bg: 'linear-gradient(165deg, #182330 0%, #243b42 56%, #31514c 100%)',
    svg: '<circle cx="295" cy="82" r="22" fill="#f4dc9e" opacity="0.82"/><path d="M0 228 Q120 192 240 220 T400 206 L400 300 L0 300 Z" fill="#182d2b" opacity="0.85"/><path d="M0 250 Q150 228 400 244 L400 300 L0 300 Z" fill="#101f1e" opacity="0.92"/>'
  },
  dawn: {
    bg: 'linear-gradient(165deg, #1c2238 0%, #3d3552 50%, #7d5b5e 100%)',
    svg: '<circle cx="200" cy="212" r="56" fill="#f5c686" opacity="0.45"/><path d="M0 218 Q130 204 260 216 T400 210 L400 300 L0 300 Z" fill="#1b1c2d" opacity="0.88"/>'
  },
  cozy_room: {
    bg: 'linear-gradient(165deg, #1c1923 0%, #2d2430 58%, #433235 100%)',
    svg: '<rect x="132" y="64" width="136" height="122" rx="12" fill="#17243b" stroke="#856b53" stroke-width="5"/><circle cx="222" cy="104" r="14" fill="#f5d593" opacity="0.88"/><line x1="200" y1="64" x2="200" y2="186" stroke="#856b53" stroke-width="4"/><line x1="132" y1="126" x2="268" y2="126" stroke="#856b53" stroke-width="4"/>'
  }
};

const PLAYBACK_RATES = [0.85, 0.95, 1.0, 1.1];
const FONT_SIZES = ['sm', 'md', 'lg'];
const FONT_SIZE_LABELS = { sm: '작게', md: '보통', lg: '크게' };

let settings = loadSettings();
let currentAudience = 'kids';
let currentDuration = 7;
let activeGeneration = null;

const ambient = new AmbientEngine();
let readerBook = null;
let readerPageIndex = 0;
let readerAudioUrl = null;
let readerImageUrl = null;
let autoTurnEnabled = true;
let rateIndex = 2;
let sleepTimerId = null;
let sleepTimerMode = '0';
let wakeLock = null;
let libraryThumbUrls = [];

const $ = (id) => document.getElementById(id);
const storyAudio = $('storyAudio');
const previewAudio = $('previewAudio');

// SHA-256 해시 (Web Crypto 우선)
async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isUnlocked() {
  return localStorage.getItem(UNLOCK_KEY) === PASSCODE_HASH;
}

function unlockApp() {
  $('lockOverlay').hidden = true;
  $('appShell').hidden = false;
}

function lockApp() {
  localStorage.removeItem(UNLOCK_KEY);
  $('appShell').hidden = true;
  $('lockOverlay').hidden = false;
  $('lockInput').value = '';
  $('lockError').hidden = true;
  $('lockInput').focus();
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function persistSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  updateConnectionBadges();
  populateVoiceSelects();
}

function getEffectiveVoiceId() {
  const quickVal = $('quickVoiceSelect')?.value?.trim();
  return quickVal || settings.customVoiceId.trim() || settings.voiceId.trim();
}

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3000);
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function totalBookDuration(book) {
  return (book.pages || []).reduce((sum, p) => sum + (Number(p.audioDuration) || 0), 0);
}

function estimateBookDurationMinutes(book) {
  const realSec = totalBookDuration(book);
  if (realSec > 20) {
    return `${Math.max(1, Math.round(realSec / 60))}분 (${formatTime(realSec)})`;
  }
  const chars = (book.pages || []).reduce((s, p) => s + (p.text || '').length, 0);
  return `약 ${Math.max(1, Math.round(chars / 290))}분`;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === `panel-${tabName}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    if (btn.classList.contains('nav-link') || btn.classList.contains('bottom-tab')) {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    }
  });
  if (tabName === 'library') {
    renderLibrary();
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function updateConnectionBadges() {
  const hasKey = Boolean(settings.elevenKey.trim());
  const hasVoice = Boolean(settings.customVoiceId.trim() || settings.voiceId.trim());
  const ready = hasKey && hasVoice;

  const badge = $('headerKeyStatus');
  badge.textContent = ready ? '일레븐랩스 연결됨' : '일레븐랩스 설정';
  badge.classList.toggle('is-ready', ready);
  badge.classList.toggle('is-missing', !ready);

  const notice = $('setupNotice');
  const noticeText = $('setupNoticeText');
  if (!hasKey) {
    notice.hidden = false;
    noticeText.textContent = '목소리를 녹음하려면 설정에서 일레븐랩스 API 키를 먼저 입력해 주세요.';
  } else if (!hasVoice) {
    notice.hidden = false;
    noticeText.textContent = '설정에서 내 목소리 불러오기를 눌러 낭독할 목소리를 골라 주세요.';
  } else {
    notice.hidden = true;
  }
}

function populateVoiceSelects() {
  const voices = settings.voices || [];
  const mainSel = $('voiceSelect');
  const quickSel = $('quickVoiceSelect');

  const buildOptions = (sel, includeEmpty) => {
    sel.innerHTML = '';
    if (!voices.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = settings.customVoiceId
        ? `직접 입력된 Voice ID 사용 중 (${settings.customVoiceId.slice(0, 8)}...)`
        : '설정에서 내 목소리를 먼저 불러오세요';
      sel.appendChild(opt);
      return;
    }
    if (includeEmpty) {
      const def = document.createElement('option');
      def.value = '';
      def.textContent = '설정된 기본 목소리 사용';
      sel.appendChild(def);
    }
    voices.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voice_id;
      const catLabel = v.category === 'cloned' ? '내 클론' : v.category === 'generated' ? '생성' : '기본';
      opt.textContent = `${v.name} (${catLabel})`;
      sel.appendChild(opt);
    });
  };

  buildOptions(mainSel, false);
  buildOptions(quickSel, true);

  if (settings.voiceId && voices.some((v) => v.voice_id === settings.voiceId)) {
    mainSel.value = settings.voiceId;
  } else if (voices.length) {
    settings.voiceId = voices[0].voice_id;
    mainSel.value = settings.voiceId;
  }

  const selectedVoice = voices.find((v) => v.voice_id === mainSel.value);
  $('btnPreviewVoice').disabled = !(selectedVoice && selectedVoice.preview_url);
}

function hydrateSettingsUI() {
  $('elevenKeyInput').value = settings.elevenKey;
  $('elevenModelSelect').value = settings.elevenModel;
  $('customVoiceIdInput').value = settings.customVoiceId;
  $('stabilityRange').value = settings.stability;
  $('stabilityVal').textContent = Number(settings.stability).toFixed(2);
  $('similarityRange').value = settings.similarity;
  $('similarityVal').textContent = Number(settings.similarity).toFixed(2);
  populateVoiceSelects();
  updateConnectionBadges();
}

function setSegmentedValue(controlId, value) {
  const root = $(controlId);
  if (!root) return;
  root.querySelectorAll('.seg-option').forEach((btn) => {
    const active = btn.dataset.value === String(value);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function bindSegmented(controlId, onChange) {
  const root = $(controlId);
  if (!root) return;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-option');
    if (!btn) return;
    setSegmentedValue(controlId, btn.dataset.value);
    onChange(btn.dataset.value);
  });
}

function readSettingsFromForm() {
  settings.elevenKey = $('elevenKeyInput').value.trim();
  settings.elevenModel = $('elevenModelSelect').value;
  settings.voiceId = $('voiceSelect').value || settings.voiceId;
  settings.customVoiceId = $('customVoiceIdInput').value.trim();
  settings.stability = Number($('stabilityRange').value);
  settings.similarity = Number($('similarityRange').value);
}

// 클립보드 복사 유틸
async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 폴백
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

async function copyStoryPrompt() {
  const topic = $('topicInput').value.trim();
  if (!topic) {
    showToast('먼저 동화 주제를 적거나 추천받기를 눌러 주세요.');
    $('topicInput').focus();
    return false;
  }
  const prompt = buildSubscriptionPrompt({
    topic,
    audience: currentAudience,
    durationMin: currentDuration,
    heroName: $('heroNameInput').value.trim(),
    extraNote: $('extraNoteInput').value.trim()
  });
  await copyTextToClipboard(prompt);
  return true;
}

function updatePastePreview() {
  const raw = $('storyPasteInput').value.trim();
  const info = $('pastePreviewInfo');
  if (!raw) {
    info.classList.remove('is-valid');
    info.textContent = '동화를 붙여넣으면 페이지 수와 예상 낭독 시간이 자동으로 계산됩니다.';
    return null;
  }
  const parsed = parsePastedStory(raw, $('topicInput').value.trim(), currentDuration);
  if (!parsed || !parsed.pages.length) {
    info.classList.remove('is-valid');
    info.textContent = '동화 본문을 인식하지 못했습니다. 내용을 확인해 주세요.';
    return null;
  }
  const chars = parsed.pages.reduce((sum, p) => sum + p.text.length, 0);
  const estMin = Math.floor(chars / 290);
  const estSec = Math.round(((chars % 290) / 290) * 60);
  info.classList.add('is-valid');
  info.textContent = `제목: ${parsed.title} · ${parsed.pages.length}쪽 · ${chars.toLocaleString('ko-KR')}자 · 예상 낭독 약 ${estMin}분 ${estSec}초`;
  return parsed;
}

function updateGenUI({ title, status, percent }) {
  if (title !== undefined) $('genTitle').textContent = title;
  if (status !== undefined) $('genStatus').textContent = status;
  if (percent !== undefined) {
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    $('genPercent').textContent = `${p}%`;
    $('genProgressFill').style.width = `${p}%`;
    $('genProgressRail').setAttribute('aria-valuenow', String(p));
  }
}

// 일레븐랩스 녹음 파이프라인
async function startAudioRecording(event) {
  event.preventDefault();
  if (activeGeneration?.running) {
    showToast('이미 동화책을 녹음하고 있습니다.');
    return;
  }

  const parsed = updatePastePreview();
  if (!parsed) {
    showToast('구독 AI가 써 준 동화 원고를 먼저 붙여넣어 주세요.');
    $('storyPasteInput').focus();
    return;
  }

  const voiceId = getEffectiveVoiceId();
  if (!settings.elevenKey.trim() || !voiceId) {
    showToast('설정에서 일레븐랩스 API 키와 목소리를 먼저 연결해 주세요.');
    switchTab('settings');
    return;
  }

  const bookId = `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const book = {
    id: bookId,
    createdAt: Date.now(),
    topic: $('topicInput').value.trim() || parsed.title,
    audience: currentAudience,
    durationTarget: currentDuration,
    voiceId,
    title: parsed.title,
    subtitle: parsed.subtitle,
    pages: parsed.pages
  };
  await saveBook(book);
  await runBookElevenLabsRecording(book);
}

async function saveTextOnlyBook() {
  const parsed = updatePastePreview();
  if (!parsed) {
    showToast('저장할 동화 원고를 먼저 붙여넣어 주세요.');
    $('storyPasteInput').focus();
    return;
  }
  const book = {
    id: `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    topic: $('topicInput').value.trim() || parsed.title,
    audience: currentAudience,
    durationTarget: currentDuration,
    voiceId: getEffectiveVoiceId(),
    title: parsed.title,
    subtitle: parsed.subtitle,
    pages: parsed.pages
  };
  await saveBook(book);
  showToast('읽기용 동화책을 내 서재에 저장했습니다.');
  openReader(book.id, 0, false);
}

async function runBookElevenLabsRecording(book) {
  const voiceId = getEffectiveVoiceId() || book.voiceId;
  const controller = new AbortController();
  activeGeneration = { controller, bookId: book.id, running: true };

  $('btnGenerate').disabled = true;
  $('generationBox').hidden = false;
  $('btnListenNow').hidden = true;
  $('btnCancelGen').textContent = '녹음 중단';

  const totalPages = book.pages.length;
  updateGenUI({
    title: `「${book.title}」 목소리 녹음 중`,
    status: `1 / ${totalPages}쪽을 일레븐랩스 목소리로 녹음하고 있습니다.`,
    percent: 4
  });
  $('generationBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  try {
    for (let i = 0; i < totalPages; i++) {
      if (controller.signal.aborted) break;
      const page = book.pages[i];
      if (page.audioBlob instanceof Blob) {
        updateGenUI({ percent: ((i + 1) / totalPages) * 100 });
        continue;
      }

      updateGenUI({
        title: `「${book.title}」 목소리 녹음 중`,
        status: `${i + 1} / ${totalPages}쪽을 일레븐랩스 목소리로 녹음하고 있습니다.`,
        percent: (i / totalPages) * 100
      });

      const audioRes = await generateElevenPageAudio({
        apiKey: settings.elevenKey.trim(),
        voiceId,
        modelId: settings.elevenModel,
        text: page.text,
        previousText: i > 0 ? book.pages[i - 1].text : '',
        nextText: i < totalPages - 1 ? book.pages[i + 1].text : '',
        stability: settings.stability,
        similarity: settings.similarity,
        signal: controller.signal
      });
      page.audioBlob = audioRes.blob;
      page.audioDuration = audioRes.duration;
      await saveBook(book);
      syncLiveReaderBook(book);

      if (i === 0) {
        $('btnListenNow').hidden = false;
        $('btnListenNow').textContent = '완성된 첫 페이지부터 바로 듣기';
        $('btnListenNow').onclick = () => openReader(book.id, 0, true);
      }
    }

    if (controller.signal.aborted) {
      updateGenUI({
        title: '녹음을 중단했습니다',
        status: '지금까지 녹음된 페이지는 내 서재에 저장되었습니다. 나중에 이어서 녹음할 수 있습니다.'
      });
      showToast('녹음을 중단했습니다.');
    } else {
      const realSec = totalBookDuration(book);
      updateGenUI({
        title: `「${book.title}」 완성`,
        status: `총 ${totalPages}쪽 · 실제 낭독 길이 ${formatTime(realSec)}의 동화책이 내 서재에 저장되었습니다.`,
        percent: 100
      });
      $('btnListenNow').hidden = false;
      $('btnListenNow').textContent = '동화책 펼치고 듣기';
      $('btnListenNow').onclick = () => openReader(book.id, 0, true);
      $('btnCancelGen').textContent = '진행 창 닫기';
      showToast('동화책 녹음이 완성되었습니다.');
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {
      console.error(err);
      updateGenUI({
        title: '녹음 중 오류가 발생했습니다',
        status: err?.message || '일레븐랩스 API 키와 남은 크레딧을 확인해 주세요.'
      });
      $('btnListenNow').hidden = false;
      $('btnListenNow').textContent = '저장된 동화책 열어 보기';
      $('btnListenNow').onclick = () => openReader(book.id, 0, false);
      showToast(err?.message || '녹음 중 오류가 발생했습니다.');
    }
  } finally {
    activeGeneration = null;
    $('btnGenerate').disabled = false;
  }
}

function syncLiveReaderBook(updatedBook) {
  if (!readerBook || readerBook.id !== updatedBook.id) return;
  const hadAudio = Boolean(readerBook.pages[readerPageIndex]?.audioBlob);
  readerBook = updatedBook;
  const curPage = readerBook.pages[readerPageIndex];
  if (!hadAudio && curPage?.audioBlob) {
    loadReaderPageAudio(curPage, false);
  }
}

async function resumeIncompleteBook(bookId) {
  if (activeGeneration?.running) {
    showToast('이미 다른 동화를 녹음 중입니다.');
    return;
  }
  const book = await getBook(bookId);
  if (!book) return;
  const voiceId = getEffectiveVoiceId() || book.voiceId;
  if (!settings.elevenKey.trim() || !voiceId) {
    showToast('설정에서 일레븐랩스 키와 목소리를 먼저 연결해 주세요.');
    switchTab('settings');
    return;
  }
  switchTab('create');
  await runBookElevenLabsRecording(book);
}

// 내 서재 렌더링
async function renderLibrary() {
  libraryThumbUrls.forEach((u) => URL.revokeObjectURL(u));
  libraryThumbUrls = [];

  const query = $('librarySearch').value.trim().toLowerCase();
  const books = await getAllBooks();
  const filtered = query
    ? books.filter((b) =>
        (b.title || '').toLowerCase().includes(query) ||
        (b.topic || '').toLowerCase().includes(query)
      )
    : books;

  const listEl = $('libraryList');
  const emptyEl = $('libraryEmpty');
  listEl.innerHTML = '';

  if (filtered.length === 0) {
    emptyEl.hidden = false;
    if (books.length > 0 && query) {
      emptyEl.querySelector('.empty-title').textContent = '검색 결과가 없습니다.';
      emptyEl.querySelector('.empty-desc').textContent = '다른 단어로 찾아보거나 검색어를 비워 보세요.';
    } else {
      emptyEl.querySelector('.empty-title').textContent = '아직 만든 동화책이 없습니다.';
      emptyEl.querySelector('.empty-desc').textContent = '구독 중인 AI로 동화를 만들어 붙여넣으면 나만의 오디오 동화책이 서재에 쌓입니다.';
    }
  } else {
    emptyEl.hidden = true;
    for (const book of filtered) {
      const row = document.createElement('article');
      row.className = 'book-row';

      const thumb = document.createElement('div');
      thumb.className = 'book-thumb';
      thumb.addEventListener('click', () => openReader(book.id, 0, false));

      const coverPage = (book.pages || []).find((p) => p.imageBlob instanceof Blob);
      if (coverPage) {
        const imgUrl = URL.createObjectURL(coverPage.imageBlob);
        libraryThumbUrls.push(imgUrl);
        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = book.title;
        thumb.appendChild(img);
      } else {
        const mood = MOOD_THEMES[book.pages?.[0]?.mood] || MOOD_THEMES.night_sky;
        const art = document.createElement('div');
        art.className = 'book-thumb-art';
        art.style.background = mood.bg;
        art.textContent = book.audience === 'adult' ? '힐링' : '동화';
        thumb.appendChild(art);
      }

      const info = document.createElement('div');
      info.className = 'book-info';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'book-title-btn';
      titleBtn.textContent = book.title;
      titleBtn.addEventListener('click', () => openReader(book.id, 0, false));

      const audioCount = (book.pages || []).filter((p) => p.audioBlob instanceof Blob).length;
      const totalPages = (book.pages || []).length;
      const audienceLabel = book.audience === 'adult' ? '어른 힐링' : '아이 동화';
      const meta = document.createElement('p');
      meta.className = 'book-meta';
      meta.textContent = `${audienceLabel} · ${totalPages}쪽 · ${estimateBookDurationMinutes(book)} · 음성 ${audioCount}/${totalPages} · ${formatDate(book.createdAt)}`;

      const excerpt = document.createElement('p');
      excerpt.className = 'book-excerpt';
      excerpt.textContent = book.subtitle || book.pages?.[0]?.text || book.topic;

      const actions = document.createElement('div');
      actions.className = 'book-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'book-action-btn';
      openBtn.textContent = audioCount > 0 ? '열고 듣기' : '읽기';
      openBtn.addEventListener('click', () => openReader(book.id, 0, audioCount > 0));
      actions.appendChild(openBtn);

      if (audioCount < totalPages) {
        const resumeBtn = document.createElement('button');
        resumeBtn.type = 'button';
        resumeBtn.className = 'book-action-btn muted';
        resumeBtn.textContent = '남은 페이지 녹음하기';
        resumeBtn.addEventListener('click', () => resumeIncompleteBook(book.id));
        actions.appendChild(resumeBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'book-action-btn danger';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`「${book.title}」 동화책을 삭제할까요?`)) return;
        await deleteBook(book.id);
        showToast('동화책을 삭제했습니다.');
        renderLibrary();
      });
      actions.appendChild(delBtn);

      info.append(titleBtn, meta, excerpt, actions);
      row.append(thumb, info);
      listEl.appendChild(row);
    }
  }

  $('storageInfo').textContent = await getStorageSummary();
}

// 리더
async function openReader(bookId, startIndex = 0, autoplay = false) {
  const book = await getBook(bookId);
  if (!book || !book.pages?.length) {
    showToast('동화책을 열 수 없습니다.');
    return;
  }

  readerBook = book;
  readerPageIndex = Math.max(0, Math.min(startIndex, book.pages.length - 1));

  const overlay = $('readerOverlay');
  overlay.dataset.readerTheme = settings.readerTheme || 'night';
  overlay.hidden = false;
  document.body.classList.add('no-scroll');

  applyFontSize();
  renderReaderPage(autoplay);
  requestWakeLock();
}

function closeReader() {
  stopStoryAudio();
  ambient.setMode('off');
  $('ambientSelect').value = 'off';
  clearSleepTimer();
  releaseWakeLock();

  if (readerImageUrl) {
    URL.revokeObjectURL(readerImageUrl);
    readerImageUrl = null;
  }
  $('readerOverlay').hidden = true;
  document.body.classList.remove('no-scroll');
  readerBook = null;
}

function renderReaderArt(page) {
  const imgEl = $('readerArtImg');
  const fallbackEl = $('readerArtFallback');

  if (readerImageUrl) {
    URL.revokeObjectURL(readerImageUrl);
    readerImageUrl = null;
  }

  if (page.imageBlob instanceof Blob) {
    readerImageUrl = URL.createObjectURL(page.imageBlob);
    imgEl.src = readerImageUrl;
    imgEl.alt = page.chapterTitle || readerBook.title;
    imgEl.hidden = false;
    fallbackEl.hidden = true;
  } else {
    imgEl.hidden = true;
    fallbackEl.hidden = false;
    const mood = MOOD_THEMES[page.mood] || MOOD_THEMES.night_sky;
    fallbackEl.style.background = mood.bg;
    fallbackEl.innerHTML = `<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${mood.svg}</svg>`;
  }
}

function renderReaderPage(autoplay = false) {
  if (!readerBook) return;
  const pages = readerBook.pages;
  const page = pages[readerPageIndex];
  if (!page) return;

  $('readerBookTitle').textContent = readerBook.title;
  $('readerPageCounter').textContent = `${readerPageIndex + 1} / ${pages.length}`;
  $('readerChapterTitle').textContent = page.chapterTitle || `${readerPageIndex + 1}장`;
  $('readerText').textContent = page.text || '';
  $('readerStage').scrollTop = 0;

  $('btnPrevPage').disabled = readerPageIndex === 0;
  $('btnNextPage').disabled = readerPageIndex === pages.length - 1;

  renderReaderArt(page);
  loadReaderPageAudio(page, autoplay);
  updateMediaSession(page);
}

function loadReaderPageAudio(page, autoplay) {
  if (readerAudioUrl) {
    URL.revokeObjectURL(readerAudioUrl);
    readerAudioUrl = null;
  }
  storyAudio.pause();
  $('audioSeekBar').value = 0;
  $('audioCurrentTime').textContent = '0:00';
  $('audioDuration').textContent = page.audioDuration ? formatTime(page.audioDuration) : '0:00';
  setPlayButtonState(false);

  const hintEl = $('playerHint');

  if (page.audioBlob instanceof Blob) {
    hintEl.hidden = true;
    readerAudioUrl = URL.createObjectURL(page.audioBlob);
    storyAudio.src = readerAudioUrl;
    storyAudio.playbackRate = PLAYBACK_RATES[rateIndex];
    storyAudio.volume = 1;
    storyAudio.load();
    if (autoplay) {
      storyAudio.play().then(() => {
        setPlayButtonState(true);
      }).catch(() => {
        hintEl.textContent = '재생 버튼을 눌러 목소리를 시작해 주세요.';
        hintEl.hidden = false;
      });
    }
  } else {
    storyAudio.removeAttribute('src');
    storyAudio.load();
    hintEl.textContent = activeGeneration?.running && activeGeneration.bookId === readerBook.id
      ? '이 페이지 목소리를 녹음하는 중입니다. 잠시 뒤 자동으로 준비됩니다.'
      : '이 페이지 목소리가 아직 없습니다. 위의 다시 녹음 버튼을 눌러 만들 수 있습니다.';
    hintEl.hidden = false;
  }
}

function stopStoryAudio() {
  storyAudio.pause();
  setPlayButtonState(false);
}

function setPlayButtonState(playing) {
  $('iconPlay').hidden = playing;
  $('iconPause').hidden = !playing;
  $('readerArtFrame').classList.toggle('is-playing', playing);
  ambient.setDucked(playing);
}

function togglePlayPause() {
  if (!readerBook) return;
  const page = readerBook.pages[readerPageIndex];
  if (!page?.audioBlob) {
    showToast('이 페이지에 아직 음성이 없습니다.');
    return;
  }
  if (storyAudio.paused) {
    if ($('ambientSelect').value !== 'off' && ambient.mode === 'off') {
      ambient.setMode($('ambientSelect').value);
    }
    storyAudio.playbackRate = PLAYBACK_RATES[rateIndex];
    storyAudio.play().then(() => {
      $('playerHint').hidden = true;
      setPlayButtonState(true);
    }).catch(() => {
      showToast('오디오를 재생하지 못했습니다. 다시 눌러 주세요.');
    });
  } else {
    storyAudio.pause();
    setPlayButtonState(false);
  }
}

function goToPage(nextIndex, keepPlaying = false) {
  if (!readerBook) return;
  if (nextIndex < 0 || nextIndex >= readerBook.pages.length) return;
  readerPageIndex = nextIndex;
  renderReaderPage(keepPlaying);
}

function updateMediaSession(page) {
  if (!('mediaSession' in navigator) || !readerBook) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `${readerBook.title} (${readerPageIndex + 1}/${readerBook.pages.length}쪽)`,
      artist: page.chapterTitle || '달빛동화',
      album: readerBook.audience === 'adult' ? '어른 힐링·수면 동화' : '아이 잠자리 동화',
      artwork: [
        { src: readerImageUrl || './icons/icon-512.png', sizes: '512x512', type: 'image/png' }
      ]
    });
    navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('previoustrack', () => goToPage(readerPageIndex - 1, true));
    navigator.mediaSession.setActionHandler('nexttrack', () => goToPage(readerPageIndex + 1, true));
    navigator.mediaSession.setActionHandler('seekbackward', () => {
      storyAudio.currentTime = Math.max(0, storyAudio.currentTime - 10);
    });
    navigator.mediaSession.setActionHandler('seekforward', () => {
      if (Number.isFinite(storyAudio.duration)) {
        storyAudio.currentTime = Math.min(storyAudio.duration, storyAudio.currentTime + 10);
      }
    });
  } catch {
    // 무시
  }
}

function applyFontSize() {
  const el = $('readerText');
  el.classList.remove('size-sm', 'size-lg');
  if (settings.fontSize === 'sm') el.classList.add('size-sm');
  if (settings.fontSize === 'lg') el.classList.add('size-lg');
  $('btnFontSize').textContent = `글자 크기: ${FONT_SIZE_LABELS[settings.fontSize] || '보통'}`;
}

function clearSleepTimer() {
  if (sleepTimerId) {
    clearTimeout(sleepTimerId);
    sleepTimerId = null;
  }
  sleepTimerMode = '0';
  $('btnSleepTimer').textContent = '타이머';
  $('btnSleepTimer').classList.remove('is-active');
}

function setSleepTimer(mode) {
  clearSleepTimer();
  sleepTimerMode = mode;
  document.querySelectorAll('.sheet-opt').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.timer === mode);
  });

  if (mode === '0') {
    $('timerSheetStatus').textContent = '수면 타이머가 꺼져 있습니다.';
    return;
  }

  $('btnSleepTimer').classList.add('is-active');
  if (mode === 'end') {
    $('btnSleepTimer').textContent = '끝나면 꺼짐';
    $('timerSheetStatus').textContent = '지금 듣는 동화가 끝나면 자동으로 멈춥니다.';
    showToast('동화가 끝나면 멈추도록 설정했습니다.');
    return;
  }

  const mins = Number(mode);
  $('btnSleepTimer').textContent = `${mins}분 뒤`;
  $('timerSheetStatus').textContent = `${mins}분 뒤에 목소리가 서서히 잦아들며 멈춥니다.`;
  showToast(`${mins}분 수면 타이머를 켰습니다.`);

  sleepTimerId = setTimeout(() => {
    fadeOutAndStopAll();
    clearSleepTimer();
    showToast('수면 타이머로 재생을 멈췄습니다. 편안한 밤 되세요.');
  }, mins * 60 * 1000);
}

function fadeOutAndStopAll() {
  ambient.fadeOutAndStop(2.5);
  $('ambientSelect').value = 'off';
  const startVol = storyAudio.volume;
  let step = 0;
  const steps = 15;
  const iv = setInterval(() => {
    step += 1;
    storyAudio.volume = Math.max(0, startVol * (1 - step / steps));
    if (step >= steps) {
      clearInterval(iv);
      storyAudio.pause();
      storyAudio.volume = 1;
      setPlayButtonState(false);
    }
  }, 180);
}

async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      wakeLock = null;
    }
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}

async function regenerateCurrentPageAudio() {
  if (!readerBook) return;
  const voiceId = getEffectiveVoiceId() || readerBook.voiceId;
  if (!settings.elevenKey.trim() || !voiceId) {
    showToast('설정에서 일레븐랩스 API 키와 목소리를 먼저 확인해 주세요.');
    return;
  }
  const page = readerBook.pages[readerPageIndex];
  const btn = $('btnRegenPageAudio');
  btn.disabled = true;
  btn.textContent = '녹음 중...';
  try {
    const res = await generateElevenPageAudio({
      apiKey: settings.elevenKey.trim(),
      voiceId,
      modelId: settings.elevenModel,
      text: page.text,
      previousText: readerPageIndex > 0 ? readerBook.pages[readerPageIndex - 1].text : '',
      nextText: readerPageIndex < readerBook.pages.length - 1 ? readerBook.pages[readerPageIndex + 1].text : '',
      stability: settings.stability,
      similarity: settings.similarity
    });
    page.audioBlob = res.blob;
    page.audioDuration = res.duration;
    await saveBook(readerBook);
    loadReaderPageAudio(page, true);
    showToast('이 페이지 목소리를 새로 녹음했습니다.');
  } catch (err) {
    showToast(err?.message || '목소리 녹음에 실패했습니다.');
  } finally {
    btn.disabled = false;
    btn.textContent = '이 페이지 목소리 다시 녹음';
  }
}

function downloadCombinedMp3() {
  if (!readerBook) return;
  const blobs = readerBook.pages.map((p) => p.audioBlob).filter((b) => b instanceof Blob);
  if (!blobs.length) {
    showToast('저장할 녹음 파일이 아직 없습니다.');
    return;
  }
  const combined = new Blob(blobs, { type: 'audio/mpeg' });
  const url = URL.createObjectURL(combined);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${readerBook.title.replace(/[\\/:*?"<>|]/g, '_')}.mp3`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast('동화 전체 MP3 파일을 저장했습니다.');
}

function bindEvents() {
  // 비밀번호 잠금 해제
  $('lockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = $('lockInput').value.trim();
    if (!raw) return;
    try {
      const hashed = await sha256Hex(raw);
      if (hashed === PASSCODE_HASH) {
        localStorage.setItem(UNLOCK_KEY, PASSCODE_HASH);
        $('lockError').hidden = true;
        unlockApp();
      } else {
        $('lockError').hidden = false;
        $('lockInput').select();
      }
    } catch {
      $('lockError').textContent = '보안 연결(HTTPS)에서 열어 주세요.';
      $('lockError').hidden = false;
    }
  });

  $('btnLockNow').addEventListener('click', () => {
    lockApp();
  });

  // 네비게이션
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  $('brandLink').addEventListener('click', (e) => {
    e.preventDefault();
    switchTab('create');
  });

  // 만들기 화면
  bindSegmented('audienceControl', (val) => {
    currentAudience = val;
  });
  bindSegmented('durationControl', (val) => {
    currentDuration = Number(val);
    updatePastePreview();
  });

  $('btnRandomTopic').addEventListener('click', () => {
    const pool = TOPIC_SUGGESTIONS[currentAudience] || TOPIC_SUGGESTIONS.kids;
    const current = $('topicInput').value.trim();
    const candidates = pool.filter((t) => t !== current);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    $('topicInput').value = pick;
    $('topicInput').focus();
  });

  $('btnCopyPrompt').addEventListener('click', async () => {
    const ok = await copyStoryPrompt();
    if (ok) showToast('동화 프롬프트를 복사했습니다. 구독 중인 AI에 붙여넣어 주세요.');
  });

  document.querySelectorAll('[data-ai-url]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await copyStoryPrompt();
      if (!ok) return;
      showToast('프롬프트를 복사했습니다. 열리는 AI 창에 그대로 붙여넣으세요.');
      window.open(btn.dataset.aiUrl, '_blank', 'noopener,noreferrer');
    });
  });

  $('btnPasteClipboard').addEventListener('click', async () => {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      showToast('입력 칸을 길게 눌러 직접 붙여넣어 주세요.');
      $('storyPasteInput').focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        showToast('클립보드가 비어 있습니다.');
        return;
      }
      $('storyPasteInput').value = text;
      updatePastePreview();
      showToast('동화 원고를 붙여넣었습니다.');
    } catch {
      showToast('입력 칸을 길게 눌러 직접 붙여넣어 주세요.');
      $('storyPasteInput').focus();
    }
  });

  $('storyPasteInput').addEventListener('input', () => updatePastePreview());
  $('storyForm').addEventListener('submit', startAudioRecording);
  $('btnSaveTextOnly').addEventListener('click', saveTextOnlyBook);

  $('btnCancelGen').addEventListener('click', () => {
    if (activeGeneration?.running) {
      activeGeneration.controller.abort();
    } else {
      $('generationBox').hidden = true;
    }
  });

  // 서재
  $('librarySearch').addEventListener('input', () => renderLibrary());

  $('btnExportLibrary').addEventListener('click', async () => {
    try {
      showToast('백업 파일을 만드는 중입니다...');
      const json = await exportLibraryJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `달빛동화_서재백업_${formatDate(Date.now()).replace(/\./g, '')}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast('서재 백업 파일을 저장했습니다.');
    } catch (err) {
      showToast('백업 저장 중 오류가 발생했습니다.');
      console.error(err);
    }
  });

  $('importLibraryInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importLibraryJson(text);
      showToast(`동화 ${count}권을 서재로 복원했습니다.`);
      renderLibrary();
    } catch (err) {
      showToast('백업 파일을 읽지 못했습니다.');
      console.error(err);
    } finally {
      e.target.value = '';
    }
  });

  // 설정
  document.querySelectorAll('[data-toggle-secret]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.toggleSecret);
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? '숨김' : '보기';
    });
  });

  $('stabilityRange').addEventListener('input', (e) => {
    $('stabilityVal').textContent = Number(e.target.value).toFixed(2);
  });
  $('similarityRange').addEventListener('input', (e) => {
    $('similarityVal').textContent = Number(e.target.value).toFixed(2);
  });

  $('voiceSelect').addEventListener('change', () => {
    settings.voiceId = $('voiceSelect').value;
    const v = (settings.voices || []).find((x) => x.voice_id === settings.voiceId);
    $('btnPreviewVoice').disabled = !(v && v.preview_url);
  });

  $('btnPreviewVoice').addEventListener('click', () => {
    const v = (settings.voices || []).find((x) => x.voice_id === $('voiceSelect').value);
    if (!v || !v.preview_url) return;
    previewAudio.pause();
    previewAudio.src = v.preview_url;
    previewAudio.play().catch(() => showToast('미리듣기를 재생하지 못했습니다.'));
  });

  $('btnFetchVoices').addEventListener('click', async () => {
    readSettingsFromForm();
    const statusEl = $('elevenStatus');
    statusEl.className = 'inline-status';
    statusEl.textContent = '목소리 목록 불러오는 중...';
    try {
      const { voices, quotaText } = await fetchElevenVoicesAndQuota(settings.elevenKey);
      settings.voices = voices;
      if (!settings.voiceId && voices.length) {
        settings.voiceId = voices[0].voice_id;
      }
      persistSettings();
      statusEl.textContent = `${voices.length}개 목소리 연결됨${quotaText ? ` · ${quotaText}` : ''}`;
      statusEl.classList.add('ok');
    } catch (err) {
      statusEl.textContent = err?.message || '목소리를 불러오지 못했습니다.';
      statusEl.classList.add('err');
    }
  });

  $('btnSaveSettings').addEventListener('click', () => {
    readSettingsFromForm();
    persistSettings();
    showToast('일레븐랩스 설정을 이 기기에 저장했습니다.');
  });

  // 리더
  $('btnCloseReader').addEventListener('click', closeReader);

  $('btnReaderTheme').addEventListener('click', () => {
    settings.readerTheme = settings.readerTheme === 'day' ? 'night' : 'day';
    $('readerOverlay').dataset.readerTheme = settings.readerTheme;
    persistSettings();
  });

  $('btnFontSize').addEventListener('click', () => {
    const idx = (FONT_SIZES.indexOf(settings.fontSize) + 1) % FONT_SIZES.length;
    settings.fontSize = FONT_SIZES[idx];
    applyFontSize();
    persistSettings();
  });

  // 구독 AI에서 만든 그림 파일 페이지에 직접 첨부
  $('pageImageUploadInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !readerBook) return;
    try {
      const blob = await compressImageFile(file);
      readerBook.pages[readerPageIndex].imageBlob = blob;
      await saveBook(readerBook);
      renderReaderArt(readerBook.pages[readerPageIndex]);
      showToast('이 페이지에 삽화 사진을 넣었습니다.');
    } catch (err) {
      showToast(err?.message || '사진을 불러오지 못했습니다.');
    } finally {
      e.target.value = '';
    }
  });

  $('btnRegenPageAudio').addEventListener('click', regenerateCurrentPageAudio);
  $('btnDownloadMp3').addEventListener('click', downloadCombinedMp3);

  $('btnPlayPause').addEventListener('click', togglePlayPause);
  $('btnPrevPage').addEventListener('click', () => goToPage(readerPageIndex - 1, !storyAudio.paused));
  $('btnNextPage').addEventListener('click', () => goToPage(readerPageIndex + 1, !storyAudio.paused));
  $('btnSeekBack').addEventListener('click', () => {
    storyAudio.currentTime = Math.max(0, storyAudio.currentTime - 10);
  });
  $('btnSeekFwd').addEventListener('click', () => {
    if (Number.isFinite(storyAudio.duration)) {
      storyAudio.currentTime = Math.min(storyAudio.duration, storyAudio.currentTime + 10);
    }
  });

  $('btnPlaybackRate').addEventListener('click', () => {
    rateIndex = (rateIndex + 1) % PLAYBACK_RATES.length;
    const rate = PLAYBACK_RATES[rateIndex];
    storyAudio.playbackRate = rate;
    $('btnPlaybackRate').textContent = `속도 ${rate.toFixed(2).replace(/0$/, '')}x`;
  });

  $('btnAutoTurn').addEventListener('click', () => {
    autoTurnEnabled = !autoTurnEnabled;
    $('btnAutoTurn').classList.toggle('is-on', autoTurnEnabled);
    $('btnAutoTurn').textContent = autoTurnEnabled ? '자동 넘김 켜짐' : '자동 넘김 꺼짐';
  });

  $('ambientSelect').addEventListener('change', (e) => {
    ambient.setMode(e.target.value);
    ambient.setDucked(!storyAudio.paused);
  });

  $('btnSleepTimer').addEventListener('click', () => {
    $('timerSheet').hidden = false;
  });
  $('btnCloseTimerSheet').addEventListener('click', () => {
    $('timerSheet').hidden = true;
  });
  $('timerSheet').addEventListener('click', (e) => {
    if (e.target === $('timerSheet')) $('timerSheet').hidden = true;
  });
  document.querySelectorAll('.sheet-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSleepTimer(btn.dataset.timer);
      $('timerSheet').hidden = true;
    });
  });

  storyAudio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(storyAudio.duration)) {
      $('audioDuration').textContent = formatTime(storyAudio.duration);
    }
  });

  storyAudio.addEventListener('timeupdate', () => {
    if (!Number.isFinite(storyAudio.duration) || storyAudio.duration <= 0) return;
    $('audioCurrentTime').textContent = formatTime(storyAudio.currentTime);
    $('audioSeekBar').value = String((storyAudio.currentTime / storyAudio.duration) * 100);
  });

  $('audioSeekBar').addEventListener('input', (e) => {
    if (!Number.isFinite(storyAudio.duration) || storyAudio.duration <= 0) return;
    storyAudio.currentTime = (Number(e.target.value) / 100) * storyAudio.duration;
  });

  storyAudio.addEventListener('ended', () => {
    if (!readerBook) return;
    const isLast = readerPageIndex >= readerBook.pages.length - 1;
    if (autoTurnEnabled && !isLast) {
      const nextPage = readerBook.pages[readerPageIndex + 1];
      goToPage(readerPageIndex + 1, nextPage?.audioBlob instanceof Blob);
      return;
    }
    setPlayButtonState(false);
    if (isLast && sleepTimerMode === 'end') {
      fadeOutAndStopAll();
      clearSleepTimer();
    }
  });

  let touchStartX = 0;
  let touchStartY = 0;
  $('readerStage').addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
    touchStartY = e.changedTouches[0].clientY;
  }, { passive: true });

  $('readerStage').addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && readerPageIndex < (readerBook?.pages.length || 0) - 1) {
        goToPage(readerPageIndex + 1, !storyAudio.paused);
      } else if (dx > 0 && readerPageIndex > 0) {
        goToPage(readerPageIndex - 1, !storyAudio.paused);
      }
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if ($('readerOverlay').hidden) return;
    if (e.key === 'Escape') closeReader();
    if (e.key === 'ArrowLeft') goToPage(readerPageIndex - 1, !storyAudio.paused);
    if (e.key === 'ArrowRight') goToPage(readerPageIndex + 1, !storyAudio.paused);
    if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      togglePlayPause();
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function init() {
  hydrateSettingsUI();
  bindEvents();
  registerServiceWorker();
  if (isUnlocked()) {
    unlockApp();
  } else {
    $('lockInput').focus();
  }
}

init();
