/* 소통 — 초대 코드 확인 (Vercel Serverless Function · CommonJS · 의존성 0)
 *
 * 요청: POST /api/check-code  JSON { inviteCode }
 * 응답: 200 { ok: true, tier: 'admin'|'guest', remaining, limit }  또는  401 { ok: false, error: { message } }
 *
 * v24: ADMIN_CODE(관리자 코드)면 tier 'admin' — 한도 없음 · 모델 자유.
 *      BETA_CODE(지인 초대 코드)면 tier 'guest' — 사람별 PERSON_LIMIT(기본 500)/일 + 전체 DAILY_LIMIT(기본 1500)/일.
 * remaining 은 이 서버 인스턴스의 메모리 카운터 기준 참고값이라
 * 콜드 스타트·다른 인스턴스에서는 실제 남은 횟수와 조금 다를 수 있다.
 */
'use strict';

var DEFAULT_DAILY_LIMIT = 1500;
var DEFAULT_PERSON_LIMIT = 500;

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

function sameOrigin(req) {
  var origin = req.headers && (req.headers.origin || req.headers.Origin);
  if (!origin) return true;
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
      if (size > 65536) { done = true; reject(new Error('too_large')); try { req.destroy(); } catch (e) {} return; }
      chunks.push(ch);
    });
    req.on('end', function () {
      if (done) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('bad_json')); }
    });
    req.on('error', function () { if (!done) { done = true; reject(new Error('read_error')); } });
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { ok: false, error: { message: 'POST 요청만 받을 수 있어요.' } });
  }
  if (!sameOrigin(req)) {
    return sendJson(res, 403, { ok: false, error: { message: '이 주소에서는 요청할 수 없어요.' } });
  }
  if (!normalizeCodes(process.env.BETA_CODE).length && !normalizeCodes(process.env.ADMIN_CODE).length) {
    return sendJson(res, 500, { ok: false, error: { message: '서버에 BETA_CODE(초대 코드)가 설정되지 않았어요. Vercel 환경변수를 확인해 주세요.' } });
  }

  var body;
  try {
    body = await readBody(req);
  } catch (e) {
    return sendJson(res, 400, { ok: false, error: { message: '요청 본문을 읽지 못했어요.' } });
  }
  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { ok: false, error: { message: '요청 형식이 올바르지 않아요.' } });
  }

  if (adminOk(body.inviteCode)) {
    return sendJson(res, 200, { ok: true, tier: 'admin', remaining: null, limit: null }, {
      'X-Sotong-Tier': 'admin'
    });
  }
  if (!codeOk(body.inviteCode)) {
    return sendJson(res, 401, { ok: false, error: { message: '초대 코드가 맞지 않아요. 다시 확인해 주세요.' } });
  }

  var limit = dailyLimit();
  var c = counter();
  var plimit = personLimit();
  var pused = personCount(body.inviteCode);
  var remaining = Math.max(0, Math.min(plimit - pused, limit - c.count));
  return sendJson(res, 200, { ok: true, tier: 'guest', remaining: remaining, limit: plimit }, {
    'X-Sotong-Tier': 'guest',
    'X-Daily-Remaining': String(remaining),
    'X-Daily-Limit': String(plimit)
  });
};
