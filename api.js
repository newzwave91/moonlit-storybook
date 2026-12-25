// 구독 AI용 동화 프롬프트 생성, 원고 자동 파싱, ElevenLabs 음성 합성 전용 모듈

export const DURATION_PRESETS = {
  5: { pages: 8, minCharsPerPage: 200, maxCharsPerPage: 245, label: '약 5분' },
  7: { pages: 10, minCharsPerPage: 225, maxCharsPerPage: 270, label: '약 7분' },
  10: { pages: 12, minCharsPerPage: 250, maxCharsPerPage: 295, label: '약 10분' }
};

const VALID_MOODS = new Set([
  'night_sky', 'forest', 'ocean', 'snow', 'lantern', 'meadow', 'dawn', 'cozy_room'
]);

const DEFAULT_MOOD_CYCLE = [
  'night_sky', 'cozy_room', 'lantern', 'forest', 'meadow', 'ocean', 'snow', 'dawn'
];

export function buildSubscriptionPrompt({ topic, audience, durationMin, heroName, extraNote }) {
  const preset = DURATION_PRESETS[durationMin] || DURATION_PRESETS[7];
  const audienceGuide = audience === 'adult'
    ? '대상: 하루를 마친 어른을 위한 서정적이고 잔잔한 힐링·수면 동화. 느린 호흡과 오감 묘사(바람, 차 향기, 불빛, 숨결)로 마음을 고요하게 풀어 주세요.'
    : '대상: 잠자리에 누운 어린이를 위한 따뜻한 구연동화. 부드러운 해요체와 다정한 의성어·의태어를 섞어 포근하게 잠드는 결말로 써 주세요.';

  const lines = [
    '아래 조건에 맞춰 일레븐랩스(ElevenLabs) 목소리로 낭독할 한국어 오디오 동화책을 써 주세요.',
    '',
    `- 주제: ${topic || '잠들지 못하는 아기 구름의 별빛 여행'}`,
    `- ${audienceGuide}`,
    heroName ? `- 주인공 이름: ${heroName}` : '- 주인공 이름: 주제에 어울리는 다정한 이름으로 지어 주세요.',
    `- 전체 길이: 정확히 ${preset.pages}쪽 (총 낭독 시간 약 ${durationMin}분 분량)`,
    `- 페이지당 글자 수: 공백 포함 ${preset.minCharsPerPage}자~${preset.maxCharsPerPage}자`,
    extraNote ? `- 추가 요청: ${extraNote}` : '',
    '',
    '작성 규칙:',
    '1. 목소리로 읽어 줄 원고이므로 마크다운 기호(*, #, **), 괄호 속 지시문, em 대시(—)를 넣지 마세요.',
    '2. 반드시 아래 형식을 그대로 지켜서 출력하고, 앞뒤 설명 문장은 붙이지 마세요.',
    '',
    '출력 형식:',
    '제목: 동화책 제목',
    '한줄소개: 짧은 한 줄 소개',
    '',
    '=== 1쪽 | 소제목 | night_sky ===',
    '첫 번째 페이지 본문 (2~3문단)',
    '',
    '=== 2쪽 | 소제목 | lantern ===',
    '두 번째 페이지 본문 (2~3문단)',
    '',
    `(이런 식으로 ${preset.pages}쪽까지 작성. 분위기는 night_sky, forest, ocean, snow, lantern, meadow, dawn, cozy_room 중에서 장면에 맞게 선택)`
  ].filter((line) => line !== '');

  return lines.join('\n');
}

function cleanNarrationText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[*#`_~]/g, '')
    .replace(/—/g, ', ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function inferMoodFromText(text, idx) {
  const s = String(text || '');
  if (/바다|파도|고래|물결|등대|호수/.test(s)) return 'ocean';
  if (/숲|나무|다람쥐|부엉이|산길|솔바람/.test(s)) return 'forest';
  if (/눈송이|눈사람|겨울|눈이|북극곰|하얀 눈/.test(s)) return 'snow';
  if (/등불|촛불|난로|따뜻한 불빛|랜턴|모닥불/.test(s)) return 'lantern';
  if (/새벽|아침|햇살|동틀/.test(s)) return 'dawn';
  if (/창문|이불|방안|다락방|찻집|오두막/.test(s)) return 'cozy_room';
  if (/들판|꽃|초원|정원|풀잎/.test(s)) return 'meadow';
  return DEFAULT_MOOD_CYCLE[idx % DEFAULT_MOOD_CYCLE.length];
}

// 구독 AI가 써 준 동화(지정 형식 / JSON / 일반 동화 텍스트 모두)를 페이지 단위로 자동 파싱
export function parsePastedStory(rawText, fallbackTopic = '', targetDuration = 7) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  // 1) JSON 형태 붙여넣기 대응
  const strippedFence = trimmed.replace(/^```(?:json|text|markdown)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (strippedFence.startsWith('{') && strippedFence.endsWith('}')) {
    try {
      const obj = JSON.parse(strippedFence);
      if (Array.isArray(obj.pages) && obj.pages.length > 0) {
        return {
          title: String(obj.title || fallbackTopic || '나만의 달빛 동화').trim(),
          subtitle: String(obj.subtitle || '').trim(),
          pages: obj.pages.map((p, i) => ({
            pageNumber: i + 1,
            chapterTitle: String(p.chapterTitle || `${i + 1}장`).trim(),
            text: cleanNarrationText(p.text || ''),
            mood: VALID_MOODS.has(p.mood) ? p.mood : inferMoodFromText(p.text, i),
            imageBlob: null,
            audioBlob: null,
            audioDuration: 0
          })).filter((p) => p.text.length > 0)
        };
      }
    } catch {
      // JSON이 아니면 일반 파서로 진행
    }
  }

  // 2) 지정 구분자(=== 1쪽 | 소제목 | 분위기 ===) 파싱
  const markerRegex = /^={2,}\s*([^\n=]+?)\s*={2,}\s*$/gm;
  const markers = [...strippedFence.matchAll(markerRegex)];

  if (markers.length >= 2) {
    const headerBlock = strippedFence.slice(0, markers[0].index).trim();
    let title = fallbackTopic || '나만의 달빛 동화';
    let subtitle = '';

    const titleMatch = headerBlock.match(/^제목\s*[:：]\s*(.+)$/m);
    if (titleMatch) title = cleanNarrationText(titleMatch[1]);
    const subMatch = headerBlock.match(/^한줄소개\s*[:：]\s*(.+)$/m);
    if (subMatch) subtitle = cleanNarrationText(subMatch[1]);

    const pages = [];
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const start = m.index + m[0].length;
      const end = i + 1 < markers.length ? markers[i + 1].index : strippedFence.length;
      const body = cleanNarrationText(strippedFence.slice(start, end));
      if (!body) continue;

      const metaParts = m[1].split('|').map((s) => s.trim());
      const chapterTitle = metaParts[1] || metaParts[0] || `${pages.length + 1}장`;
      const rawMood = (metaParts[2] || '').toLowerCase();
      const mood = VALID_MOODS.has(rawMood) ? rawMood : inferMoodFromText(body, pages.length);

      pages.push({
        pageNumber: pages.length + 1,
        chapterTitle: cleanNarrationText(chapterTitle),
        text: body,
        mood,
        imageBlob: null,
        audioBlob: null,
        audioDuration: 0
      });
    }

    if (pages.length > 0) {
      return { title, subtitle, pages };
    }
  }

  // 3) 일반 동화 텍스트 자동 분할 (문단 단위로 220~280자 안팎 묶기)
  const rawLines = strippedFence.split('\n');
  let title = fallbackTopic || '나만의 달빛 동화';
  let bodyStartIdx = 0;

  const firstLine = rawLines[0]?.trim() || '';
  const explicitTitle = firstLine.match(/^제목\s*[:：]\s*(.+)$/);
  if (explicitTitle) {
    title = cleanNarrationText(explicitTitle[1]);
    bodyStartIdx = 1;
  } else if (firstLine.length > 0 && firstLine.length <= 36 && rawLines.length > 2 && !/[.?!다요]$/.test(firstLine)) {
    title = cleanNarrationText(firstLine);
    bodyStartIdx = 1;
  }

  const bodyText = rawLines.slice(bodyStartIdx).join('\n').trim();
  const paragraphs = bodyText
    .split(/\n\s*\n/)
    .map((p) => cleanNarrationText(p))
    .filter(Boolean);

  if (!paragraphs.length) return null;

  const preset = DURATION_PRESETS[targetDuration] || DURATION_PRESETS[7];
  const totalChars = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const idealChunk = Math.max(180, Math.min(280, Math.round(totalChars / Math.max(4, Math.min(preset.pages, Math.ceil(totalChars / 220))))));

  const chunks = [];
  let buf = '';
  for (const para of paragraphs) {
    if (buf && buf.length + para.length + 2 > idealChunk * 1.2) {
      chunks.push(buf);
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
  }
  if (buf) chunks.push(buf);

  const pages = chunks.map((text, idx) => ({
    pageNumber: idx + 1,
    chapterTitle: `${idx + 1}번째 장면`,
    text,
    mood: inferMoodFromText(text, idx),
    imageBlob: null,
    audioBlob: null,
    audioDuration: 0
  }));

  return { title, subtitle: '', pages };
}

export function compressImageFile(file, maxWidth = 1024, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('이미지 변환 실패'))),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이미지 파일을 읽지 못했습니다.'));
    };
    img.src = url;
  });
}

export async function fetchElevenVoicesAndQuota(apiKey) {
  if (!apiKey) throw new Error('ElevenLabs API 키를 먼저 입력해 주세요.');
  const headers = { 'xi-api-key': apiKey };

  const [voicesRes, subRes] = await Promise.all([
    fetch('https://api.elevenlabs.io/v1/voices', { headers }),
    fetch('https://api.elevenlabs.io/v1/user/subscription', { headers }).catch(() => null)
  ]);

  const voicesData = await voicesRes.json().catch(() => ({}));
  if (!voicesRes.ok) {
    throw new Error(voicesData?.detail?.message || `ElevenLabs 인증 실패 (${voicesRes.status})`);
  }

  let quotaText = '';
  if (subRes && subRes.ok) {
    const sub = await subRes.json().catch(() => null);
    if (sub && typeof sub.character_limit === 'number' && typeof sub.character_count === 'number') {
      const remaining = Math.max(0, sub.character_limit - sub.character_count);
      quotaText = `남은 크레딧 ${remaining.toLocaleString('ko-KR')}자`;
    }
  }

  const voices = (voicesData.voices || []).map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category || 'premade',
    preview_url: v.preview_url || '',
    labels: v.labels || {}
  }));

  voices.sort((a, b) => {
    const rank = (cat) => (cat === 'cloned' ? 0 : cat === 'generated' ? 1 : 2);
    return rank(a.category) - rank(b.category) || a.name.localeCompare(b.name);
  });

  return { voices, quotaText };
}

export async function generateElevenPageAudio({
  apiKey,
  voiceId,
  modelId,
  text,
  previousText,
  nextText,
  stability = 0.55,
  similarity = 0.78,
  signal
}) {
  if (!apiKey) throw new Error('ElevenLabs API 키가 설정되지 않았습니다.');
  if (!voiceId) throw new Error('일레븐랩스 목소리를 선택하거나 Voice ID를 입력해 주세요.');

  const resolvedModel = modelId || 'eleven_multilingual_v2';
  const payload = {
    text,
    model_id: resolvedModel,
    voice_settings: {
      stability: Number(stability),
      similarity_boost: Number(similarity),
      style: 0.15,
      use_speaker_boost: true
    }
  };

  if (resolvedModel !== 'eleven_v3') {
    if (previousText) payload.previous_text = previousText.slice(-300);
    if (nextText) payload.next_text = nextText.slice(0, 300);
  }

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': apiKey
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    const msg = errJson?.detail?.message || errJson?.detail || `ElevenLabs 녹음 실패 (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  const blob = await res.blob();
  const duration = await measureAudioDuration(blob);
  return { blob, duration };
}

export function measureAudioDuration(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.src = '';
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}
