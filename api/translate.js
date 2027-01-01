/* 소통 — 초대 코드 번역 프록시 (Vercel Serverless Function · CommonJS · 의존성 0)
 *
 * Vercel 환경변수:
 *   GEMINI_API_KEY  (필수) Google AI Studio Gemini 키 — 서버 안에서만 쓰고 클라이언트로 절대 내보내지 않는다.
 *   BETA_CODE       (필수) 지인 초대 코드. 쉼표(,)로 여러 개를 넣을 수 있고, 앞뒤 공백·대소문자는 무시한다.
 *   ADMIN_CODE      (선택) 관리자(내 테스트) 코드. 이 코드로 오면 한도 없음 · 모델 자유(ALLOWED_MODELS).
 *   DAILY_LIMIT     (선택) 지인 전체 하루 호출 한도. 기본 1500.
 *   PERSON_LIMIT    (선택) 지인 한 명(코드)당 하루 호출 한도. 기본 500.
 *
 * 요청: POST /api/translate  JSON { inviteCode, mode: 'audio'|'text', model, payload }
 *   payload 는 Gemini generateContent 요청 본문(system_instruction/contents/generationConfig)이다.
 * 응답: Gemini 응답 JSON을 그대로 돌려준다. 응답 헤더 X-Daily-Remaining / X-Daily-Limit 포함.
 *
 * 한도 카운터는 서버 메모리(웜 인스턴스)에만 있어 콜드 스타트 때 0으로 돌아갈 수 있다.
 * 그래서 Google AI Studio / Google Cloud 에서 월 지출 한도(예산 알림·상한)도 함께 걸어 두길 권한다.
 */
'use strict';

var GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
var ALLOWED_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-helium'];
var DEFAULT_MODEL = 'gemini-helium';
var DEFAULT_DAILY_LIMIT = 1500;
var DEFAULT_PERSON_LIMIT = 500;
var MAX_BODY_BYTES = 8 * 1024 * 1024; // 오디오 base64 포함 요청 상한(약 8MB)
var MAX_OUTPUT_TOKENS = 1024;
var UPSTREAM_TIMEOUT_MS = 25000;

/* ───────── 날짜(KST) · 일일 카운터 ───────── */
function kstDay() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function counter() {
  var g = globalThis;
  if (!g.__sotongDaily || typeof g.__sotongDaily !== 'object') g.__sotongDaily = { day: '', count: 0 };
  var c = g.__sotongDaily;
  var today = kstDay();
  if (c.day !== today || typeof c.count !== 'number' || c.count < 0) { c.day = today; c.count = 0; }
  return c;
}

function dailyLimit() {
  var n = parseInt(process.env.DAILY_LIMIT, 10);
  if (isFinite(n) && n > 0) return n;
  return DEFAULT_DAILY_LIMIT;
}

function personLimit() {
  var n = parseInt(process.env.PERSON_LIMIT, 10);
  if (isFinite(n) && n > 0) return n;
  return DEFAULT_PERSON_LIMIT;
}

/* 사람별(코드별) 하루 카운터 — 서버 메모리 */
function personCount(code) {
  var g = globalThis;
  if (!g.__sotongDailyByCode || typeof g.__sotongDailyByCode !== 'object') g.__sotongDailyByCode = { day: '', counts: {} };
  var c = g.__sotongDailyByCode;
  var today = kstDay();
  if (c.day !== today || !c.counts || typeof c.counts !== 'object') { c.day = today; c.counts = {}; }
  var key = String(code || '').trim().toLowerCase();
  var n = c.counts[key];
  return (typeof n === 'number' && n > 0) ? n : 0;
}

function addPersonCount(code) {
  var g = globalThis;
  personCount(code); // 오늘 날짜·구조 보정
  var c = g.__sotongDailyByCode;
  var key = String(code || '').trim().toLowerCase();
  c.counts[key] = personCount(code) + 1;
  return c.counts[key];
}

/* ───────── 초대 코드 ───────── */
function normalizeCodes(raw) {
  return String(raw || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
}

function codeOk(input) {
  var codes = normalizeCodes(process.env.BETA_CODE);
  if (!codes.length) return false;
  var v = String(input || '').trim().toLowerCase();
  if (!v) return false;
  for (var i = 0; i < codes.length; i++) {
    if (codes[i] === v) return true;
  }
  return false;
}

function adminOk(input) {
  var codes = normalizeCodes(process.env.ADMIN_CODE);
  if (!codes.length) return false;
  var v = String(input || '').trim().toLowerCase();
  if (!v) return false;
  for (var i = 0; i < codes.length; i++) {
    if (codes[i] === v) return true;
  }
  return false;
}

/* ───────── 응답 도우미 ───────── */
function sendJson(res, status, obj, extra) {
  var headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Sotong-Proxy': '1'
  };
  if (extra) {
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) headers[k] = extra[k];
    }
  }
  res.statusCode = status;
  for (var h in headers) res.setHeader(h, headers[h]);
  res.end(JSON.stringify(obj));
}

function fail(res, status, message, extra) {
  sendJson(res, status, { error: { message: message } }, extra);
}

function sameOrigin(req) {
  var origin = req.headers && (req.headers.origin || req.headers.Origin);
  if (!origin) return true; // 같은 출처 요청은 Origin이 없을 수 있음
  var host = (req.headers && (req.headers.host || req.headers['x-forwarded-host'])) || '';
  host = String(host).split(',')[0].trim();
  if (!host) return false;
  try {
    return new URL(String(origin)).host === host;
  } catch (e) {
    return false;
  }
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === 'string') {
        try { resolve(JSON.parse(req.body)); } catch (e) { reject(new Error('bad_json')); }
      } else if (Buffer.isBuffer(req.body)) {
        try { resolve(JSON.parse(req.body.toString('utf8') || '{}')); } catch (e) { reject(new Error('bad_json')); }
      } else {
        resolve(req.body);
      }
      return;
    }
    var chunks = [];
    var size = 0;
    var done = false;
    req.on('data', function (ch) {
      if (done) return;
      size += ch.length;
      if (size > MAX_BODY_BYTES) {
        done = true;
        reject(new Error('too_large'));
        try { req.destroy(); } catch (e) {}
        return;
      }
      chunks.push(ch);
    });
    req.on('end', function () {
      if (done) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('bad_json')); }
    });
    req.on('error', function () { if (!done) { done = true; reject(new Error('read_error')); } });
  });
}

/* ───────── 요청 본문 정리(허용된 필드만 · 크기/토큰 상한) ───────── */
function cleanParts(parts) {
  var out = [];
  for (var i = 0; i < parts.length && i < 8; i++) {
    var part = parts[i];
    if (!part || typeof part !== 'object') return null;
    var inl = part.inline_data || part.inlineData;
    if (inl && typeof inl === 'object') {
      var data = inl.data;
      var mime = inl.mime_type || inl.mimeType;
      if (typeof data !== 'string' || !data) return null;
      if (typeof mime !== 'string' || !/^audio\/[a-z0-9.+-]+$/i.test(mime)) return null;
      out.push({ inline_data: { mime_type: mime, data: data } });
    } else if (typeof part.text === 'string') {
      out.push({ text: part.text });
    } else {
      return null; // 허용하지 않는 파트
    }
  }
  return out.length ? out : null;
}

function cleanPayload(payload, mode) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  var out = {};
  var sys = payload.system_instruction || payload.systemInstruction;
  if (sys && typeof sys === 'object' && Array.isArray(sys.parts)) {
    var sp = cleanParts(sys.parts);
    if (!sp) return null;
    for (var s = 0; s < sp.length; s++) { if (typeof sp[s].text !== 'string') return null; }
    out.system_instruction = { parts: sp };
  }
  if (!Array.isArray(payload.contents) || !payload.contents.length || payload.contents.length > 4) return null;

  var hasAudio = false;
  var hasText = false;
  var contents = [];
  for (var i = 0; i < payload.contents.length; i++) {
    var c = payload.contents[i];
    if (!c || typeof c !== 'object' || !Array.isArray(c.parts) || !c.parts.length) return null;
    var parts = cleanParts(c.parts);
    if (!parts) return null;
    for (var j = 0; j < parts.length; j++) {
      if (parts[j].inline_data) hasAudio = true;
      if (typeof parts[j].text === 'string' && parts[j].text) hasText = true;
    }
    contents.push({ role: c.role === 'model' ? 'model' : 'user', parts: parts });
  }
  out.contents = contents;

  if (mode === 'audio' && !hasAudio) return null;
  if (mode === 'text' && (!hasText || hasAudio || !out.system_instruction)) return null;

  var gen = { maxOutputTokens: 512 };
  var pg = payload.generationConfig;
  if (pg && typeof pg === 'object') {
    if (typeof pg.temperature === 'number' && isFinite(pg.temperature)) gen.temperature = Math.max(0, Math.min(1.5, pg.temperature));
    if (typeof pg.topP === 'number' && isFinite(pg.topP)) gen.topP = Math.max(0, Math.min(1, pg.topP));
    var mot = parseInt(pg.maxOutputTokens, 10);
    if (isFinite(mot) && mot > 0) gen.maxOutputTokens = Math.min(MAX_OUTPUT_TOKENS, mot);
    if (typeof pg.responseMimeType === 'string' && /^[a-z]+\/[a-z0-9.+-]+$/i.test(pg.responseMimeType)) gen.responseMimeType = pg.responseMimeType;
    if (pg.thinkingConfig && typeof pg.thinkingConfig === 'object' && typeof pg.thinkingConfig.thinkingLevel === 'string'
        && /^(minimal|low|medium|high)$/i.test(pg.thinkingConfig.thinkingLevel)) {
      gen.thinkingConfig = { thinkingLevel: pg.thinkingConfig.thinkingLevel };
    }
  }
  out.generationConfig = gen;
  return out;
}

/* ───────── 핸들러 ───────── */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'POST 요청만 받을 수 있어요.');
  }
  if (!sameOrigin(req)) {
    return fail(res, 403, '이 주소에서는 요청할 수 없어요.');
  }

  var apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail(res, 500, '서버에 GEMINI_API_KEY가 설정되지 않았어요. Vercel 환경변수를 확인해 주세요.');
  }
  if (!normalizeCodes(process.env.BETA_CODE).length && !normalizeCodes(process.env.ADMIN_CODE).length) {
    return fail(res, 500, '서버에 BETA_CODE(초대 코드)가 설정되지 않았어요. Vercel 환경변수를 확인해 주세요.');
  }

  var body;
  try {
    body = await readBody(req);
  } catch (e) {
    if (e && e.message === 'too_large') return fail(res, 413, '요청이 너무 커요.');
    return fail(res, 400, '요청 본문을 읽지 못했어요.');
  }
  if (!body || typeof body !== 'object') return fail(res, 400, '요청 형식이 올바르지 않아요.');

  var isAdmin = adminOk(body.inviteCode);
  if (!isAdmin && !codeOk(body.inviteCode)) {
    return fail(res, 401, '초대 코드가 맞지 않아요. 다시 확인해 주세요.');
  }

  var mode = (body.mode === 'audio') ? 'audio' : (body.mode === 'text' ? 'text' : '');
  if (!mode) return fail(res, 400, '요청 형식이 올바르지 않아요.');

  var requestedModel = ALLOWED_MODELS.indexOf(String(body.model || '')) !== -1 ? String(body.model) : DEFAULT_MODEL;
  var model = isAdmin ? requestedModel : DEFAULT_MODEL;

  var payload = cleanPayload(body.payload, mode);
  if (!payload) return fail(res, 400, '요청 형식이 올바르지 않아요.');

  var dailyHeaders = { 'X-Sotong-Tier': isAdmin ? 'admin' : 'guest' };
  if (!isAdmin) {
    var limit = dailyLimit();
    var c = counter();
    var plimit = personLimit();
    var pcount = personCount(body.inviteCode);
    if (pcount >= plimit) {
      return fail(res, 429, '오늘 지인 테스트 통역 한도(' + plimit + '회)를 다 썼어요. 내일 다시 시도해 주세요.', {
        'X-Sotong-Tier': 'guest',
        'X-Daily-Remaining': '0',
        'X-Daily-Limit': String(plimit)
      });
    }
    if (c.count >= limit) {
      return fail(res, 429, '오늘 지인 테스트 통역 한도(' + limit + '회)를 다 썼어요. 내일 다시 시도해 주세요.', {
        'X-Sotong-Tier': 'guest',
        'X-Daily-Remaining': '0',
        'X-Daily-Limit': String(limit)
      });
    }
    c.count += 1;
    addPersonCount(body.inviteCode);
    var remaining = Math.max(0, Math.min(plimit - pcount - 1, limit - c.count));
    dailyHeaders['X-Daily-Remaining'] = String(remaining);
    dailyHeaders['X-Daily-Limit'] = String(plimit);
  }

  var url = GEMINI_BASE + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
  var ctrl = new AbortController();
  var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, UPSTREAM_TIMEOUT_MS);
  var upRes;
  var upText = '';
  try {
    upRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    upText = await upRes.text();
  } catch (err) {
    clearTimeout(timer);
    if (err && err.name === 'AbortError') return fail(res, 504, '통역 응답이 너무 늦어요. 다시 시도해 주세요.', dailyHeaders);
    return fail(res, 502, '통역 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', dailyHeaders);
  }
  clearTimeout(timer);

  if (upRes.ok) {
    res.statusCode = upRes.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    if (dailyHeaders['X-Daily-Remaining'] !== undefined) res.setHeader('X-Daily-Remaining', dailyHeaders['X-Daily-Remaining']);
    if (dailyHeaders['X-Daily-Limit'] !== undefined) res.setHeader('X-Daily-Limit', dailyHeaders['X-Daily-Limit']);
    res.setHeader('X-Sotong-Tier', isAdmin ? 'admin' : 'guest');
    res.setHeader('X-Sotong-Model', model);
    return res.end(upText || '{}');
  }

  var upData = null;
  try { upData = JSON.parse(upText); } catch (e2) { upData = null; }
  var apiMsg = (upData && upData.error && upData.error.message) ? String(upData.error.message) : '';

  if (upRes.status === 429) {
    return fail(res, 429, '지금 통역 요청이 몰려요. 잠시 후 다시 시도해 주세요.', dailyHeaders);
  }
  if (upRes.status === 400 && /api key/i.test(apiMsg)) {
    return fail(res, 502, '서버의 Gemini API 키에 문제가 있어요. 관리자에게 알려 주세요.', dailyHeaders);
  }
  if (upRes.status === 401 || upRes.status === 403) {
    return fail(res, 502, '서버의 Gemini API 키 권한에 문제가 있어요. 관리자에게 알려 주세요.', dailyHeaders);
  }
  if (upRes.status === 404) {
    return fail(res, 502, '지금 설정된 모델을 쓸 수 없어요. 관리자에게 알려 주세요.', dailyHeaders);
  }
  if (upRes.status === 400) {
    var shortMsg = apiMsg ? apiMsg.slice(0, 120) : '다시 시도해 주세요.';
    return fail(res, 400, (mode === 'audio' ? '오디오 형식/요청 오류: ' : '요청에 문제가 있어요: ') + shortMsg, dailyHeaders);
  }
  if (upRes.status >= 500) {
    return fail(res, 502, '통역 서버가 잠시 바빠요. 다시 시도해 주세요.', dailyHeaders);
  }
  return fail(res, 502, '통역 요청에 실패했어요 (' + upRes.status + '). 다시 시도해 주세요.', dailyHeaders);
};
