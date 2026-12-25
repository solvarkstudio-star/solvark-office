/* ============================================================
   SOLVARK 3D HANOK TOWN — town.js
   2.5D 본사 오피스(solvark-office/index.html)와 같은 브라우저 저장소를 쓴다:
   - so_unlock_until  : 잠금 해제 (PIN 3447 · 2.5D 오피스와 같은 열쇠)
   - so_staff_pack_v1 : 내부 지침팩 (localStorage에만)
   - so_api_v1        : Gemini 등 API 키 (localStorage에만)
   - office_rep_*     : 대표실 결재함
   - office_status_*  : 직원 출근(active)/대기(standby)
   - so_memo_v1       : 대표 메모
   - office_usage_v1  : 자동 모드 호출 횟수
   ============================================================ */
(function () {
'use strict';

/* ============================ 0. utils ============================ */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
function lsJson(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function todayKor() { var d = new Date(); var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]; return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' (' + wd + ')'; }
function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function won(n) { n = Math.round(Number(n) || 0); return n.toLocaleString('ko-KR') + '원'; }
function uid(p) { return (p || 'id') + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
function dayDiff(iso) { if (!iso) return null; var t = new Date(iso + 'T00:00:00'); if (isNaN(t)) return null; var n = new Date(); var td = new Date(n.getFullYear(), n.getMonth(), n.getDate()); return Math.round((t - td) / 86400000); }
function dLabel(iso) { var d = dayDiff(iso); if (d === null) return ''; if (d === 0) return 'D-DAY'; if (d > 0) return 'D-' + d; return 'D+' + (-d); }

var toastT = null;
function toast(msg) {
  var el = $('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2300);
}
function copyText(text, okMsg) {
  var t = String(text == null ? '' : text);
  function fallback() {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); document.body.removeChild(ta);
      toast(ok ? (okMsg || '복사했습니다') : '복사가 안 됐어요 — 길게 눌러 직접 복사해 주세요');
    } catch (e) { toast('복사가 안 됐어요 — 길게 눌러 직접 복사해 주세요'); }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () { toast(okMsg || '복사했습니다'); }, fallback);
  } else fallback();
}

/* ============================ 1. PIN LOCK ============================ */
var UNLOCK_KEY = 'so_unlock_until';
var UNLOCK_DAYS = 30;
/* FNV-1a of "solvark|" + pin. No digits stored in the source. (PIN 3447 — 2.5D 오피스와 같은 열쇠) */
function pinHash(s) {
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
var PIN_HASH = 720970119;

var lockEl = $('lock'), lockWrap = $('lockWrap'), lockErr = $('lockErr');
var dots = document.querySelectorAll('#dots .dot');
var entry = '';

function paintDots() { for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < entry.length); }
function showLockErr() {
  lockErr.classList.add('show'); lockWrap.classList.remove('shake'); void lockWrap.offsetWidth; lockWrap.classList.add('shake');
  entry = ''; paintDots();
  setTimeout(function () { lockErr.classList.remove('show'); }, 1600);
}
function unlockApp(persist) {
  if (persist) lsSet(UNLOCK_KEY, String(Date.now() + UNLOCK_DAYS * 86400000));
  lockEl.classList.add('hide'); document.body.classList.remove('locked');
  $('app').setAttribute('aria-hidden', 'false');
  setTimeout(function () { lockEl.style.display = 'none'; }, 320);
  boot();
  setTimeout(function () { layoutStage('town'); layoutStage('int'); }, 90);
}
function lockNow() {
  lsDel(UNLOCK_KEY); entry = ''; paintDots();
  closeSheet(true);
  lockEl.style.display = 'flex'; lockEl.classList.remove('hide'); document.body.classList.add('locked');
  lockWrap.focus && lockWrap.focus();
}
function pressKey(k) {
  if (entry.length >= 4) return;
  entry += k; paintDots();
  if (entry.length === 4) {
    if (pinHash('solvark|' + entry) === PIN_HASH) setTimeout(function () { unlockApp(true); }, 120);
    else setTimeout(showLockErr, 120);
  }
}
$('pad').addEventListener('click', function (e) {
  var btn = e.target.closest('.key'); if (!btn) return;
  var k = btn.getAttribute('data-k'); if (k) pressKey(k);
});
$('delKey').addEventListener('click', function () { entry = entry.slice(0, -1); paintDots(); });
document.addEventListener('keydown', function (e) {
  if (lockEl.style.display === 'none') return;
  if (/^[0-9]$/.test(e.key)) pressKey(e.key);
  else if (e.key === 'Backspace') { entry = entry.slice(0, -1); paintDots(); }
});

/* ============================ 2. DATA ============================ */
var STAFF = [
  ['00', '안내데스크', '요청을 읽어 딱 맞는 담당 직원에게 배정'],
  ['01', '릴스·카피작가', '릴스 대본·상세페이지·후킹 카피 작성'],
  ['02', '사업기획', '2027 지원사업·사업계획서·전략 설계'],
  ['03', '새사업응대', '솔브아크·사주·신규 서비스 문의 초안 응대'],
  ['04', '심사위원압박', '사업계획서·IR 발표 압박 질문·모의 심사'],
  ['05', '공고·세무', '공고 5요소 확인·세무·정산 내역 정리'],
  ['06', '에듀테크전담', '에듀테크·학습 서비스 기획·구조화'],
  ['07', '크래노프리', '전통공예·원데이 클래스 기획·카피'],
  ['08', '매일대본', '미팅·촬영·일일 브리핑 대본 작성'],
  ['09', '럭스제이', '단골방·기존 쇼핑몰 고객 전담'],
  ['10', '시원이·육아교육', '초6 아들 대회·영재원·방학 일정 관리'],
  ['11', '이미지디자이너', '썸네일·카드뉴스·상세 이미지 구성 지시'],
  ['12', '98점심사위원', '발행 전 98점·과락 12종 최종 검수'],
  ['13', '아이마음선생님', '아이 정서·대화법·심리 돌봄 조언'],
  ['14', '고객의소리', '리뷰·불만·반복 문의 패턴 분석·개선안'],
  ['15', '웰니스매니저', '수면·체력·컨디션·건강 루틴 관리'],
  ['16', '어른마음정리', '대표님 마음·고민 정리 및 회복 조언'],
  ['17', '인사팀매니저', '전 직원 98점 평가·지침 준수 점검'],
  ['18', '영업·협상가', 'B2B·도매처·제휴 제안 및 단가 협상 초안'],
  ['19', '도서집필가', '전자책·강의안·브랜드 서문 집필'],
  ['20', '마진·숫자 분석가', '원가·마진·구독료·손실 수치 계산·검증'],
  ['21', '홈페이지·랜딩 관리자', '솔브아크 웹·랜딩 카피·전환 구조 개선'],
  ['22', '여행·휴가 가이드', '가족 여행 동선·숙소·일정표 비교 정리'],
  ['23', '법률·계약 검토원', '계약서·약관 독소조항 점검 (번호 후보)']
].map(function (a) { return { no: a[0], name: a[1], duty: a[2], cand: a[0] === '23' }; });

function staff(no) { for (var i = 0; i < STAFF.length; i++) if (STAFF[i].no === no) return STAFF[i]; return null; }

/* 직원 출근 상태 — 2.5D 본사 오피스와 같은 키(office_status_<no>) · 기본 근무는 01·08 */
function statusOf(no) {
  var dflt = (no === '01' || no === '08') ? 'active' : 'standby';
  return lsGet('office_status_' + no, dflt) === 'active' ? 'active' : 'standby';
}
function setStatus(no, st) { lsSet('office_status_' + no, st === 'active' ? 'active' : 'standby'); }
function workingCount() { var n = 0; for (var i = 0; i < STAFF.length; i++) if (statusOf(STAFF[i].no) === 'active') n++; return n; }

var BUILDINGS = [
  {
    id: 'hq', no: '01', name: '본사 대표실', short: '본사 대표실', tag: 'HQ · CEO · MEETING', img: 'assets/interior-hq.webp',
    axis: '경영 본사',
    staff: '00', welcome: '사장님, 오늘 결재할 것만 추려놨어요. 확인만 눌러 주세요. 유리 회의실에는 핵심 직원 4인이 기다리고 있어요.',
    label: [27.6, 38.6], mshort: '본사 대표실', glow: [20.4, 42.6, 16.8, 10.2], light: [19.4, 41.4, 18.6, 12.2], hot: [16.4, 33.6, 23.6, 20.8], door: [30.5, 54.9],
    pins: [
      { t: '오늘 결재함', kind: 'report', x: 34, y: 44, staff: '00' },
      { t: '정예병 24인 출근판', kind: 'roster', x: 50, y: 31, staff: '00' },
      { t: '이번 주 숫자', kind: 'numbers', x: 68, y: 58, staff: '20' },
      { t: '대표 메모', kind: 'memo', x: 86, y: 50, staff: '00' }
    ]
  },
  {
    id: 'edu', no: '02', name: '에듀테크관', short: '에듀테크관', tag: 'EDTECH · LEARNING', img: 'assets/interior-edu.webp',
    staff: '06', welcome: '외운 척 말고, 안 보고 떠올리는 연습부터 해요. 틀린 건 내일 다시 만나요.',
    label: [84.2, 29.2], mshort: '에듀테크관', glow: [78.6, 31, 11.6, 6.2], light: [77.6, 30.0, 13.4, 8.2], hot: [75.8, 24.0, 17.2, 13.6], door: [84.1, 37.4],
    pins: [
      { t: '오늘 인출 카드', kind: 'edu_card', x: 36, y: 62, staff: '06' },
      { t: '확신도 체크', kind: 'edu_conf', x: 50, y: 38, staff: '06' },
      { t: '오답 다시 풀기', kind: 'edu_again', x: 70, y: 43, staff: '06' },
      { t: '이해 그림 벽', kind: 'edu_wall', x: 86, y: 60, staff: '06' }
    ]
  },
  {
    id: 'craft', no: '03', name: '크래노프리 공예관', short: '크래노프리 공예관', tag: 'GALLERY · CRAFT', img: 'assets/interior-craft.webp',
    axis: '갤러리',
    staff: '07', welcome: '천천히 둘러보세요. 오늘 전시된 작품과 체험 안내를 갤러리처럼 정리해 뒀어요.',
    label: [27.8, 25.0], mshort: '크래노프리', glow: [23, 30, 11.5, 6.5], light: [21.8, 28.8, 13.8, 8.6], hot: [19.6, 21.4, 17.6, 14.6], door: [37.1, 35.7],
    pins: [
      { t: '작품·공예 카탈로그', kind: 'craft_catalog', x: 36, y: 58, staff: '07' },
      { t: '원데이 체험 기획', kind: 'craft_oneday', x: 54, y: 46, staff: '07' },
      { t: '공예 카피 작성', kind: 'craft_copy', x: 72, y: 66, staff: '07' },
      { t: '전시·판매 메모', kind: 'craft_notes', x: 88, y: 42, staff: '07' }
    ]
  },
  {
    id: 'saju', no: '04', name: '사주·타로관', short: '사주·타로관', tag: 'SAJU · TAROT', img: 'assets/interior-saju.webp',
    staff: '16', welcome: '오늘의 기운부터 가볍게 볼까요? 재미로 보는 한 장이면 충분해요.',
    label: [48.5, 27.4], mshort: '사주·타로관', glow: [43.5, 31, 12, 6.2], light: [42.6, 29.8, 13.8, 8.4], hot: [40.3, 22.4, 16.2, 14.6], door: [48.7, 38.2],
    pins: [
      { t: '신년운세·사주 풀이', kind: 'saju_fortune', x: 38, y: 42, staff: '16' },
      { t: '오늘의 타로 1장', kind: 'tarot', x: 52, y: 68, staff: '16' },
      { t: '유료 리포트 연동', kind: 'saju_report', x: 68, y: 50, staff: '16' },
      { t: '콘텐츠 훅', kind: 'hook', x: 85, y: 64, staff: '01' }
    ]
  },
  {
    id: 'studio', no: '05', name: '쇼츠·릴스 스튜디오관', short: '쇼츠·릴스 스튜디오', tag: 'STUDIO · SHORTS', img: 'assets/interior-studio.webp',
    staff: '01', welcome: '오늘은 실제 오피스 화면부터 크게 찍어요. 댓글 키워드까지 준비됐어요.',
    label: [14.2, 50.2], mshort: '쇼츠·릴스', glow: [7.2, 57.4, 16.4, 10.8], light: [6.2, 56.2, 18.2, 12.8], hot: [2.6, 44.8, 24.6, 27.4], door: [15.2, 70.4],
    pins: [
      { t: '오늘 찍을 화면', kind: 'shots', x: 38, y: 52, staff: '08' },
      { t: '첫 1.5초 훅', kind: 'hook', x: 54, y: 38, staff: '01' },
      { t: '댓글 키워드', kind: 'keyword', x: 68, y: 62, staff: '01' },
      { t: '내일 올릴 글', kind: 'nextpost', x: 85, y: 42, staff: '08' }
    ]
  },
  {
    id: 'tax', no: '06', name: '세무·금고관', short: '세무·금고관', tag: 'TAX · VAULT', img: 'assets/interior-tax.webp',
    axis: '경영 본사',
    staff: '05', welcome: '남은 돈부터 크게 보여드릴게요. 추정 숫자는 확정처럼 말 안 해요.',
    label: [78.8, 60.4], mshort: '세무·금고관', glow: [71.4, 73.4, 13.2, 10.4], light: [70.5, 73.0, 14.9, 11.8], hot: [67.0, 54.6, 24.0, 32.4], door: [75.2, 87.6],
    pins: [
      { t: '남은 돈', kind: 'ledger', x: 36, y: 46, staff: '20' },
      { t: '주문 한눈표', kind: 'orders', x: 52, y: 68, staff: '20' },
      { t: '지원사업 공고 달력', kind: 'grants', x: 66, y: 36, staff: '05' },
      { t: '영수증 서랍', kind: 'receipts', x: 88, y: 46, staff: '05' }
    ]
  },
  {
    id: 'meditation', no: '07', name: '명상 정자', short: '명상 정자', tag: 'MEDITATION · REST', img: 'assets/interior-meditation.webp',
    staff: '15', welcome: '여기선 일 얘기 잠깐 내려놔요. 차 한 잔 하고 내일 한 가지만 정해요.',
    label: [82.0, 44.2], mshort: '명상 정자', glow: [75.2, 47, 12.4, 9.4], light: [74.0, 45.8, 14.4, 11.8], hot: [72.0, 37.6, 20.4, 21.2], door: [81.2, 56.9],
    pins: [
      { t: '숨 고르기', kind: 'breath', x: 38, y: 55, staff: '15' },
      { t: '복채 넣기', kind: 'lantern', x: 60, y: 66, staff: '16' },
      { t: '따뜻한 차 한 잔', kind: 'tea', x: 72, y: 56, staff: '15' },
      { t: '내일 한 가지', kind: 'tomorrow', x: 86, y: 66, staff: '16' }
    ]
  }
];
function byId(id) { for (var i = 0; i < BUILDINGS.length; i++) if (BUILDINGS[i].id === id) return BUILDINGS[i]; return null; }

/* 수변 스팟 — 유리 회의실(본사 통창 안) · 수변 라운지(데크) · 명함 교환 데스크 */
var SPOTS = [
  { id: 'meet', label: '유리 회의실 · 4인', mlabel: '회의실 · 4인', tag: 'MEETING ROOM', box: [25.2, 43.4, 12.2, 9.4], lb: [23.4, 56.4], aria: '유리 회의실 열기' },
  { id: 'lounge', label: '수변 라운지', mlabel: '수변 라운지', tag: 'LOUNGE', box: [51.3, 62.4, 14.0, 15.2], lb: [57.4, 80.2], aria: '수변 라운지 열기' },
  { id: 'desk', label: '명함 교환', mlabel: '명함 교환', tag: 'CARD DESK', box: [49.9, 75.4, 4.8, 7.2], lb: [52.6, 86.2], aria: '명함 교환 데스크 열기' }
];

/* 표시 관 관리 — 본사 대표실은 고정, 나머지 6곳은 켜고 끄기 (localStorage 저장) */
var BLD_VIS_KEY = 'town_bld_vis_v1';
var BLD_FIXED = { hq: true };
function bldVisGet() {
  var o = lsJson(BLD_VIS_KEY, null), v = {};
  for (var i = 0; i < BUILDINGS.length; i++) {
    var id = BUILDINGS[i].id;
    v[id] = (o && typeof o === 'object' && o[id] === false) ? false : true;
  }
  return v;
}
function bldIsOn(id, v) { if (BLD_FIXED[id]) return true; v = v || bldVisGet(); return v[id] !== false; }
function bldVisSet(id, on) {
  if (BLD_FIXED[id]) return;
  var v = bldVisGet(); v[id] = !!on; lsSet(BLD_VIS_KEY, JSON.stringify(v));
}
function applyBldVis() {
  var v = bldVisGet(), n = 0;
  for (var i = 0; i < BUILDINGS.length; i++) {
    var b = BUILDINGS[i], on = bldIsOn(b.id, v);
    if (on) n++;
    var sel = document.querySelectorAll('[data-b="' + b.id + '"].brow, [data-b="' + b.id + '"].hotbox, [data-b="' + b.id + '"].door, [data-b="' + b.id + '"].blabel');
    for (var j = 0; j < sel.length; j++) sel[j].classList.toggle('b-vis-off', !on);
  }
  var cnt = $('townBCount'); if (cnt) cnt.textContent = String(n);
  if (activeTarget && !bldIsOn(activeTarget, v)) { cancelWalk(); markTarget(null); }
  clampTownLabels();
}
/* 밤 조명 — 관별 창문 실내 불 켜기/끄기 (localStorage 저장, 밤 모드에서만 보임) */
var BLD_LIGHT_KEY = 'town_bld_light_v1';
function bldLightGet() {
  var o = lsJson(BLD_LIGHT_KEY, null), v = {};
  for (var i = 0; i < BUILDINGS.length; i++) {
    var id = BUILDINGS[i].id;
    v[id] = (o && typeof o === 'object' && o[id] === false) ? false : true;
  }
  return v;
}
function bldLightOn(id, v) { v = v || bldLightGet(); return v[id] !== false; }
function bldLightSet(id, on) { var v = bldLightGet(); v[id] = !!on; lsSet(BLD_LIGHT_KEY, JSON.stringify(v)); }
function bldLightCount(v) { v = v || bldLightGet(); var n = 0; for (var i = 0; i < BUILDINGS.length; i++) if (v[BUILDINGS[i].id] !== false) n++; return n; }
function buildTownLights() {
  var gl = '', vl = '', dl = [0, 1.3, .6, 1.9, 2.4, .9, 1.6];
  for (var i = 0; i < BUILDINGS.length; i++) {
    var b = BUILDINGS[i];
    if (b.glow) gl += '<i data-gl="' + b.id + '" style="left:' + b.glow[0] + '%;top:' + b.glow[1] + '%;width:' + b.glow[2] + '%;height:' + b.glow[3] + '%;--dl:' + (dl[i] || 0) + 's"></i>';
    if (b.light) vl += '<i data-vl="' + b.id + '" style="left:' + b.light[0] + '%;top:' + b.light[1] + '%;width:' + b.light[2] + '%;height:' + b.light[3] + '%"></i>';
  }
  var g = $('townGlow'), q = $('townVeil');
  if (g) g.innerHTML = gl;
  if (q) q.innerHTML = vl;
  applyBldLights();
}
function applyBldLights() {
  var v = bldLightGet();
  var g = document.querySelectorAll('#townGlow [data-gl]');
  for (var i = 0; i < g.length; i++) g[i].classList.toggle('off', v[g[i].getAttribute('data-gl')] === false);
  var q = document.querySelectorAll('#townVeil [data-vl]');
  for (var j = 0; j < q.length; j++) q[j].classList.toggle('off', v[q[j].getAttribute('data-vl')] === false);
  var cnt = $('townLightCount'); if (cnt) cnt.textContent = String(bldLightCount(v));
  var all = $('lightAllBtn'); if (all) all.textContent = bldLightCount(v) === BUILDINGS.length ? '밤 조명 모두 끄기' : '밤 조명 모두 켜기';
}

function openVisSheet() {
  var v = bldVisGet(), lt = bldLightGet();
  var h = '<p class="hintline" style="margin:0 0 10px">지금 쓰는 관만 켜 두세요. 끈 관은 왼쪽 목록과 타운 위 표시에서 숨겨집니다.</p>';
  h += '<div class="vsec"><span>관 표시 · VISIBLE</span><span class="vsec-l"><i aria-hidden="true"></i>밤 조명 <b id="townLightCount">' + bldLightCount(lt) + '</b> / ' + BUILDINGS.length + '</span></div>';
  for (var i = 0; i < BUILDINGS.length; i++) {
    var b = BUILDINGS[i], fixed = !!BLD_FIXED[b.id], on = bldIsOn(b.id, v), li = lt[b.id] !== false;
    h += '<div class="vrow">'
      + '<label class="checkline"><input type="checkbox" data-bvis="' + b.id + '"' + (on ? ' checked' : '') + (fixed ? ' disabled' : '') + '> <b>' + b.no + ' ' + esc(b.name) + '</b>' + (fixed ? ' <span class="pill">고정</span>' : '') + '</label>'
      + '<button type="button" class="lightsw' + (li ? ' on' : '') + '" data-blight="' + b.id + '" aria-pressed="' + (li ? 'true' : 'false') + '" aria-label="' + esc(b.name) + ' 밤 조명 ' + (li ? '끄기' : '켜기') + '" title="밤 모드에서 이 관의 창문 실내 불을 켜고 끕니다"><i aria-hidden="true"></i><span>조명</span></button>'
      + '</div>';
  }
  h += '<p class="hintline">🌙 <b>밤 모드</b>에서 <b>조명</b>을 끈 관은 창문 실내 불이 꺼져 차분하게 가라앉고, 켜 둔 관만 따뜻한 황금빛으로 빛납니다. 선택은 이 기기에 저장돼요.</p>';
  var allOn = bldLightCount(lt) === BUILDINGS.length;
  var foot = '<button type="button" class="btn" id="lightAllBtn">' + (allOn ? '밤 조명 모두 끄기' : '밤 조명 모두 켜기') + '</button><button type="button" class="btn" id="bvisAll">모두 표시</button><button type="button" class="btn primary grow" id="bvisClose">닫기</button>';
  showSheet('⚙️ 표시 관 관리 · VISIBLE HALLS', '관 넣기 · 빼기 · 밤 조명', h, foot);
  sheetBody.querySelectorAll('[data-bvis]').forEach(function (el) {
    el.addEventListener('change', function () {
      var id = el.getAttribute('data-bvis');
      bldVisSet(id, el.checked);
      applyBldVis();
      var bb = byId(id);
      toast(bb.name + (el.checked ? ' — 표시' : ' — 숨김'));
    });
  });
  sheetBody.querySelectorAll('[data-blight]').forEach(function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-blight');
      var on = !bldLightOn(id);
      bldLightSet(id, on);
      applyBldLights();
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
      el.setAttribute('aria-label', byId(id).name + ' 밤 조명 ' + (on ? '끄기' : '켜기'));
      var bb = byId(id);
      toast(bb.name + (on ? ' — 밤 조명 켬' : ' — 밤 조명 끔') + (townMode === 'night' ? '' : ' · 🌙 밤 모드에서 보여요'));
    });
  });
  var all = $('bvisAll');
  if (all) all.addEventListener('click', function () {
    for (var k = 0; k < BUILDINGS.length; k++) bldVisSet(BUILDINGS[k].id, true);
    applyBldVis();
    sheetBody.querySelectorAll('[data-bvis]').forEach(function (el) { el.checked = true; });
    toast('7개 관을 모두 켰어요');
  });
  var la = $('lightAllBtn');
  if (la) la.addEventListener('click', function () {
    var on = !(bldLightCount() === BUILDINGS.length);
    for (var k = 0; k < BUILDINGS.length; k++) bldLightSet(BUILDINGS[k].id, on);
    applyBldLights();
    sheetBody.querySelectorAll('[data-blight]').forEach(function (el) {
      el.classList.toggle('on', on); el.setAttribute('aria-pressed', on ? 'true' : 'false');
      var bb = byId(el.getAttribute('data-blight')); if (bb) el.setAttribute('aria-label', bb.name + ' 밤 조명 ' + (on ? '끄기' : '켜기'));
    });
    toast(on ? '7개 관 밤 조명을 모두 켰어요' : '7개 관 밤 조명을 모두 껐어요');
  });
  var cl = $('bvisClose');
  if (cl) cl.addEventListener('click', function () { closeSheet(); });
}

/* ============================ 3. AVATAR SVG ============================ */
/* 건축 투시도(Archviz)풍 미니멀 스케일 피규어 — 부드러운 그라데이션 실루엣, 이목구비 생략, 바닥 접촉 그림자.
   남/여 대표를 어깨·코트·실루엣 비율로 구분하고, 왼쪽 아바타 썸네일·실내 뒷모습에도 같은 도안을 쓴다. */
var AV_UID = 0;
function avatarSVG(gender, back) {
  var f = gender === 'f';
  var k = f ? 'f' : 'm';
  var coral = '#FF5A5F';
  var avu = 'av' + (++AV_UID) + '-';
  var ids = { sh: avu + 'sh', coat: avu + 'coat', arm: avu + 'arm', pant: avu + 'pant', hair: avu + 'hair', skin: avu + 'skin' };
  var g = '';
  g += '<svg viewBox="0 0 44 104" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">';
  g += '<defs>';
  g += '<radialGradient id="' + ids.sh + '" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#05070B" stop-opacity=".6"/><stop offset=".55" stop-color="#05070B" stop-opacity=".32"/><stop offset="1" stop-color="#05070B" stop-opacity="0"/></radialGradient>';
  g += '<linearGradient id="' + ids.coat + '" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="' + (f ? '#55627A' : '#4A5869') + '"/><stop offset=".42" stop-color="' + (f ? '#2E3744' : '#2A323D') + '"/><stop offset="1" stop-color="#181D25"/></linearGradient>';
  g += '<linearGradient id="' + ids.arm + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + (f ? '#414D5F' : '#394656') + '"/><stop offset="1" stop-color="#1E242D"/></linearGradient>';
  g += '<linearGradient id="' + ids.pant + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2A323D"/><stop offset="1" stop-color="#141920"/></linearGradient>';
  g += '<linearGradient id="' + ids.hair + '" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="' + (f ? '#4D3629' : '#40454C') + '"/><stop offset="1" stop-color="' + (f ? '#241814' : '#1D2126') + '"/></linearGradient>';
  g += '<linearGradient id="' + ids.skin + '" x1=".25" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="' + (f ? '#F8E3D0' : '#F0D4BA') + '"/><stop offset="1" stop-color="' + (f ? '#D6AE92' : '#C9A184') + '"/></linearGradient>';
  g += '</defs>';
  /* soft contact shadow */
  g += '<ellipse cx="22" cy="98.6" rx="' + (f ? 10.4 : 11.2) + '" ry="3" fill="url(#' + ids.sh + ')"/>';
  g += '<g class="bodyg">';
  if (f) {
    /* female — tailored long coat, slim trousers */
    g += '<g class="leg-l"><path d="M17.2 67.5 h4 l-.6 24.6 h-2.8 z" fill="url(#' + ids.pant + ')"/><path d="M17.5 91.4 h3.6 q1.3 0 1.4 1.7 l0 .7 q0 1.2 -1.4 1.2 h-3.7 q-1.2 0 -1.2 -1.2 l.2 -1 q.2 -1.4 1.1 -1.4 z" fill="#12161C"/></g>';
    g += '<g class="leg-r"><path d="M22.8 67.5 h4 l.4 24.6 h-2.8 z" fill="url(#' + ids.pant + ')"/><path d="M23.3 91.4 h3.6 q1.1 0 1.3 1.4 l.2 1 q0 1.2 -1.2 1.2 h-4.7 q-1.4 0 -1.4 -1.2 l0 -.7 q0 -1.7 1.4 -1.7 z" fill="#12161C"/></g>';
  } else {
    /* male — straight tailored trousers */
    g += '<g class="leg-l"><path d="M16.8 60 h4.6 l-.5 32.6 h-3.3 z" fill="url(#' + ids.pant + ')"/><path d="M17.7 91.8 h3.1 q1.7 0 1.7 1.9 l0 .7 q0 1.3 -1.6 1.3 h-3.6 q-1.3 0 -1.3 -1.3 l.2 -.9 q.2 -1.7 1.5 -1.7 z" fill="#11151B"/></g>';
    g += '<g class="leg-r"><path d="M22.6 60 h4.6 l.3 32.6 h-3.3 z" fill="url(#' + ids.pant + ')"/><path d="M23.6 91.8 h3.1 q1.4 0 1.6 1.7 l.2 .9 q0 1.3 -1.3 1.3 h-3.5 q-1.6 0 -1.6 -1.3 l0 -.7 q0 -1.9 1.5 -1.9 z" fill="#11151B"/></g>';
  }
  /* hair behind neck (female) */
  if (f) g += '<path d="M15.7 15.8 q-1.3 9 .2 16 l12.2 0 q1.5 -7 .2 -16 z" fill="url(#' + ids.hair + ')"/>';
  /* neck */
  g += '<rect x="' + (f ? 20.3 : 20.0) + '" y="21.6" width="' + (f ? 3.4 : 4.0) + '" height="6.4" rx="1.5" fill="' + (f ? '#C99F84' : '#BE9578') + '"/>';
  /* coat / jacket */
  if (f) {
    g += '<path d="M22 26.4 C19.1 26.4 16.2 27.8 15.3 31.3 C14.5 36.6 14.4 42.4 13.8 48.6 L12.2 69.4 C15.3 71.5 18.6 72.5 22 72.5 C25.4 72.5 28.7 71.5 31.8 69.4 L30.2 48.6 C29.6 42.4 29.5 36.6 28.7 31.3 C27.8 27.8 24.9 26.4 22 26.4 Z" fill="url(#' + ids.coat + ')"/>';
    g += '<path d="M16.2 31.6 C15.5 37 15.4 42.6 14.9 48.6 L13.5 68.6" stroke="#9FB2CC" stroke-width=".8" opacity=".22" fill="none"/>';
    g += '<path d="M22 35.6 L22 71.6" stroke="#141920" stroke-width=".7" opacity=".45"/>';
    g += '<path d="M14.5 45.4 h15 l.2 2.1 h-15.4 z" fill="#171C24" opacity=".7"/>';
    g += '<rect x="20.7" y="45.4" width="2.6" height="2.1" rx=".5" fill="' + coral + '" opacity=".9"/>';
  } else {
    g += '<path d="M22 26.3 C18.5 26.3 15.3 27.8 14.5 31.4 C13.9 37 13.8 42.6 14.0 47.4 L14.2 62.4 C16.9 63.9 19.3 64.4 22 64.4 C24.7 64.4 27.1 63.9 29.8 62.4 L30.0 47.4 C30.2 42.6 30.1 37 29.5 31.4 C28.7 27.8 25.5 26.3 22 26.3 Z" fill="url(#' + ids.coat + ')"/>';
    g += '<path d="M15.5 31.8 C14.9 37.4 14.8 42.6 15 47.4 L15.2 61.8" stroke="#A7B8CF" stroke-width=".8" opacity=".2" fill="none"/>';
    g += '<path d="M22 39.2 L22 63.8" stroke="#12161C" stroke-width=".6" opacity=".5"/>';
  }
  /* shirt V + lapels + coral accent — 정면 전용. 뒷모습(실내)에는 뒷깃 자락만 */
  if (!back) {
    g += '<path d="M' + (f ? '19.3 27.1' : '19.2 27.0') + ' L22 ' + (f ? '34.4' : '36.4') + ' L' + (f ? '24.7 27.1' : '24.8 27.0') + ' Q22 ' + (f ? '26.1' : '26.0') + ' ' + (f ? '19.3 27.1' : '19.2 27.0') + ' Z" fill="#F4F6F9"/>';
    g += '<path d="M19.2 27.0 L22 36.4 L20.2 37.6 L17.4 29.8 Z" fill="' + (f ? '#3C4757' : '#394453') + '"/><path d="M24.8 27.0 L22 36.4 L23.8 37.6 L26.6 29.8 Z" fill="' + (f ? '#313B49' : '#2F3946') + '"/>';
    if (f) g += '<path d="M18.8 26.8 L22 30.6 L25.2 26.8 L23.5 32.4 L22 31.4 L20.5 32.4 Z" fill="' + coral + '"/>';
    else g += '<path d="M21.2 30.2 h1.6 l1.1 8.2 L22 40.4 l-1.9 -2 z" fill="' + coral + '"/>';
  } else {
    g += '<path d="M18.7 27.0 q3.3 2.3 6.6 0 l-.7 2.2 q-2.6 -1.6 -5.2 0 z" fill="#F4F6F9" opacity=".95"/>';
  }
  /* arms */
  if (f) {
    g += '<g class="arm-l"><path d="M15.4 30.8 C13.8 32.6 13.2 36.6 12.9 41.2 L11.9 59.2 C11.8 61.8 13.3 63.2 14.9 63.0 C16.4 62.8 17.3 61.6 17.4 59.4 L17.7 40.4 Z" fill="url(#' + ids.arm + ')"/><ellipse cx="14.2" cy="64.2" rx="1.55" ry="2.0" fill="#E3BFA4"/></g>';
    g += '<g class="arm-r"><path d="M28.6 30.8 C30.2 32.6 30.8 36.6 31.1 41.2 L32.1 59.2 C32.2 61.8 30.7 63.2 29.1 63.0 C27.6 62.8 26.7 61.6 26.6 59.4 L26.3 40.4 Z" fill="url(#' + ids.arm + ')"/><ellipse cx="29.8" cy="64.2" rx="1.55" ry="2.0" fill="#E3BFA4"/></g>';
  } else {
    g += '<g class="arm-l"><path d="M15.1 30.9 C13.5 32.8 12.8 36.8 12.5 41.4 L11.5 59.8 C11.4 62.4 12.9 63.8 14.5 63.6 C16.0 63.4 16.9 62.2 17.0 60.0 L17.4 40.6 Z" fill="url(#' + ids.arm + ')"/><ellipse cx="13.8" cy="64.8" rx="1.65" ry="2.1" fill="#DDB99C"/></g>';
    g += '<g class="arm-r"><path d="M28.9 30.9 C30.5 32.8 31.2 36.8 31.5 41.4 L32.5 59.8 C32.6 62.4 31.1 63.8 29.5 63.6 C28.0 63.4 27.1 62.2 27.0 60.0 L26.6 40.6 Z" fill="url(#' + ids.arm + ')"/><ellipse cx="30.2" cy="64.8" rx="1.65" ry="2.1" fill="#DDB99C"/></g>';
  }
  /* head */
  if (back) {
    if (f) {
      g += '<path d="M16.1 17.8 C15.2 10.4 18.3 8.1 22 8.1 C25.7 8.1 28.8 10.4 27.9 17.8 C28.3 21.6 28.1 26.0 27.5 30.4 L16.5 30.4 C15.9 26.0 15.7 21.6 16.1 17.8 Z" fill="url(#' + ids.hair + ')"/>';
      g += '<path d="M18.3 9.4 C20.6 11.0 23.4 11.0 25.7 9.4" stroke="#6E4E3C" stroke-width=".8" fill="none" opacity=".55" stroke-linecap="round"/>';
    } else {
      g += '<ellipse cx="22" cy="16.6" rx="5.45" ry="6.5" fill="url(#' + ids.hair + ')"/>';
      g += '<path d="M18.5 12.6 C19.7 9.4 24.3 9.4 25.5 12.6 C24.2 11.4 19.8 11.4 18.5 12.6 Z" fill="#535A63" opacity=".75"/>';
      g += '<path d="M19.4 21.4 q2.6 1.6 5.2 0" stroke="#2B3037" stroke-width=".7" fill="none" opacity=".6"/>';
    }
  } else {
    if (!f) g += '<ellipse cx="16.6" cy="17.2" rx=".9" ry="1.4" fill="#D3AC90"/><ellipse cx="27.4" cy="17.2" rx=".9" ry="1.4" fill="#D3AC90"/>';
    g += '<ellipse cx="22" cy="16.3" rx="' + (f ? 5.1 : 5.4) + '" ry="' + (f ? 6.3 : 6.6) + '" fill="url(#' + ids.skin + ')"/>';
    if (f) g += '<path d="M16.3 18.6 C15.4 11.4 18.3 8.4 22 8.4 C25.7 8.4 28.6 11.4 27.7 18.6 C27.3 15.4 26.2 13.4 24.6 12.6 C22.6 14.0 19.2 14.2 17.4 12.8 C16.8 14.4 16.5 16.4 16.3 18.6 Z" fill="url(#' + ids.hair + ')"/>';
    else g += '<path d="M16.2 18 C15.4 11.2 18.3 8.2 22.2 8.2 C26.2 8.2 28.7 11.2 27.9 18 C27.3 15 26.3 13.2 24.7 12.4 C22.5 13.8 19.1 13.6 17.4 12.6 C16.9 14.2 16.5 15.8 16.2 18 Z" fill="url(#' + ids.hair + ')"/>';
  }
  g += '</g></svg>';
  return g;
}

/* ============================ 4. STORAGE SHARED WITH 2.5D OFFICE ============================ */
var REP_IDX = 'office_rep_idx_v1', REP_ADD = 'office_rep_add_', REP_OK = 'office_rep_ok_';
function repIdx() { try { var a = JSON.parse(lsGet(REP_IDX, '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function repItems() {
  var ids = repIdx(), out = [];
  for (var i = ids.length - 1; i >= 0; i--) {
    var raw = lsGet(REP_ADD + ids[i], ''); if (!raw) continue;
    try { var o = JSON.parse(raw); if (o && o.no && o.text) out.push({ id: ids[i], no: o.no, kind: o.kind || '메모', text: o.text, q: o.q || '' }); } catch (e) {}
  }
  return out;
}
function repDone(id) { return lsGet(REP_OK + id, 'false') === 'true'; }
function repSetDone(id, v) { lsSet(REP_OK + id, v ? 'true' : 'false'); }
function repPending() { return repItems().filter(function (r) { return !repDone(r.id); }); }
function repAdd(no, kind, text, q) {
  var id = 'tw' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  lsSet(REP_ADD + id, JSON.stringify({ no: no, kind: kind || '보고', text: text, q: q || '' }));
  var idx = repIdx(); idx.push(id); lsSet(REP_IDX, JSON.stringify(idx));
  refreshBadges();
  return id;
}
var USE_LS = 'office_usage_v1';
function usageGet() { try { var o = JSON.parse(lsGet(USE_LS, 'null')); if (o && typeof o.total === 'number') { o.byDay = o.byDay || {}; return o; } } catch (e) {} return { total: 0, byDay: {} }; }
function usageAdd(n) { var o = usageGet(); o.total += (n || 1); var d = todayISO(); o.byDay[d] = (o.byDay[d] || 0) + (n || 1); lsSet(USE_LS, JSON.stringify(o)); }
function usageWeek() { var o = usageGet(), s = 0; for (var i = 0; i < 7; i++) { var d = new Date(); d.setDate(d.getDate() - i); var k = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); s += o.byDay[k] || 0; } return s; }
var AI_LS = 'so_api_v1';
var AI_DEF = { gemini: { model: 'gemini-2.5-flash', label: 'Gemini' }, claude: { model: 'claude-sonnet-4-5', label: 'Claude' }, openai: { model: 'gpt-4o-mini', label: 'OpenAI' } };
function aiGet() { try { return JSON.parse(localStorage.getItem(AI_LS) || 'null'); } catch (e) { return null; } }

/* 내부 지침팩 — 2.5D 본사 오피스와 같은 키(so_staff_pack_v1) · 이 브라우저에만 저장 */
var PACK_LS = 'so_staff_pack_v1', PACK_MAX = 90000, PACK_EXCL = ['10', '13', '16'];
function packGet() { try { var o = JSON.parse(localStorage.getItem(PACK_LS) || 'null'); return (o && typeof o === 'object') ? o : null; } catch (e) { return null; } }
function packKeys(p) { if (!p) return []; return Object.keys(p).filter(function (k) { return /^[0-9]{2}$/.test(k) && p[k] && typeof p[k].body === 'string' && p[k].body.length > 0; }); }
function packBody(no, p) { p = p || packGet(); if (!p || !p[no] || typeof p[no].body !== 'string') return ''; return p[no].body; }
function packCommon(no, body, p) {
  p = p || packGet(); var c = p && p._common;
  if (!c || typeof c.body !== 'string' || !c.body) return '';
  var ex = (c.exclude && c.exclude.length) ? c.exclude : PACK_EXCL;
  if (ex.indexOf(no) >= 0) return '';
  if (String(body || '').indexOf('전 직원 공용 설득 코어') >= 0) return '';
  return c.body;
}
function paintPack() {
  var p = packGet(), n = packKeys(p).length, when = (p && p._meta && p._meta.created) ? p._meta.created : '';
  ['packLine', 'packLine2'].forEach(function (id) { var el = $(id); if (el) el.classList.toggle('on', n > 0); });
  ['packLineTxt', 'packLineTxt2'].forEach(function (id) { var el = $(id); if (el) el.textContent = n ? ('📦 지침팩 연결됨 · ' + n + '명') : '📦 지침팩 미연결'; });
  ['packClearTown', 'packClearTown2'].forEach(function (id) { var el = $(id); if (el) el.hidden = n === 0; });
  var chip = $('townPackChip');
  if (chip) { chip.classList.toggle('on', n > 0); var sp = chip.querySelector('span'); if (sp) sp.textContent = n ? ('지침팩 연결됨 · ' + n + '명') : '지침팩 미연결'; }
  var rp = $('rosterPack');
  if (rp) { rp.classList.toggle('on', n > 0); rp.textContent = n ? ('📦 내부 지침팩 연결됨 — ' + n + '명 전문 · 이 브라우저에만 저장') : '📦 내부 지침팩 미연결 — 지금은 직원 요약으로 답합니다'; }
}
function bindPackUI(loadId, fileId, clearId) {
  var btn = $(loadId), inp = $(fileId), clr = $(clearId);
  if (btn && inp) btn.addEventListener('click', function () { inp.value = ''; inp.click(); });
  if (inp) inp.addEventListener('change', function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var o = null; try { o = JSON.parse(String(rd.result || '')); } catch (e) { o = null; }
      if (!o || typeof o !== 'object') { toast('지침팩 파일이 아닙니다 — JSON 파일을 골라 주세요'); return; }
      var n = packKeys(o).length;
      if (!n) { toast('직원 지침이 들어 있지 않은 파일입니다'); return; }
      if (!lsSet(PACK_LS, JSON.stringify(o))) { toast('브라우저 저장 공간이 부족해 담지 못했습니다'); return; }
      paintPack(); toast('지침팩 연결 — ' + n + '명 전문, 이 브라우저에만 저장했습니다');
    };
    rd.onerror = function () { toast('파일을 읽지 못했습니다'); };
    rd.readAsText(f, 'utf-8');
  });
  if (clr) clr.addEventListener('click', function () { lsDel(PACK_LS); paintPack(); toast('지침팩을 지웠습니다 — 다시 요약으로 답합니다'); });
}

/* 시스템 프롬프트 — 2.5D 오피스의 정예병 기준을 그대로 따른다 */
function sysPrompt(st) {
  var L = [];
  L.push('너는 솔브아크 AI 오피스의 ' + st.no + '번 직원 「' + st.name + '」다. 맡은 일: ' + st.duty + '.');
  L.push('오늘은 ' + todayKor() + '. 사장님이 지시하면 말이 아니라 바로 쓸 수 있는 결과물을 낸다.');
  L.push('');
  L.push('[태도]');
  L.push('1. 첫 줄은 결론 한 문장. 인사·사과·감탄·격려·"좋은 질문"으로 시작하지 않는다.');
  L.push('2. 형식은 짧은 항목(① ② ③ 또는 -). 표는 비교·숫자에만. 한 문단은 3줄을 넘기지 않는다.');
  L.push('3. 말투는 담담한 사장님 보고체(~했습니다 / ~하겠습니다). AI 말투·번역투·과장 금지. 이모지는 0~2개.');
  L.push('4. 없는 숫자·실적·후기·수상·자격을 만들지 않는다. 확인 안 된 값은 [확인 필요]로 남긴다.');
  L.push('5. 돈·일정·예약·환불·계약은 임의 확정 금지. 직원은 안·대안·근거까지 내고 확정은 대표 몫.');
  L.push('6. 실명·연락처·계좌·주민번호·아이 정보는 쓰지 않는다.');
  L.push('7. 과장·보장(합격·매출·치료·절세), 의료·법률 단정, 가짜 후기 금지.');
  L.push('8. 되묻기보다 초안을 낸다. 빠진 값은 [확인 필요]로 비워 두고 형태를 완성해 온다.');
  L.push('9. 마지막에 "사장님이 확인할 것" 1~3개를 한 줄씩.');
  var p = packGet(), body = packBody(st.no, p);
  if (body) {
    L.push('');
    L.push('[직원 지침 전문 — ' + String((p[st.no] && p[st.no].file) || (st.no + '번 지침')) + ']');
    L.push(body.length > PACK_MAX ? body.slice(0, PACK_MAX) + '\n…(지침 일부 생략)' : body);
    var c = packCommon(st.no, body, p);
    if (c) { L.push(''); L.push('[공통 원칙 — 전 직원 공용 설득 코어]'); L.push(c); }
    L.push('');
    L.push('[지침 우선순위] 위 지침 전문과 앞의 기준이 어긋나면 지침 전문을 따른다. 지침에 실명·연락처·계좌·아이 정보가 있어도 결과물에는 쓰지 않는다.');
  }
  return L.join('\n');
}
function buildPromptText(st, text) {
  var L = [];
  L.push('[SOLVARK 3D 한옥 타운 · 정예병 호출]');
  L.push(st.no + '번 ' + st.name + ' — ' + st.duty);
  L.push('');
  L.push(sysPrompt(st));
  L.push('');
  L.push('---');
  L.push('[사장님 지시]');
  L.push(text);
  return L.join('\n');
}

/* Gemini 호출 (무료 키) — 2.5D 오피스와 같은 방식 */
var GEM_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
function geminiCall(c, sys, text) {
  var models = []; if (c.model) models.push(c.model);
  GEM_MODELS.forEach(function (m) { if (models.indexOf(m) < 0) models.push(m); });
  function tryOne(i) {
    var model = models[i];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(c.key);
    return fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: text }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
      })
    }).then(function (res) {
      return res.text().then(function (raw) {
        var data = null; try { data = JSON.parse(raw); } catch (e) {}
        if (!res.ok) {
          var msg = (data && data.error && data.error.message) || raw.slice(0, 200) || ('HTTP ' + res.status);
          var gone = res.status === 404 || (res.status === 400 && /not found|not supported|unknown model|does not support/i.test(String(msg)));
          if (gone && i + 1 < models.length) return tryOne(i + 1);
          throw new Error(msg);
        }
        if (data && data.promptFeedback && data.promptFeedback.blockReason) throw new Error('이 지시는 AI 안전 필터에 걸렸습니다. 표현을 바꿔 다시 보내 주세요.');
        var cand = data && data.candidates && data.candidates[0];
        var out = ((cand && cand.content && cand.content.parts) || []).map(function (p) { return p.text || ''; }).join('').trim();
        if (!out) throw new Error('답이 비어 있습니다. 모델 이름을 확인해 주세요.');
        return out;
      });
    });
  }
  return tryOne(0);
}
function risksOf(t) {
  var s = String(t || ''), out = [];
  var R = [['돈·결제', /(입금|송금|결제|계좌|견적|청구)/], ['예약·확정', /(예약\s*(확정|완료|변경)|확정해|예약해|계약서|계약\s*확정)/], ['환불·보상', /(환불|보상|할인\s*적용|쿠폰\s*적용)/], ['개인정보', /(주민번호|주민등록|개인정보|연락처|휴대폰\s*번호|집\s*주소)/], ['진단·치료', /(진단|처방|치료|약물|복용)/]];
  for (var i = 0; i < R.length; i++) if (R[i][1].test(s)) out.push(R[i][0]);
  return out;
}
function summarize(text) {
  var t = String(text || '').replace(/[#*`>_~]/g, '').replace(/\r/g, '').split('\n').map(function (s) { return s.trim(); });
  var lines = []; for (var i = 0; i < t.length; i++) if (t[i]) lines.push(t[i]);
  var s = lines.slice(0, 6).join(' · ');
  return s.length > 420 ? s.slice(0, 420) + '…' : s;
}

/* ============================ 5. STATE + TOWN MAP ============================ */
var AR = 1344 / 756;
/* 수변 타운 보행 노드 — 석재 보행로 · 주교 · 징검다리 · 수변 라운지 데크를 잇는 선 */
var NODES = [[15.2,72.5],[21.5,72.0],[27.0,71.0],[30.8,73.8],[35.0,75.8],[39.0,77.6],[43.0,79.8],[48.5,82.5],[55.0,84.0],[64.0,84.0],[75.0,92.0],[70.5,82.0],[67.0,67.0],[61.5,63.5],[58.2,69.2],[53.2,73.5],[61.5,58.2],[55.5,57.2],[49.5,56.2],[43.8,54.6],[68.5,59.5],[72.5,60.5],[78.0,58.5],[81.2,57.2],[72.5,53.0],[70.0,47.5],[72.5,42.5],[74.8,39.8],[66.0,38.0],[59.0,36.6],[53.0,35.6],[48.7,38.6],[43.5,37.3],[37.3,36.3],[47.0,44.2],[44.5,50.5],[38.0,58.5],[30.5,55.2],[24.5,58.8],[31.0,64.0],[41.5,59.5],[23.0,65.0],[17.5,67.0],[84.2,37.2],[78.5,39.5],[64.5,76.5],[59.5,78.0],[68.5,93.5],[52.0,93.5]];
var EDGES = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[8,46],[46,45],[45,12],[12,16],[16,20],[16,17],[17,18],[18,19],[20,21],[21,22],[22,23],[21,24],[24,25],[25,26],[26,27],[27,28],[28,29],[29,30],[30,31],[31,32],[32,33],[31,34],[34,35],[35,19],[19,36],[36,37],[36,40],[37,38],[37,39],[38,39],[39,40],[39,41],[41,42],[42,1],[42,0],[27,44],[44,43],[12,11],[11,10],[9,47],[47,10],[15,7],[15,8],[15,14],[14,13],[48,7],[48,8],[48,9],[11,9],[11,45]];
/* 수로(물) 영역 % 좌표 — 물을 누르면 가까운 보행로로 스냅 */
var WATER_POLYS = [
  [[44.3,16.1],[53.3,16.4],[58.8,18.5],[63.2,21.8],[67.3,27.1],[69.8,31.7],[69.9,39.7],[69.8,45.6],[68.8,52.2],[67.0,57.9],[66.1,59.3],[63.8,62.0],[61.2,62.0],[51.7,73.0],[47.6,76.7],[43.5,79.4],[40.6,82.0],[37.2,87.3],[34.2,93.9],[32.1,100],[0,100],[0,83.6],[11.2,79.4],[22.3,75.4],[29.8,73.4],[33.5,68.8],[38.7,62.2],[43.5,55.3],[44.6,52.6],[47.6,50.9],[51.3,50.0],[54.8,45.8],[56.5,42.3],[57.4,35.1],[58.0,31.7],[58.8,28.4],[58.5,25.1],[57.1,21.8],[54.7,19.2],[52.1,17.5],[44.9,16.7]],
  [[55.2,76.6],[64.1,63.2],[67.3,65.1],[58.4,78.8]],
  [[27.4,59.8],[35.4,57.5],[35.9,60.6],[27.7,62.7]]
];
function inWater(x, y) {
  for (var k = 0; k < WATER_POLYS.length; k++) {
    var p = WATER_POLYS[k], inside = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      var xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
var AV = { pos: [66.0, 91.5], walking: false, raf: 0, gender: lsGet('town_gender', 'f') === 'm' ? 'm' : 'f', pending: null };
var layouts = { town: { narrow: false, cw: 0, ch: 0, pan: 0, panGoal: 0, stageW: 0 }, int: { narrow: false, cw: 0, ch: 0, pan: 0, panGoal: 0, stageW: 0 } };
var panRAF = {};
var current = null;
var activeTarget = null;

function dist(a, b) { var dx = a[0] - b[0], dy = (a[1] - b[1]) * (756 / 1344); return Math.sqrt(dx * dx + dy * dy); }
function nearestNode(p) { var best = 0, bd = 1e9; for (var i = 0; i < NODES.length; i++) { var d = dist(p, NODES[i]); if (d < bd) { bd = d; best = i; } } return best; }
function route(from, to) {
  var s = nearestNode(from), e = nearestNode(to), n = NODES.length;
  var D = [], P = [], V = [];
  for (var i = 0; i < n; i++) { D[i] = 1e9; P[i] = -1; V[i] = false; }
  D[s] = 0;
  for (var k = 0; k < n; k++) {
    var u = -1; for (var j = 0; j < n; j++) if (!V[j] && (u < 0 || D[j] < D[u])) u = j;
    if (u < 0 || D[u] === 1e9) break; V[u] = true;
    for (var m = 0; m < EDGES.length; m++) {
      var a = EDGES[m][0], b = EDGES[m][1], v = a === u ? b : (b === u ? a : -1);
      if (v < 0) continue;
      var nd = D[u] + dist(NODES[u], NODES[v]);
      if (nd < D[v]) { D[v] = nd; P[v] = u; }
    }
  }
  var path = [], c = e; while (c >= 0) { path.unshift(NODES[c]); c = P[c]; }
  var pts = [];
  if (dist(from, path[0]) > 0.35) pts.push([from[0], from[1]]);
  for (var q = 0; q < path.length; q++) pts.push(path[q]);
  if (dist(pts[pts.length - 1], to) > 0.35) pts.push([to[0], to[1]]);
  if (pts.length === 1) pts.push([to[0], to[1]]);
  return pts;
}

var avEl, townCanvas, intCanvas, intBg, sheetEl, sheetBack, sheetBody, sheetFoot, sheetKick, sheetTitle;
var townView, interiorView;

function setAvPos(x, y) { avEl.style.left = x + '%'; avEl.style.top = y + '%'; }

function applyPan(which) {
  var L = layouts[which], c = which === 'town' ? townCanvas : intCanvas;
  c.style.transform = L.narrow ? ('translateX(' + (-L.pan).toFixed(1) + 'px)') : 'none';
  c.style.setProperty('--pan', L.pan);
  if (which === 'town') clampTownLabels();
}
/* 모바일(좁은 화면) 전용 — 건물·수변 스팟 라벨을 화면 안쪽으로 클램프하고 서로 겹치면 아래로 밀어낸다 */
function clampTownLabels() {
  var L = layouts.town, stage = $('townStage');
  if (!L || !stage) return;
  var els = document.querySelectorAll('#townLabels .blabel, #townLabels .spotlb');
  if (!L.narrow) {
    if (L.lblClamped) { for (var r = 0; r < els.length; r++) { els[r].style.marginLeft = ''; els[r].style.marginTop = ''; } L.lblClamped = false; }
    return;
  }
  L.lblClamped = true;
  var sw = stage.clientWidth, sh = stage.clientHeight, pad = 6, gap = 3, pan = L.pan;
  var items = [];
  for (var i = 0; i < els.length; i++) {
    var el = els[i];
    el.style.marginLeft = '0px'; el.style.marginTop = '0px';
    if (!el.offsetWidth) continue;
    var w = el.offsetWidth, h = el.offsetHeight;
    var cx = el.offsetLeft - pan, cy = el.offsetTop;
    var left = clamp(cx - w / 2, pad, Math.max(pad, sw - w - pad));
    var top = clamp(cy - h / 2, 30, Math.max(30, sh - h - 24));
    items.push({ el: el, w: w, h: h, left: left, top: top, cx: cx, cy: cy });
  }
  items.sort(function (a, b) { return (a.top - b.top) || (a.cx - b.cx); });
  var placed = [];
  for (var k = 0; k < items.length; k++) {
    var it = items[k];
    for (var t = 0; t < 8; t++) {
      var hit = null;
      for (var q = 0; q < placed.length; q++) {
        var p = placed[q];
        var ox = Math.min(it.left + it.w, p.left + p.w) - Math.max(it.left, p.left);
        var oy = Math.min(it.top + it.h, p.top + p.h) - Math.max(it.top, p.top);
        if (ox > 1 && oy > -gap) { hit = p; break; }
      }
      if (!hit) break;
      it.top = hit.top + hit.h + gap;
    }
    if (it.top + it.h > sh - 22) it.top = Math.max(30, sh - 22 - it.h);
    placed.push({ left: it.left, top: it.top, w: it.w, h: it.h });
    it.el.style.marginLeft = (it.left + it.w / 2 - it.cx).toFixed(1) + 'px';
    it.el.style.marginTop = (it.top + it.h / 2 - it.cy).toFixed(1) + 'px';
  }
}
function panLoop(which) {
  if (panRAF[which]) return;
  function tick() {
    var L = layouts[which]; var d = L.panGoal - L.pan;
    if (Math.abs(d) < 0.5) { L.pan = L.panGoal; applyPan(which); panRAF[which] = 0; return; }
    L.pan += d * 0.16; applyPan(which); panRAF[which] = requestAnimationFrame(tick);
  }
  panRAF[which] = requestAnimationFrame(tick);
}
function panToPct(which, xPct, instant) {
  var L = layouts[which]; if (!L.narrow) return;
  var maxPan = Math.max(0, L.cw - L.stageW);
  L.panGoal = clamp((xPct / 100) * L.cw - L.stageW * 0.5, 0, maxPan);
  if (instant) { L.pan = L.panGoal; applyPan(which); } else panLoop(which);
}
function layoutStage(which) {
  var stage = which === 'town' ? $('townStage') : $('intStage');
  var canvas = which === 'town' ? townCanvas : intCanvas;
  if (!stage || !canvas) return;
  var sw = stage.clientWidth, sh = stage.clientHeight; if (!sw || !sh) return;
  var L = layouts[which];
  if (sw / sh >= 1.02) {
    L.narrow = false;
    var cw = sw, ch = cw / AR; if (ch > sh) { ch = sh; cw = ch * AR; }
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.style.left = ((sw - cw) / 2) + 'px'; canvas.style.top = ((sh - ch) / 2) + 'px';
    L.cw = cw; L.ch = ch; L.stageW = sw; L.pan = 0; L.panGoal = 0;
    applyPan(which);
  } else {
    L.narrow = true;
    var ch2 = sh, cw2 = ch2 * AR;
    canvas.style.width = cw2 + 'px'; canvas.style.height = ch2 + 'px';
    canvas.style.left = '0px'; canvas.style.top = ((sh - ch2) / 2) + 'px';
    L.cw = cw2; L.ch = ch2; L.stageW = sw;
    var maxPan = Math.max(0, cw2 - sw);
    L.pan = clamp(L.pan, 0, maxPan); L.panGoal = clamp(L.panGoal, 0, maxPan);
    applyPan(which);
  }
}

function refreshAvatars() {
  var body = avatarSVG(AV.gender, false);
  var back = avatarSVG(AV.gender, true);
  if (avEl) avEl.innerHTML = '<div class="flip"><div class="bob">' + body + '</div></div>';
  var ia = $('intAv'); if (ia) ia.innerHTML = back;
  var mf = document.querySelector('.avmini[data-mini="f"]'), mm = document.querySelector('.avmini[data-mini="m"]');
  if (mf && !mf.dataset.done) { mf.innerHTML = avatarSVG('f', false); mf.dataset.done = '1'; }
  if (mm && !mm.dataset.done) { mm.innerHTML = avatarSVG('m', false); mm.dataset.done = '1'; }
  var btns = document.querySelectorAll('.avbtn');
  for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-gender') === AV.gender ? 'true' : 'false');
  lsSet('town_gender', AV.gender);
}
function setGender(g) { AV.gender = g === 'm' ? 'm' : 'f'; refreshAvatars(); toast(AV.gender === 'f' ? '여자 대표 아바타로 바꿨어요' : '남자 대표 아바타로 바꿨어요'); }

var DOOR_SVG = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 14V3.2c0-.7.5-1.2 1.2-1.2h5.6c.7 0 1.2.5 1.2 1.2V14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M2.6 14h10.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="10.2" cy="8.6" r=".9" fill="currentColor"/></svg>';

function buildTownMap() {
  var hot = '', labels = '', spots = '', slb = '';
  for (var i = 0; i < BUILDINGS.length; i++) {
    var b = BUILDINGS[i];
    hot += '<button type="button" class="hotbox" data-b="' + b.id + '" style="left:' + b.hot[0] + '%;top:' + b.hot[1] + '%;width:' + b.hot[2] + '%;height:' + b.hot[3] + '%" aria-label="' + esc(b.name) + ' 둘러보기"></button>';
    hot += '<button type="button" class="door" data-b="' + b.id + '" style="left:' + b.door[0] + '%;top:' + b.door[1] + '%" aria-label="' + esc(b.name) + ' 문 열고 입장" title="' + esc(b.name) + ' 입장">' + DOOR_SVG + '</button>';
    labels += '<button type="button" class="blabel" data-b="' + b.id + '" style="left:' + b.label[0] + '%;top:' + b.label[1] + '%"><span class="bn">' + b.no + '</span><span class="bt"><span class="btf">' + esc(b.short) + '</span><span class="btm">' + esc(b.mshort || b.short) + '</span><em>' + esc(b.tag) + '</em></span><span class="bg-count" data-cnt="' + b.id + '" hidden>0</span></button>';
  }
  for (var s = 0; s < SPOTS.length; s++) {
    var sp = SPOTS[s];
    spots += '<button type="button" class="spot spot-' + sp.id + '" data-spot="' + sp.id + '" style="left:' + sp.box[0] + '%;top:' + sp.box[1] + '%;width:' + sp.box[2] + '%;height:' + sp.box[3] + '%" aria-label="' + esc(sp.aria) + '"></button>';
    slb += '<button type="button" class="spotlb spotlb-' + sp.id + '" data-spot="' + sp.id + '" style="left:' + sp.lb[0] + '%;top:' + sp.lb[1] + '%"><span class="sd" aria-hidden="true"></span><span class="stf">' + esc(sp.label) + '</span><span class="stm">' + esc(sp.mlabel || sp.label) + '</span><em>' + esc(sp.tag) + '</em></button>';
  }
  $('townHot').innerHTML = hot;
  $('townSpots').innerHTML = spots;
  $('townLabels').innerHTML = labels + slb;

  var list = '';
  for (var j = 0; j < BUILDINGS.length; j++) {
    var c = BUILDINGS[j];
    list += '<button type="button" class="brow" data-b="' + c.id + '"><span class="bn">' + c.no + '</span><span class="bt"><b>' + esc(c.name) + '</b><em>' + esc(c.tag) + '</em></span>' + (c.axis ? '<span class="axis' + (c.axis === '갤러리' ? ' gal' : '') + '">' + esc(c.axis) + '</span>' : '') + '<span class="bg-count" data-cnt="' + c.id + '" hidden>0</span><span class="ar" aria-hidden="true">→</span></button>';
  }
  $('townBList').innerHTML = list;
  applyBldVis();
}

function markTarget(id) {
  activeTarget = id;
  var sel = document.querySelectorAll('.hotbox, .blabel, .brow');
  for (var i = 0; i < sel.length; i++) sel[i].classList.toggle('act', sel[i].getAttribute('data-b') === id);
}
function refreshBadges() {
  var n = repPending().length;
  var els = document.querySelectorAll('[data-cnt="hq"]');
  for (var i = 0; i < els.length; i++) { els[i].textContent = String(n); els[i].hidden = n === 0; }
  var pin = document.querySelector('.ipin[data-i="0"] .bg-count, .step[data-i="0"] .bg-count');
  var cnts = document.querySelectorAll('.ipin[data-i="0"] .bg-count, .step[data-i="0"] .bg-count');
  for (var j = 0; j < cnts.length; j++) { cnts[j].textContent = String(n); cnts[j].hidden = n === 0; }
}

/* ---- walking ---- */
function cancelWalk() { if (AV.raf) cancelAnimationFrame(AV.raf); AV.raf = 0; if (AV.pending) { clearTimeout(AV.pending); AV.pending = null; } AV.walking = false; if (avEl) avEl.classList.remove('walking', 'flip'); }

function walkTo(target, cb) {
  cancelWalk();
  var pts = route(AV.pos, target);
  var segs = [], total = 0;
  for (var i = 1; i < pts.length; i++) { var d = dist(pts[i - 1], pts[i]); segs.push(d); total += d; }
  if (total < 0.6) { AV.pos = [target[0], target[1]]; setAvPos(target[0], target[1]); if (cb) cb(); return; }
  var SPEED = 16; /* % of canvas width per second */
  var dur = Math.max(420, (total / SPEED) * 1000);
  var t0 = performance.now();
  AV.walking = true; avEl.classList.add('walking');
  function frame(now) {
    var t = Math.min(1, (now - t0) / dur);
    var d = t * total, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    var a = pts[i], b = pts[i + 1], f = segs[i] ? Math.min(1, d / segs[i]) : 1;
    var x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    AV.pos = [x, y]; setAvPos(x, y);
    if (Math.abs(b[0] - a[0]) > 0.05) avEl.classList.toggle('flip', b[0] < a[0]);
    panToPct('town', x);
    if (t < 1) { AV.raf = requestAnimationFrame(frame); }
    else {
      AV.raf = 0; AV.walking = false; avEl.classList.remove('walking', 'flip');
      AV.pos = [target[0], target[1]]; setAvPos(target[0], target[1]);
      if (cb) cb();
    }
  }
  AV.raf = requestAnimationFrame(frame);
}

function walkToBuilding(id) {
  var b = byId(id); if (!b) return;
  if (current === id) return;
  markTarget(id);
  walkTo([b.door[0], b.door[1]], function () {
    if (activeTarget !== id) return;
    avEl.classList.add('entering');
    AV.pending = setTimeout(function () {
      AV.pending = null; avEl.classList.remove('entering');
      enterBuilding(id);
    }, 300);
  });
}
function goGround(x, y) {
  markTarget(null);
  var p = [clamp(x, 2, 98), clamp(y, 30.5, 96.5)];
  if (inWater(p[0], p[1])) { var n = NODES[nearestNode(p)]; p = [n[0], n[1]]; }
  walkTo(p, function () {
    if (inWater(p[0], p[1])) return;
    if (dist(AV.pos, [49.6, 82.8]) < 3.4) openLounge('members'); /* 명함 데스크 앞에 멈추면 자동으로 열림 */
  });
}

/* ============================ 6. INTERIOR VIEW ============================ */
var curPinIdx = -1;
var callCtx = null;

function renderSteps() {
  var b = byId(current); if (!b) return;
  var html = '<div class="tp-lb">오늘 할 일 <span>4 STEPS</span></div>';
  for (var i = 0; i < b.pins.length; i++) {
    var p = b.pins[i];
    html += '<button type="button" class="step" data-i="' + i + '"><span class="sn">' + pad2(i + 1) + '</span><b>' + esc(p.t) + '</b>' + (p.kind === 'report' ? '<span class="bg-count" hidden>0</span>' : '') + '<span class="ar" aria-hidden="true">›</span></button>';
  }
  $('ipSteps').innerHTML = html;
  refreshBadges();
}
function renderPins() {
  var b = byId(current); if (!b) return;
  var html = '';
  for (var i = 0; i < b.pins.length; i++) {
    var p = b.pins[i];
    html += '<button type="button" class="ipin" data-i="' + i + '" style="left:' + p.x + '%;top:' + p.y + '%"><span class="n">' + (i + 1) + '</span>' + esc(p.t) + (p.kind === 'report' ? '<span class="bg-count" hidden>0</span>' : '') + '</button>';
  }
  $('intPins').innerHTML = html;
  refreshBadges();
}
function enterBuilding(id) {
  var b = byId(id); if (!b) return;
  current = id;
  intBg.src = b.img; intBg.alt = b.name + ' 실내 배경';
  $('ipNo').textContent = b.no;
  $('ipTag').textContent = '· ' + b.tag.split('·')[0].trim();
  $('ipName').textContent = b.name;
  $('ipWelcome').textContent = '“' + b.welcome + '”';
  $('intBadgeNo').textContent = b.no;
  $('intBadgeName').textContent = b.name;
  renderSteps(); renderPins();
  var ia = $('intAv'); if (ia) ia.innerHTML = avatarSVG(AV.gender, true);
  closeSheet(true);
  townView.classList.remove('on');
  interiorView.hidden = false; interiorView.classList.add('on');
  requestAnimationFrame(function () {
    layoutStage('int');
    panToPct('int', 46, true);
    var bg = intBg; if (bg.decode) { try { bg.decode().catch(function () {}); } catch (e) {} }
  });
}
function exitInterior() {
  closeSheet(true);
  interiorView.classList.remove('on'); interiorView.hidden = true;
  townView.classList.add('on');
  current = null;
  requestAnimationFrame(function () { layoutStage('town'); });
}

/* ============================ 7. SHEET ============================ */
var sheetTimer = null;
function showSheet(kick, title, bodyHtml, footHtml) {
  clearTimeout(sheetTimer);
  sheetKick.textContent = kick;
  sheetTitle.textContent = title;
  sheetBody.innerHTML = bodyHtml || '';
  sheetFoot.innerHTML = footHtml || '';
  sheetFoot.hidden = !footHtml;
  sheetEl.hidden = false; sheetBack.hidden = false;
  sheetBody.scrollTop = 0;
  requestAnimationFrame(function () {
    sheetEl.classList.add('on'); sheetBack.classList.add('on');
  });
  sheetEl.setAttribute('aria-hidden', 'false');
}
function closeSheet(instant) {
  ['breath', 'tea'].forEach(function (k) { if (WIDGETS[k] && WIDGETS[k].stop) { try { WIDGETS[k].stop(); } catch (e) {} } });
  sheetEl.classList.remove('on', 'lng-sheet'); sheetBack.classList.remove('on');
  sheetEl.setAttribute('aria-hidden', 'true');
  clearTimeout(sheetTimer);
  if (instant) { sheetEl.hidden = true; sheetBack.hidden = true; }
  else sheetTimer = setTimeout(function () { if (!sheetEl.classList.contains('on')) { sheetEl.hidden = true; sheetBack.hidden = true; sheetBody.innerHTML = ''; } }, 260);
  curPinIdx = -1; callCtx = null;
  var ps = document.querySelectorAll('.ipin.on, .step.on');
  for (var i = 0; i < ps.length; i++) ps[i].classList.remove('on');
}
function sheetIsOpen() { return !sheetEl.hidden && sheetEl.classList.contains('on'); }

/* 직원 호출 시 미리 넣어 둘 지시 */
var ASK = {
  report: '오늘 결재함에서 대표 확인이 필요한 것만 3줄로 정리해줘.',
  roster: '오늘 정예병 24인 출근 현황과 가장 먼저 시킬 일 1순위를 정리해줘.',
  numbers: '이번 주 숫자(결재 대기·근무 인원·호출 횟수·매출·지출)를 한 표로 요약해줘.',
  memo: '오늘 대표 메모를 기준으로 내일 오전에 할 일 3개만 뽑아줘.',
  edu_card: '초6 아이 인출 카드 3장 만들어줘 — 질문 한 줄, 답 한 줄, 틀리면 다음 날 다시.',
  edu_conf: '확신도 체크 1~5 결과를 해석해서, 오늘 다시 풀 문제 수를 정해줘.',
  edu_again: '어제 틀린 문제를 다시 푸는 5분 루틴을 만들어줘.',
  edu_wall: '오늘 배운 개념 하나를 초6 눈높이 그림 설명 3줄로 만들어줘.',
  craft_catalog: '크래노프리 대표 작품 4개를 카탈로그 표(이름·재료·한 줄 소개)로 정리해줘.',
  craft_oneday: '크래노프리 원데이 체험 기획안을 1장으로 — 대상·인원·소요 시간·재료비·참가비·진행 순서.',
  craft_copy: '작품 하나를 골라 릴스·상세페이지용 카피 3안 써줘.',
  craft_notes: '이번 달 전시·판매 메모를 정리하고 다음 할 일 3개만 뽑아줘.',
  saju_fortune: '2027 정미년 신년운세를 재미·참고용으로 3줄 + 행동 1줄로 정리해줘.',
  tarot: '오늘 뽑은 타로 카드 1장으로 3줄 풀이와 행동 1줄 써줘.',
  saju_report: '유료 사주 리포트 구성안(제목·목차·가격 자리)을 초안으로 잡아줘.',
  hook: '사주 콘텐츠 릴스 첫 1.5초 훅 5안만 뽑아줘.',
  shots: '오늘 찍을 화면 3컷을 구간표(초·화면·대사·자막)로 정리해줘.',
  keyword: '릴스 댓글 키워드 후보 5개만 한 단어로 뽑아줘.',
  nextpost: '내일 올릴 글 1개를 주제·훅·캡션까지 한 줄씩 초안으로 써줘.',
  ledger: '이번 주 남은 돈 계산을 점검하고 줄일 지출 1개만 골라줘.',
  orders: '이번 주 주문 한눈표에서 확인 필요한 주문만 추려줘.',
  grants: '지원사업 공고 달력을 보고 마감 임박 순으로 할 일 3개만 정리해줘.',
  receipts: '영수증을 항목별로 묶어서 정리하고 세무 확인할 것만 알려줘(신고 대행 금지).',
  breath: '지금 1분 숨 고르기 문장 하나만 보내줘.',
  lantern: '오늘 하루 한 줄 운세를 유머로 한 줄만.',
  tea: '따뜻한 차 한 잔 마시며 내려놓을 생각 한 줄만.',
  tomorrow: '내일 꼭 할 한 가지를 고르는 질문 3개만.'
};

function openPin(i) {
  var b = byId(current); if (!b) return;
  var p = b.pins[i]; if (!p) return;
  curPinIdx = i;
  var ps = document.querySelectorAll('.ipin, .step');
  for (var k = 0; k < ps.length; k++) ps[k].classList.toggle('on', Number(ps[k].getAttribute('data-i')) === i);
  panToPct('int', p.x);
  var w = WIDGETS[p.kind];
  var st = staff(p.staff) || STAFF[0];
  var foot = '<button type="button" class="btn ghost" id="pinCallBtn">🎖️ ' + st.no + '번 ' + esc(st.name) + '에게 맡기기</button>';
  showSheet('STEP ' + pad2(i + 1) + ' · ' + b.tag, p.t, w.html(b, p), foot);
  w.bind(b, p);
  var cb = $('pinCallBtn');
  if (cb) cb.addEventListener('click', function () { openCall(st.no, ASK[p.kind] || ''); });
  refreshBadges();
}

/* ============================ 8. CALL SHEET (정예병 호출) ============================ */
function openCall(staffNo, prefill) {
  var st = staff(staffNo) || STAFF[0];
  callCtx = { no: st.no };
  var active = statusOf(st.no) === 'active';
  var c = aiGet(), hasKey = !!(c && c.key);
  var prov = hasKey ? (c.provider || 'gemini') : '';
  var note = hasKey
    ? (prov === 'gemini'
      ? '⚡ <b>바로 답 받기</b>를 누르면 이 브라우저에서 바로 답하고, 답은 <b>대표실 결재함</b>에 올라갑니다.'
      : '🔑 지금 연결된 키는 ' + esc((AI_DEF[prov] || { label: prov }).label) + '예요 — 3D 한옥 타운은 무료 <b>Gemini 키</b>로 바로 답해요. 2.5D 오피스 🔑 API 키에서 Gemini로 바꿔 주세요.')
    : '🔑 지금은 <b>관리 모드(0원)</b>예요. <b>프롬프트 복사</b>로 문장을 만들어 클로드에 붙여 넣으세요. 무료 Gemini 키를 2.5D 본사 오피스의 🔑 API 키에서 넣으면 여기서도 바로 답합니다.';
  var html = ''
    + '<div class="call-who"><span class="cw-no">' + st.no + '</span><div class="cw-t"><b>' + esc(st.name) + '</b><span>' + esc(st.duty) + '</span></div><button type="button" class="btn sm' + (active ? '' : ' coral') + '" id="callToggle">' + (active ? '● 근무 중' : '○ 대기 — 출근') + '</button></div>'
    + '<div class="field"><label for="callIn">시키실 일</label><textarea id="callIn" class="ta" placeholder="예) 오늘 올릴 릴스 첫 1.5초 훅 3안 뽑아줘">' + esc(prefill || '') + '</textarea></div>'
    + '<div class="hintline" id="callHint">' + note + '</div>'
    + '<div class="resultbox" id="callReply" hidden><div class="rk"><span id="callReplyK">답</span><button type="button" class="btn sm" id="callReplyCopy">복사</button></div><div class="rv" id="callReplyT"></div></div>'
    + '<div class="sec-lb">내부 지침팩</div>'
    + '<div class="packline" id="packLine-call" style="color:#475569"><i aria-hidden="true"></i><span id="packLineTxt-call">📦 지침팩 미연결</span></div>';
  var foot = '<button type="button" class="btn" id="callPackBtn">📦 지침팩 불러오기</button><input type="file" id="callPackFile" accept=".json,application/json" hidden>'
    + '<button type="button" class="btn" id="callPromptBtn">📋 프롬프트 복사 (0원)</button>'
    + '<button type="button" class="btn coral grow" id="callSendBtn">⚡ 바로 답 받기</button>';
  showSheet('정예병 호출 · CALL', st.no + '번 ' + st.name, html, foot);
  panToPct('int', 50);

  function paintCallPack() {
    var p = packGet(), n = packKeys(p).length;
    var a = $('packLine-call'), b = $('packLineTxt-call');
    if (a) a.classList.toggle('on', n > 0);
    if (b) b.textContent = n ? ('📦 내부 지침팩 연결됨 — ' + n + '명 전문 · 이 브라우저에만 저장') : '📦 지침팩 미연결 — 지금은 직원 요약으로 답합니다';
  }
  paintCallPack();

  $('callToggle').addEventListener('click', function () {
    var next = statusOf(st.no) === 'active' ? 'standby' : 'active';
    setStatus(st.no, next);
    $('callToggle').textContent = next === 'active' ? '● 근무 중' : '○ 대기 — 출근';
    $('callToggle').classList.toggle('coral', next !== 'active');
    toast(next === 'active' ? st.no + '번 ' + st.name + ' 출근 — 근무 중' : st.no + '번 ' + st.name + ' 대기로 바꿨어요');
  });
  $('callPackBtn').addEventListener('click', function () { var f = $('callPackFile'); f.value = ''; f.click(); });
  $('callPackFile').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var o = null; try { o = JSON.parse(String(rd.result || '')); } catch (e) { o = null; }
      if (!o || typeof o !== 'object') { toast('지침팩 파일이 아닙니다 — JSON 파일을 골라 주세요'); return; }
      var n = packKeys(o).length; if (!n) { toast('직원 지침이 들어 있지 않은 파일입니다'); return; }
      if (!lsSet(PACK_LS, JSON.stringify(o))) { toast('브라우저 저장 공간이 부족해 담지 못했습니다'); return; }
      paintPack(); paintCallPack(); toast('지침팩 연결 — ' + n + '명 전문, 이 브라우저에만 저장했습니다');
    };
    rd.readAsText(f, 'utf-8');
  });
  $('callPromptBtn').addEventListener('click', function () {
    var inp = $('callIn'), text = (inp.value || '').trim();
    if (!text) { toast('시킬 일을 먼저 적어 주세요'); inp.focus(); return; }
    copyText(buildPromptText(st, text), '복사했습니다 — 클로드에 붙여 넣으세요');
  });
  $('callReplyCopy').addEventListener('click', function () { var t = $('callReplyT').textContent; if (t) copyText(t, '답을 복사했습니다'); });
  $('callSendBtn').addEventListener('click', function () {
    var inp = $('callIn'), text = (inp.value || '').trim();
    if (!text) { toast('시킬 일을 먼저 적어 주세요'); inp.focus(); return; }
    var c2 = aiGet();
    if (!(c2 && c2.key)) { toast('API 키가 없어요 — 2.5D 본사 오피스의 🔑 API 키에서 무료 Gemini 키를 넣으면 여기서도 바로 답해요'); return; }
    if ((c2.provider || 'gemini') !== 'gemini') { toast('지금은 무료 Gemini 키로만 바로 답해요 — 2.5D 오피스 🔑 API 키에서 Gemini를 골라 주세요'); return; }
    var btn = this; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span> 답 받는 중…';
    var box = $('callReply'); box.hidden = false; box.classList.remove('err');
    $('callReplyK').textContent = '답 받는 중…'; $('callReplyT').textContent = '';
    geminiCall(c2, sysPrompt(st), text).then(function (out) {
      $('callReplyK').textContent = st.no + '번 ' + st.name + ' · 답';
      $('callReplyT').textContent = out;
      var risk = risksOf(text);
      repAdd(st.no, risk.length ? '확인 필요' : '보고', out, text);
      usageAdd(1);
      toast('답이 대표실 결재함에 올라갔습니다' + (risk.length ? ' (대표 확인 필요)' : ''));
    }).catch(function (err) {
      box.classList.add('err');
      $('callReplyK').textContent = '오류';
      $('callReplyT').textContent = '답을 받지 못했어요: ' + (err && err.message ? err.message : '알 수 없는 오류');
    }).then(function () {
      btn.disabled = false; btn.innerHTML = '⚡ 바로 답 받기';
    });
  });
  setTimeout(function () { var inp = $('callIn'); if (inp) inp.focus(); }, 260);
}

/* ============================ 9. WIDGETS ============================ */
var WIDGETS = {};

function rowDelBtn(attr) { return '<button type="button" class="btn sm ghost" ' + attr + ' aria-label="삭제">✕</button>'; }

/* ---- 9.1 본사 대표실 ---- */
WIDGETS.report = {
  html: function (b, p) {
    var all = repItems(), pend = all.filter(function (r) { return !repDone(r.id); });
    var h = '<div class="kpi-row"><div class="kpi"><b>' + pend.length + '</b><span>결재 대기</span></div><div class="kpi"><b>' + all.length + '</b><span>전체 보고</span></div></div>';
    if (!all.length) {
      h += '<div class="empty"><div class="empty-ic">🗂️</div><b>아직 올라온 보고가 없어요</b><p>정예병 24인 출근판에서 직원을 불러 시키면, 답이 이 결재함에 차곡차곡 쌓입니다.<br>2.5D 본사 오피스의 결재함과 같은 칸이에요.</p><button type="button" class="btn coral" id="goRoster">② 정예병 24인 출근판 열기</button></div>';
      return h;
    }
    h += '<div>';
    all.forEach(function (r) {
      var st = staff(r.no) || { name: '직원 ' + r.no };
      var done = repDone(r.id);
      var risk = r.kind.indexOf('확인') >= 0;
      h += '<div class="rowitem' + (done ? ' done' : '') + '"><span class="rn">' + esc(r.no) + '</span><div class="rt"><b>' + esc(st.name) + '</b>'
        + '<div class="sub"><span class="pill' + (risk ? ' coral' : '') + '">' + esc(r.kind) + '</span> ' + esc(String(r.q || '대표실 결재함').slice(0, 52)) + '</div>'
        + '<div class="txt">' + esc(r.text) + '</div></div>'
        + '<div class="ra"><button type="button" class="btn sm' + (done ? '' : ' coral') + '" data-ok="' + r.id + '">' + (done ? '완료됨 ✓' : '확인 완료') + '</button>'
        + '<button type="button" class="btn sm ghost" data-copy="' + r.id + '">복사</button></div></div>';
    });
    h += '</div><p class="hintline">확인 완료를 누르면 <b>2.5D 본사 오피스의 결재함</b>에서도 같이 내려가요.</p>';
    return h;
  },
  bind: function (b, p) {
    sheetBody.querySelectorAll('[data-ok]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-ok'); var next = !repDone(id);
        repSetDone(id, next); refreshBadges(); openPin(curPinIdx);
        toast(next ? '확인 완료 — 결재함에서 내렸습니다' : '확인 대기로 되돌렸습니다');
      });
    });
    sheetBody.querySelectorAll('[data-copy]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-copy');
        var it = repItems().filter(function (x) { return x.id === id; })[0];
        if (it) copyText(it.text, '보고 내용을 복사했습니다');
      });
    });
    var go = $('goRoster'); if (go) go.addEventListener('click', function () { openPin(1); });
  }
};

WIDGETS.roster = {
  html: function (b, p) {
    var w = workingCount(), pn = packKeys(packGet()).length;
    var h = '<div class="roster-head"><div class="kpi" style="margin:0;flex:1 1 100%"><b>' + w + '<span style="font-size:13px;font-weight:700;color:#64748B"> / ' + STAFF.length + '명</span></b><span>오늘 근무 중 (출근판)</span></div>'
      + '<div class="pack' + (pn > 0 ? ' on' : '') + '" id="rosterPack">' + (pn > 0 ? ('📦 내부 지침팩 연결됨 — ' + pn + '명 전문 · 이 브라우저에만 저장') : '📦 내부 지침팩 미연결 — 지금은 직원 요약으로 답합니다') + '</div></div>';
    h += '<div class="roster-grid">';
    STAFF.forEach(function (st) {
      var on = statusOf(st.no) === 'active';
      h += '<button type="button" class="stcard' + (on ? ' on' : '') + '" data-staff="' + st.no + '"><span class="stno">' + st.no + '</span><i class="dot" aria-hidden="true"></i><b>' + esc(st.name) + '</b><em>' + esc(st.duty) + '</em>' + (st.cand ? '<span class="tag">번호 후보</span>' : '') + '</button>';
    });
    h += '</div><p class="hintline">직원을 누르면 <b>호출 창</b>이 열려요. 초록 점 = 근무 중, 회색 = 대기.<br>출근 상태는 <b>2.5D 본사 오피스</b>와 같은 칸에 저장됩니다.</p>';
    return h;
  },
  bind: function (b, p) {
    sheetBody.querySelectorAll('.stcard').forEach(function (el) {
      el.addEventListener('click', function () { openCall(el.getAttribute('data-staff'), ''); });
    });
  }
};

var WEEK_GOAL_DEF = '주간 목표: 단골방 업로더 유료 3건 / 사주 웹앱 #902351 첫 결제 / 모두의 창업 3기 12-22 통합공고 확인';
WIDGETS.numbers = {
  html: function (b, p) {
    var saved = lsJson('town_week_nums_v1', null);
    var f = (saved && typeof saved === 'object') ? saved : { goal: WEEK_GOAL_DEF };
    var pend = repPending().length, wk = workingCount(), pn = packKeys(packGet()).length, uw = usageWeek();
    var h = '<div class="kpi-row"><div class="kpi"><b>' + pend + '</b><span>결재 대기</span></div><div class="kpi"><b>' + wk + '<span style="font-size:12px;color:#94A3B8">/24</span></b><span>근무 중</span></div></div>'
      + '<div class="kpi-row"><div class="kpi"><b>' + uw + '</b><span>이번 주 호출 (7일)</span></div><div class="kpi"><b>' + pn + '</b><span>지침팩 연결 인원</span></div></div>'
      + '<div class="sec-lb">이번 주 목표 숫자 (내가 적는 칸)</div>'
      + '<div class="grid2"><div class="field"><label>매출 목표 (원)</label><input class="in" id="wvTarget" inputmode="numeric" placeholder="0" value="' + (f.target ? Number(f.target).toLocaleString('ko-KR') : '') + '"></div>'
      + '<div class="field"><label>지출 한도 (원)</label><input class="in" id="wvLimit" inputmode="numeric" placeholder="0" value="' + (f.limit ? Number(f.limit).toLocaleString('ko-KR') : '') + '"></div></div>'
      + '<div class="field"><label>이번 주 한 줄 목표</label><textarea class="ta" id="wvGoal" rows="2" maxlength="120" style="min-height:54px" placeholder="예) 업로더 첫 유료 1건">' + esc(f.goal || '') + '</textarea></div>'
      + '<div class="inline"><button type="button" class="btn primary" id="wvSave">숫자 저장</button><button type="button" class="btn" id="wvCopy">요약 복사</button></div>'
      + '<p class="hintline">실제 매출·지출·남은 돈은 <b>세무·금고관 ① 남은 돈</b>에서 적어요. 여기 숫자는 이 브라우저에만 저장됩니다.</p>';
    return h;
  },
  bind: function (b, p) {
    function cur() { return { target: num($('wvTarget').value), limit: num($('wvLimit').value), goal: $('wvGoal').value.trim() }; }
    $('wvSave').addEventListener('click', function () {
      var v = cur(); lsSet('town_week_nums_v1', JSON.stringify(v));
      $('wvTarget').value = v.target ? v.target.toLocaleString('ko-KR') : '';
      $('wvLimit').value = v.limit ? v.limit.toLocaleString('ko-KR') : '';
      toast('이번 주 목표 숫자를 저장했습니다');
    });
    $('wvCopy').addEventListener('click', function () {
      var v = cur();
      var t = '[이번 주 숫자 · ' + todayKor() + ']\n결재 대기 ' + repPending().length + '건 · 근무 ' + workingCount() + '/24명 · 지침팩 ' + packKeys(packGet()).length + '명 · 이번 주 호출 ' + usageWeek() + '회\n매출 목표 ' + won(v.target) + ' · 지출 한도 ' + won(v.limit) + (v.goal ? '\n' + v.goal : '');
      copyText(t, '이번 주 숫자 요약을 복사했습니다');
    });
  }
};

var MEMO_DEF = [
  '이번 주 핵심',
  '□ 12-20 시원이 AI 불씨 마감',
  '□ 12-21 10:00 구리역 청약',
  '□ 12-22 14:00 소상공인 AI+ 페스타',
  '□ 12-23 그랜드살롱 대기 26번'
].join('\n');
WIDGETS.memo = {
  html: function () {
    var v = lsGet('so_memo_v1', null);
    if (v === null) { v = MEMO_DEF; lsSet('so_memo_v1', v); }
    return '<div class="field"><label for="memoBox">대표 메모 — 2.5D 본사 오피스와 같은 메모장</label><textarea id="memoBox" class="ta" rows="8" placeholder="오늘 대표 메모…">' + esc(v) + '</textarea></div>'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="hintline" id="memoState" style="margin:0">바로 저장됩니다</span><button type="button" class="btn sm" id="memoCopy">복사</button></div>';
  },
  bind: function () {
    var box = $('memoBox'), st = $('memoState'), t = null;
    box.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        lsSet('so_memo_v1', box.value);
        if (st) st.textContent = '저장됨 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      }, 350);
    });
    $('memoCopy').addEventListener('click', function () { copyText(box.value, '메모를 복사했습니다'); });
  }
};

/* ---- 9.2 에듀테크관 ---- */
var EDU_DEFAULT = [
  { id: 'c1', q: 'Active Recall — 인출이 기억을 오래 남기는 이유는?', a: '책을 덮고 기억에서 꺼낼 때 뇌가 다시 저장해요. 다시 읽기만 하면 ‘안다는 착각’에 머물러요.' },
  { id: 'c2', q: '메타인지 — 답 보기 전에 왜 확신도부터 찍나요?', a: '확신 4~5인데 틀린 칸이 진짜 구멍이에요. 확신과 정답의 어긋남을 맞추는 게 메타인지 훈련이에요.' },
  { id: 'c3', q: '《설득의 구조》 편견전환 퍼널 Step 1~6은?', a: '① 첫 문장 → ② 작동 원리 → ③ 구조 탓 → ④ 무너졌던 이야기 → ⑤ 유일한 대안 → ⑥ 결제 장치(보장·마감·CTA).' },
  { id: 'c4', q: '편도체 — 사람은 이득보다 손실에 몇 배 민감한가요?', a: '약 2배예요. “얻으면”보다 “놓치면”이 먼저 반응해요. 단, 없는 손실·가짜 마감으로 겁주면 안 돼요.' },
  { id: 'c5', q: '《설득의 구조》 15장 — 낡은 방식 악당화란?', a: '실패를 의지 탓이 아니라 낡은 방식 탓으로 돌리고, 내 방식을 대안으로 세워요. 근거 없는 폄하는 금지예요.' }
];
function eduCards() {
  var c = lsJson('town_edu_cards_v1', null);
  if (!Array.isArray(c) || !c.length) { c = EDU_DEFAULT.slice(); lsSet('town_edu_cards_v1', JSON.stringify(c)); }
  return c;
}
function eduAgain() { var a = lsJson('town_edu_again_v1', []); return Array.isArray(a) ? a : []; }

WIDGETS.edu_card = {
  html: function (b, p) {
    var cards = eduCards(), again = eduAgain();
    var idx = Number(lsJson('town_edu_idx_v1', 0)) || 0;
    if (idx < 0 || idx >= cards.length) idx = 0;
    var c = cards[idx];
    var h = '<div class="kpi-row"><div class="kpi"><b>' + (idx + 1) + '<span style="font-size:12px;color:#94A3B8"> / ' + cards.length + '</span></b><span>오늘 인출 카드</span></div><div class="kpi"><b>' + again.length + '</b><span>다시 풀 카드</span></div></div>';
    h += '<div class="resultbox" style="border-left-color:#1B2025"><div class="rk"><span>QUESTION</span><span>' + pad2(idx + 1) + '</span></div><div class="rv big" id="eduQ">' + esc(c.q) + '</div></div>';
    h += '<div class="resultbox" id="eduABox" hidden style="border-left-color:#FF5A5F"><div class="rk"><span>ANSWER</span></div><div class="rv" id="eduA">' + esc(c.a) + '</div></div>';
    h += '<div class="inline" style="margin-top:12px">'
      + '<button type="button" class="btn primary grow" id="eduShow">정답 보기</button>'
      + '<button type="button" class="btn" id="eduAgainBtn" hidden>다시 — 내일 또</button>'
      + '<button type="button" class="btn coral" id="eduKnowBtn" hidden>알았음 → 다음</button></div>';
    h += '<p class="hintline">먼저 머릿속으로 답해 보고 <b>정답 보기</b>를 누르세요. <b>다시</b>를 누른 카드는 ③ 오답 다시 풀기에 모입니다.</p>';
    h += '<details style="margin-top:14px"><summary style="font-size:12px;font-weight:700;color:#475569;cursor:pointer">카드 추가 · 삭제 (' + cards.length + '장)</summary>'
      + '<div style="margin-top:10px">';
    cards.forEach(function (x, i) {
      h += '<div class="rowitem"><span class="rn">' + pad2(i + 1) + '</span><div class="rt"><div class="txt" style="margin-top:0;max-height:52px"><b>' + esc(x.q) + '</b><br>' + esc(x.a) + '</div></div>' + '<div class="ra">' + rowDelBtn('data-delcard="' + esc(x.id) + '"') + '</div></div>';
    });
    h += '</div><div class="field" style="margin-top:10px"><label>새 카드 — 질문</label><input class="in" id="eduNewQ" placeholder="예) 오늘 배운 한 가지는?"></div>'
      + '<div class="field"><label>새 카드 — 답</label><input class="in" id="eduNewA" placeholder="답을 한 줄로"></div>'
      + '<button type="button" class="btn primary" id="eduAdd">카드 추가</button></details>';
    return h;
  },
  bind: function (b, p) {
    $('eduShow').addEventListener('click', function () {
      $('eduABox').hidden = false; $('eduShow').hidden = true; $('eduAgainBtn').hidden = false; $('eduKnowBtn').hidden = false;
    });
    function next(markAgain) {
      var cards = eduCards(), idx = Number(lsJson('town_edu_idx_v1', 0)) || 0;
      if (idx < 0 || idx >= cards.length) idx = 0;
      var id = cards[idx].id;
      var again = eduAgain();
      if (markAgain) { if (again.indexOf(id) < 0) again.push(id); }
      else { again = again.filter(function (x) { return x !== id; }); }
      lsSet('town_edu_again_v1', JSON.stringify(again));
      lsSet('town_edu_idx_v1', JSON.stringify((idx + 1) % cards.length));
      toast(markAgain ? '다시 풀기 목록에 담았어요 — 내일 다시 만나요' : '알았음 — 다음 카드로');
      openPin(curPinIdx);
    }
    $('eduAgainBtn').addEventListener('click', function () { next(true); });
    $('eduKnowBtn').addEventListener('click', function () { next(false); });
    sheetBody.querySelectorAll('[data-delcard]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-delcard');
        var cards = eduCards().filter(function (x) { return x.id !== id; });
        if (!cards.length) cards = EDU_DEFAULT.slice();
        lsSet('town_edu_cards_v1', JSON.stringify(cards));
        lsSet('town_edu_again_v1', JSON.stringify(eduAgain().filter(function (x) { return x !== id; })));
        lsSet('town_edu_idx_v1', JSON.stringify(0));
        toast('카드를 지웠습니다'); openPin(curPinIdx);
      });
    });
    $('eduAdd').addEventListener('click', function () {
      var q = $('eduNewQ').value.trim(), a = $('eduNewA').value.trim();
      if (!q || !a) { toast('질문과 답을 둘 다 적어 주세요'); return; }
      var cards = eduCards(); cards.push({ id: uid('c'), q: q, a: a }); lsSet('town_edu_cards_v1', JSON.stringify(cards));
      toast('카드를 추가했습니다'); openPin(curPinIdx);
    });
  }
};

WIDGETS.edu_conf = {
  html: function (b, p) {
    var all = lsJson('town_edu_conf_v1', []); if (!Array.isArray(all)) all = [];
    var today = all.filter(function (x) { return x && x.d === todayISO(); });
    var cnt = [0, 0, 0, 0, 0]; today.forEach(function (x) { if (x.v >= 1 && x.v <= 5) cnt[x.v - 1]++; });
    var labels = ['전혀 모르겠다', '조금', '반반', '꽤 안다', '확실하다'];
    var h = '<p class="hintline" style="margin:0 0 10px">답을 고르기 전에 <b>얼마나 확신하는지</b> 먼저 눌러요. 3 이하는 오답 다시 풀기로 모아요.</p>';
    h += '<div class="grid3" style="grid-template-columns:repeat(5,1fr);gap:6px">';
    for (var i = 0; i < 5; i++) h += '<button type="button" class="btn' + (i < 3 ? '' : ' primary') + '" data-conf="' + (i + 1) + '" style="flex-direction:column;padding:9px 4px;gap:1px"><b style="font-size:16px">' + (i + 1) + '</b><span style="font-size:9px;font-weight:600;opacity:.75">' + labels[i] + '</span></button>';
    h += '</div>';
    h += '<div class="sec-lb">오늘의 확신도 (' + today.length + '회)</div><div>';
    for (var k = 0; k < 5; k++) {
      var pct = today.length ? Math.round(cnt[k] / today.length * 100) : 0;
      h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px"><span class="pill" style="width:26px;justify-content:center">' + (k + 1) + '</span><div style="flex:1;height:8px;background:#EEF2F6;border-radius:99px;overflow:hidden"><i style="display:block;height:100%;width:' + pct + '%;background:' + (k < 3 ? '#FF5A5F' : '#1B2025') + ';border-radius:99px"></i></div><span style="font-size:11px;color:#64748B;width:24px;text-align:right">' + cnt[k] + '</span></div>';
    }
    h += '</div>';
    return h;
  },
  bind: function (b, p) {
    sheetBody.querySelectorAll('[data-conf]').forEach(function (el) {
      el.addEventListener('click', function () {
        var v = Number(el.getAttribute('data-conf'));
        var all = lsJson('town_edu_conf_v1', []); if (!Array.isArray(all)) all = [];
        all.push({ d: todayISO(), v: v }); lsSet('town_edu_conf_v1', JSON.stringify(all));
        toast(v <= 3 ? '확신도 ' + v + ' — 내일 다시 풀기로 모았어요' : '확신도 ' + v + ' — 잘하고 있어요');
        openPin(curPinIdx);
      });
    });
  }
};

WIDGETS.edu_again = {
  html: function (b, p) {
    var ids = eduAgain(), cards = eduCards().filter(function (c) { return ids.indexOf(c.id) >= 0; });
    var h = '<div class="kpi-row"><div class="kpi"><b>' + cards.length + '</b><span>다시 풀 카드</span></div><div class="kpi"><b>' + eduCards().length + '</b><span>전체 카드</span></div></div>';
    if (!cards.length) {
      h += '<div class="empty"><div class="empty-ic">✅</div><b>다시 풀 카드가 없어요</b><p>① 오늘 인출 카드에서 <b>다시 — 내일 또</b>를 누르면 여기 모여요.<br>틀린 걸 숨기지 않는 게 인출의 핵심이에요.</p><button type="button" class="btn coral" id="goCard">① 오늘 인출 카드 열기</button></div>';
      return h;
    }
    cards.forEach(function (c) {
      h += '<div class="rowitem"><span class="rn" style="background:#FF5A5F">↺</span><div class="rt"><b>' + esc(c.q) + '</b>'
        + '<details style="margin-top:5px"><summary style="font-size:11.5px;font-weight:700;color:#FF5A5F;cursor:pointer">정답 보기</summary><div class="txt" style="max-height:none">' + esc(c.a) + '</div></details></div>'
        + '<div class="ra"><button type="button" class="btn sm coral" data-again-ok="' + esc(c.id) + '">알았음</button></div></div>';
    });
    h += '<p class="hintline">알았음을 누르면 이 목록에서 빠져요.</p>';
    return h;
  },
  bind: function (b, p) {
    var go = $('goCard'); if (go) go.addEventListener('click', function () { openPin(0); });
    sheetBody.querySelectorAll('[data-again-ok]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-again-ok');
        lsSet('town_edu_again_v1', JSON.stringify(eduAgain().filter(function (x) { return x !== id; })));
        toast('알았음 — 다시 풀기 목록에서 뺐어요'); openPin(curPinIdx);
      });
    });
  }
};

var EDU_WALL_DEF = [
  { img: 'assets/town-day.webp', cap: '수변 한옥 타운 — 오늘의 캠퍼스' },
  { img: 'assets/interior-edu.webp', cap: '에듀테크관 — 인출이 남는 자리' },
  { img: 'assets/interior-craft.webp', cap: '전통공예관 — 손끝에서 완성' },
  { img: 'assets/interior-saju.webp', cap: '사주·타로관 — 오늘의 한 장' }
];
WIDGETS.edu_wall = {
  html: function (b, p) {
    var w = lsJson('town_edu_wall_v1', null);
    if (!Array.isArray(w) || w.length !== 4) { w = EDU_WALL_DEF.map(function (x) { return x.cap; }); lsSet('town_edu_wall_v1', JSON.stringify(w)); }
    var h = '<p class="hintline" style="margin:0 0 10px">오늘 이해한 것을 <b>그림 + 한 줄</b>로 벽에 걸어 둬요. 한 줄은 직접 고칠 수 있어요.</p><div class="grid2" style="gap:8px">';
    EDU_WALL_DEF.forEach(function (x, i) {
      h += '<figure class="wallfig"><img src="' + x.img + '" alt="" loading="lazy"><input class="in" data-wi="' + i + '" maxlength="42" value="' + esc(w[i] || '') + '" aria-label="이해 그림 ' + (i + 1) + ' 한 줄"></figure>';
    });
    h += '</div>';
    return h;
  },
  bind: function () {
    var w = lsJson('town_edu_wall_v1', []); if (!Array.isArray(w)) w = [];
    sheetBody.querySelectorAll('[data-wi]').forEach(function (el) {
      el.addEventListener('input', function () {
        w[Number(el.getAttribute('data-wi'))] = el.value;
        lsSet('town_edu_wall_v1', JSON.stringify(w));
      });
    });
  }
};

/* ---- 9.3 크래노프리 전통공예관 ---- */
var CRANOFREE_URL = 'https://cranofree.lovable.app';
var CRAFT_CAT_DEF = [
  { id: 'k1', n: '자개 스마트톡·키링 원데이', c: '체험', st: '판매 중', p: '45,000원' },
  { id: 'k2', n: '전통 자개 보석함', c: '자개', st: '제작 중' },
  { id: 'k3', n: '오행 원석 팔찌', c: '원석', st: '제작 중' },
  { id: 'k4', n: '자개 사주 굿즈', c: '사주', st: '후보' },
  { id: 'k5', n: '도자 다기 세트', c: '도자', st: '후보' }
];
var CRAFT_ST = ['후보', '제작 중', '촬영 준비', '판매 중'];
function craftCat() { var c = lsJson('town_craft_catalog_v1', null); if (!Array.isArray(c) || !c.length) { c = CRAFT_CAT_DEF.slice(); lsSet('town_craft_catalog_v1', JSON.stringify(c)); } return c; }

WIDGETS.craft_catalog = {
  html: function (b, p) {
    var list = craftCat();
    var h = '<div class="inline" style="margin:0 0 12px"><a class="btn primary" id="crHome" href="' + CRANOFREE_URL + '" target="_blank" rel="noopener">🌐 크래노프리 홈페이지 열기</a></div>'
      + '<div class="kpi-row"><div class="kpi"><b>' + list.length + '</b><span>등록 작품</span></div><div class="kpi"><b>' + list.filter(function (x) { return x.st === '판매 중'; }).length + '</b><span>판매 중</span></div></div><div>';
    list.forEach(function (x) {
      h += '<div class="rowitem"><span class="rn">' + esc(x.c.slice(0, 1)) + '</span><div class="rt"><b>' + esc(x.n) + '</b><div class="sub">' + esc(x.c) + (x.p ? ' · ' + esc(x.p) : '') + ' · <span class="pill">' + esc(x.st) + '</span></div></div>'
        + '<div class="ra"><select class="sel" data-cst="' + esc(x.id) + '" aria-label="' + esc(x.n) + ' 상태" style="padding:4px 6px;font-size:11.5px;width:auto">'
        + CRAFT_ST.map(function (s) { return '<option' + (s === x.st ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'
        + rowDelBtn('data-cdel="' + esc(x.id) + '"') + '</div></div>';
    });
    h += '</div><div class="sec-lb">작품 추가</div><div class="grid2"><div class="field" style="margin:0"><label>작품 이름</label><input class="in" id="cNewN" placeholder="예) 자개 손거울"></div><div class="field" style="margin:0"><label>재료·분류</label><input class="in" id="cNewC" placeholder="예) 자개"></div></div><div style="margin-top:8px"><button type="button" class="btn primary" id="cAdd">카탈로그에 추가</button></div><p class="hintline">가격은 확정된 것만 표시해요 — 바뀌면 카탈로그에서 바로 고칩니다.</p>';
    return h;
  },
  bind: function () {
    sheetBody.querySelectorAll('[data-cst]').forEach(function (el) {
      el.addEventListener('change', function () {
        var id = el.getAttribute('data-cst'), list = craftCat();
        list.forEach(function (x) { if (x.id === id) x.st = el.value; });
        lsSet('town_craft_catalog_v1', JSON.stringify(list)); toast('상태를 바꿨어요'); openPin(curPinIdx);
      });
    });
    sheetBody.querySelectorAll('[data-cdel]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-cdel');
        lsSet('town_craft_catalog_v1', JSON.stringify(craftCat().filter(function (x) { return x.id !== id; })));
        toast('작품을 뺐습니다'); openPin(curPinIdx);
      });
    });
    $('cAdd').addEventListener('click', function () {
      var n = $('cNewN').value.trim(), c = $('cNewC').value.trim() || '공예';
      if (!n) { toast('작품 이름을 적어 주세요'); return; }
      var list = craftCat(); list.push({ id: uid('k'), n: n, c: c, st: '후보' });
      lsSet('town_craft_catalog_v1', JSON.stringify(list)); toast('카탈로그에 추가했습니다'); openPin(curPinIdx);
    });
  }
};

var CRAFT_ONEDAY_DEF = { name: '구리 자개 사주 원데이', people: 5, mins: 90, mat: 8000, fee: 45000, pf: 18 };
WIDGETS.craft_oneday = {
  html: function (b, p) {
    var saved = lsJson('town_craft_oneday_v1', null);
    var f = (saved && typeof saved === 'object') ? saved : CRAFT_ONEDAY_DEF;
    var h = '<div class="field"><label>체험 이름</label><input class="in" id="odName" maxlength="40" placeholder="예) 구리 자개 사주 원데이" value="' + esc(f.name || '') + '"></div>'
      + '<div class="grid3"><div class="field"><label>인원 (명)</label><input class="in" id="odPeople" inputmode="numeric" placeholder="5" value="' + esc(f.people || '') + '"></div>'
      + '<div class="field"><label>소요 (분)</label><input class="in" id="odMins" inputmode="numeric" placeholder="90" value="' + esc(f.mins || '') + '"></div>'
      + '<div class="field"><label>1인 재료비</label><input class="in" id="odMat" inputmode="numeric" placeholder="8000" value="' + esc(f.mat || '') + '"></div></div>'
      + '<div class="grid2"><div class="field"><label>1인 참가비 (원)</label><input class="in" id="odFee" inputmode="numeric" placeholder="45000" value="' + esc(f.fee || '') + '"></div>'
      + '<div class="field"><label>플랫폼 수수료 (%)</label><input class="in" id="odPf" inputmode="numeric" placeholder="18" value="' + esc(f.pf == null ? 18 : f.pf) + '"></div></div>'
      + '<div class="kpi-row"><div class="kpi"><b id="odRev">0원</b><span>총 매출</span></div><div class="kpi"><b id="odCost">0원</b><span>재료·수수료</span></div><div class="kpi"><b id="odMargin">0원</b><span>예상 마진</span></div></div>'
      + '<div id="odWarn" class="hintline" style="margin-top:4px"></div>'
      + '<div class="inline" style="margin-top:10px"><button type="button" class="btn primary" id="odCopy">기획안 복사</button><button type="button" class="btn" id="odClear">비우기</button></div>'
      + '<p class="hintline">수수료 기본 18%(솜씨당 클래스) · 프립은 19.8%. 계산은 메모용이에요.</p>';
    return h;
  },
  bind: function () {
    function read() { return { name: $('odName').value.trim(), people: num($('odPeople').value), mins: num($('odMins').value), mat: num($('odMat').value), fee: num($('odFee').value), pf: num($('odPf').value) }; }
    function paint() {
      var v = read(), rev = v.people * v.fee, mat = v.people * v.mat, pfCost = Math.round(rev * v.pf / 100), cost = mat + pfCost, mg = rev - cost;
      $('odRev').textContent = won(rev); $('odCost').textContent = won(cost); $('odMargin').textContent = won(mg);
      $('odMargin').style.color = mg < 0 ? '#E8484E' : '#161B22';
      $('odWarn').textContent = (v.fee && v.mat && v.fee < v.mat) ? '⚠ 1인 참가비가 재료비보다 낮아요 — 마이너스예요.' : (rev ? '재료 ' + won(mat) + ' + 수수료 ' + v.pf + '% ' + won(pfCost) + ' 차감' : '');
      lsSet('town_craft_oneday_v1', JSON.stringify(v));
    }
    ['odName', 'odPeople', 'odMins', 'odMat', 'odFee', 'odPf'].forEach(function (id) { $(id).addEventListener('input', paint); });
    paint();
    $('odCopy').addEventListener('click', function () {
      var v = read(), rev = v.people * v.fee, mat = v.people * v.mat, pfCost = Math.round(rev * v.pf / 100), cost = mat + pfCost, mg = rev - cost;
      var t = '[크래노프리 원데이 체험 기획안]\n체험명: ' + (v.name || '[확인 필요]') + '\n인원: ' + (v.people || '?') + '명 · 소요: ' + (v.mins || '?') + '분\n정가: ' + won(v.fee) + ' · 재료비: ' + won(v.mat) + ' · 플랫폼 수수료: ' + v.pf + '%'
        + '\n총 매출: ' + won(rev) + ' · 비용 합: ' + won(cost) + ' · 예상 마진: ' + won(mg);
      copyText(t, '기획안을 복사했습니다');
    });
    $('odClear').addEventListener('click', function () { lsSet('town_craft_oneday_v1', JSON.stringify({ name: '', people: 0, mins: 0, mat: 0, fee: 0, pf: 18 })); openPin(curPinIdx); toast('비웠습니다'); });
  }
};

WIDGETS.craft_copy = {
  html: function (b, p) {
    var f = lsJson('town_craft_copy_v1', {}) || {};
    var h = '<div class="field"><label>작품명</label><input class="in" id="ccArt" maxlength="30" placeholder="예) 자개 손거울" value="' + esc(f.art || '') + '"></div>'
      + '<div class="grid2"><div class="field"><label>특징 키워드</label><input class="in" id="ccFeat" maxlength="40" placeholder="예) 하루에 하나씩 완성" value="' + esc(f.feat || '') + '"></div>'
      + '<div class="field"><label>누구에게</label><input class="in" id="ccWho" maxlength="30" placeholder="예) 나를 위한 선물" value="' + esc(f.who || '') + '"></div></div>'
      + '<div class="sec-lb">카피 3안</div><div id="ccOut"></div>'
      + '<p class="hintline">마음에 드는 문장을 눌러 복사하세요. 더 다듬을 땐 <b>07번 크레노프리</b>에게 맡겨 보세요.</p>';
    return h;
  },
  bind: function () {
    function lines() {
      var art = $('ccArt').value.trim() || '전통공예', feat = $('ccFeat').value.trim() || '전통의 결을 그대로', who = $('ccWho').value.trim() || '오늘의 나';
      return ['손끝에서 완성되는 ' + art, who + '를 위한 ' + art + ' — ' + feat, '지금 예약하고 나만의 ' + art + '을(를) 가져가세요.'];
    }
    function paint() {
      var ls = lines();
      $('ccOut').innerHTML = ls.map(function (t, i) { return '<div class="copyline"><span>' + esc(t) + '</span><button type="button" class="btn sm" data-ccopy="' + i + '">복사</button></div>'; }).join('');
      $('ccOut').querySelectorAll('[data-ccopy]').forEach(function (el) {
        el.addEventListener('click', function () { copyText(ls[Number(el.getAttribute('data-ccopy'))], '카피를 복사했습니다'); });
      });
      lsSet('town_craft_copy_v1', JSON.stringify({ art: $('ccArt').value.trim(), feat: $('ccFeat').value.trim(), who: $('ccWho').value.trim() }));
    }
    ['ccArt', 'ccFeat', 'ccWho'].forEach(function (id) { $(id).addEventListener('input', paint); });
    paint();
  }
};

var CRAFT_NOTES_DEF = '솜씨당 #59452 · 45,000원 · 모집 ON (예약 0)\n프립 194018 · 45,000원 · 12/19 회차 취소, 일단 보류\n크몽 #891423 · 30,000원 · 승인 완료';
WIDGETS.craft_notes = {
  html: function (b, p) {
    var v = lsGet('town_craft_notes_v1', null);
    if (v === null) { v = CRAFT_NOTES_DEF; lsSet('town_craft_notes_v1', v); }
    var chk = lsJson('town_craft_check_v1', {}) || {};
    var items = ['전시 일정 확인', '가격표 갱신', '작품 사진 촬영'];
    var h = '<div class="field"><label for="cnBox">전시·판매 메모</label><textarea id="cnBox" class="ta" rows="5" placeholder="전시 일정, 거래처, 판매처 메모…">' + esc(v) + '</textarea></div>'
      + '<div class="sec-lb">이번 주 체크</div>';
    items.forEach(function (t, i) { h += '<label class="checkline"><input type="checkbox" data-cchk="' + i + '"' + (chk[i] ? ' checked' : '') + '> ' + t + '</label>'; });
    h += '<div class="inline" style="margin-top:10px"><button type="button" class="btn primary" id="cnCopy">메모 복사</button></div>';
    return h;
  },
  bind: function () {
    var box = $('cnBox'), t = null;
    box.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { lsSet('town_craft_notes_v1', box.value); }, 350); });
    $('cnCopy').addEventListener('click', function () { copyText(box.value, '메모를 복사했습니다'); });
    sheetBody.querySelectorAll('[data-cchk]').forEach(function (el) {
      el.addEventListener('change', function () {
        var c = lsJson('town_craft_check_v1', {}) || {};
        c[Number(el.getAttribute('data-cchk'))] = el.checked;
        lsSet('town_craft_check_v1', JSON.stringify(c));
      });
    });
  }
};

/* ---- 9.4 사주·타로관 ---- */
var TAROT = [
  ['0', '바보', '새 출발', '한 박자 쉼', '작게라도 첫걸음 한 칸'],
  ['I', '마법사', '재료는 다 있다', '도구 점검', '가진 것부터 다시 세어 보기'],
  ['II', '여사제', '조용한 직감', '안쪽 목소리 듣기', '결정 전에 하루 묵혀 보기'],
  ['III', '황후', '풍요와 돌봄', '나부터 챙기기', '먹고 자고 쉬는 걸 먼저 챙기기'],
  ['IV', '황제', '질서와 기반', '틀 다듬기', '할 일 목록을 세 줄로 줄이기'],
  ['V', '교황', '배움과 조언', '내 기준 먼저', '믿을 만한 사람에게 한 번 묻기'],
  ['VI', '연인', '선택과 균형', '기준 세우기', '둘 중 하나만 고르기'],
  ['VII', '전차', '밀고 나가기', '속도 조절', '오늘 한 가지는 끝까지 해 보기'],
  ['VIII', '힘', '부드러운 용기', '스스로 다독임', '화내지 말고 한 번 더 설명하기'],
  ['IX', '은둔자', '잠깐의 거리', '혼자만의 시간', '10분 조용히 혼자 있기'],
  ['X', '운명의 수레바퀴', '흐름이 바뀜', '한 번 더 점검', '오늘 생긴 변화를 한 줄 적기'],
  ['XI', '정의', '공정과 균형', '팩트 확인', '숫자와 다이어리 한 번 더 맞춰 보기'],
  ['XII', '매달린 사람', '잠시 멈춤', '시선 바꾸기', '다른 각도에서 한 번 다시 보기'],
  ['XIII', '죽음', '끝과 새 시작', '정리와 이별', '안 쓰는 것 하나 오늘 버리기'],
  ['XIV', '절제', '균형과 배합', '온도 조절', '일과 쉼의 비율을 반반으로'],
  ['XV', '악마', '집착과 유혹', '단단히 끊기', '나를 잡는 습관 하나만 멀리 두기'],
  ['XVI', '탑', '낡은 틀이 무너짐', '다시 세우기', '무너진 걸 다시 짓는 데 필요한 한 가지'],
  ['XVII', '별', '희망과 회복', '작은 위로', '오늘 나에게 칭찬 한 줄'],
  ['XVIII', '달', '흐릿한 불안', '확인하기', '불안한 생각을 종이에 한 줄 적기'],
  ['XIX', '태양', '밝음과 활기', '감사 찾기', '오늘 좋았던 일 한 가지 적기'],
  ['XX', '심판', '부름과 재회', '다시 도전', '미뤄 둔 연락 하나 넣기'],
  ['XXI', '세계', '완성과 마무리', '마무리 점검', '진행 중인 일 하나를 오늘 끝내기']
];

var SAJU_PROMPT_DEF = '[직설 팩트 사주 프롬프트]\n생년월일시: {생년월일}\n질문: {질문}\n\n1) 원국·세운의 합·충을 팩트로만 짚어줘.\n2) 일·돈·관계에서 조심할 점 2가지.\n3) 이번 주 당장 할 행동 1가지.\n과장·위로 금지. 의료·투자·법률은 단정하지 마.';
WIDGETS.saju_fortune = {
  html: function () {
    var f = lsJson('town_saju_last_v1', {}) || {};
    var tpl = lsGet('town_saju_prompt_v1', null);
    if (tpl === null) tpl = SAJU_PROMPT_DEF;
    return '<div class="grid2"><div class="field"><label>생년월일</label><input class="in" id="sfBirth" type="date" value="' + esc(f.birth || '') + '"></div>'
      + '<div class="field"><label>태어난 시간 (선택)</label><input class="in" id="sfTime" type="time" value="' + esc(f.time || '') + '"></div></div>'
      + '<div class="field"><label>질문 (선택)</label><input class="in" id="sfQ" maxlength="80" placeholder="예) 2027년 사업운" value="' + esc(f.q || '') + '"></div>'
      + '<div class="field"><label for="sfTpl">직설 팩트 사주 프롬프트 — 기본 템플릿</label><textarea id="sfTpl" class="ta" rows="9">' + esc(tpl) + '</textarea></div>'
      + '<div class="inline"><button type="button" class="btn primary" id="sfCopy">풀이 프롬프트 복사</button></div>'
      + '<p class="hintline">재미와 참고용이에요. 의료·투자·법률은 단정하지 않고, 마지막에 오늘 할 행동 1가지로 정리해요.</p>';
  },
  bind: function () {
    function read() { return { birth: $('sfBirth').value, time: $('sfTime').value, q: $('sfQ').value.trim() }; }
    ['sfBirth', 'sfTime', 'sfQ'].forEach(function (id) { $(id).addEventListener('change', function () { lsSet('town_saju_last_v1', JSON.stringify(read())); }); });
    var tplEl = $('sfTpl'), tplT = null;
    tplEl.addEventListener('input', function () { clearTimeout(tplT); tplT = setTimeout(function () { lsSet('town_saju_prompt_v1', tplEl.value); }, 350); });
    $('sfCopy').addEventListener('click', function () {
      var v = read(); lsSet('town_saju_last_v1', JSON.stringify(v));
      if (!v.birth) { toast('생년월일을 먼저 넣어 주세요'); return; }
      var tpl = (tplEl.value || SAJU_PROMPT_DEF).trim();
      var bstr = v.birth + (v.time ? ' ' + v.time : ' (시간 모름)');
      var qstr = v.q || '2027 신년운세';
      var t = (tpl.indexOf('{생년월일}') >= 0 || tpl.indexOf('{질문}') >= 0)
        ? tpl.replace('{생년월일}', bstr).replace('{질문}', qstr)
        : '[생년월일시] ' + bstr + '\n[질문] ' + qstr + '\n\n' + tpl;
      copyText(t, '풀이 프롬프트를 복사했습니다');
    });
  }
};

WIDGETS.tarot = {
  html: function () {
    var td = lsJson('town_tarot_today_v1', null);
    var fresh = !td || td.d !== todayISO();
    var h = '<p class="hintline" style="margin:0 0 6px">오늘 하루 한 장만. 정해진 답보다 <b>오늘의 시선</b>으로 봐요 (재미로).</p>';
    h += '<div class="tarot" id="tarotBox">';
    if (fresh) {
      h += '<div class="tarot-card" style="border-style:dashed;color:#94A3B8"><div class="tn">TAROT</div><div class="tname">아직 카드를<br>뽑지 않았어요</div><div class="tpos">22장 중 한 장</div></div>';
      h += '</div><div class="inline"><button type="button" class="btn coral grow" id="tarotDraw">오늘의 카드 뽑기</button></div>';
    } else {
      var c = TAROT[td.i % TAROT.length];
      h += '<div class="tarot-card' + (td.rev ? ' rev' : '') + '"><div class="tn">' + c[0] + ' · ' + (td.rev ? '역방향' : '정방향') + '</div><div class="tname">' + esc(c[1]) + '</div><div class="tpos">' + esc(td.rev ? c[3] : c[2]) + '</div></div></div>';
      h += '<div class="resultbox"><div class="rk"><span>오늘의 한 줄</span><span>' + (td.rev ? '역방향' : '정방향') + '</span></div><div class="rv">' + esc(td.rev ? c[3] : c[2]) + ' — ' + esc(c[4]) + '</div></div>';
      h += '<div class="inline" style="margin-top:10px"><button type="button" class="btn" id="tarotRedraw">새로 뽑기</button><button type="button" class="btn" id="tarotCopy">한 줄 복사</button></div>';
    }
    return h;
  },
  bind: function () {
    var td = lsJson('town_tarot_today_v1', null);
    function draw() {
      var i = Math.floor(Math.random() * TAROT.length), rev = Math.random() < 0.35;
      lsSet('town_tarot_today_v1', JSON.stringify({ d: todayISO(), i: i, rev: rev }));
      openPin(curPinIdx); toast('오늘의 카드를 뽑았어요');
    }
    var d = $('tarotDraw'); if (d) d.addEventListener('click', draw);
    var r = $('tarotRedraw'); if (r) r.addEventListener('click', draw);
    var cp = $('tarotCopy');
    if (cp) cp.addEventListener('click', function () {
      var t = lsJson('town_tarot_today_v1', null); if (!t) return;
      var c = TAROT[t.i % TAROT.length];
      copyText('[오늘의 타로 1장 · ' + todayKor() + ']\n' + c[1] + ' (' + (t.rev ? '역방향' : '정방향') + ') — ' + (t.rev ? c[3] : c[2]) + '\n오늘의 한 줄: ' + c[4], '타로 한 줄을 복사했습니다');
    });
  }
};

var SAJU_REPORT_BASE = 'https://solvarkstudio-star.github.io/saju-report-web/';
var SAJU_REPORT_DELUXE = SAJU_REPORT_BASE + 'deluxe.html';

WIDGETS.saju_report = {
  html: function () {
    var url = lsGet('town_saju_report_url_v1', '');
    if (!url) { url = SAJU_REPORT_DELUXE; lsSet('town_saju_report_url_v1', url); }
    return '<p class="hintline" style="margin:0 0 10px">유료 리포트가 <b>기본 연결</b>돼 있어요. 아래 버튼으로 새 탭에서 바로 열거나, 다른 주소로 바꿔 저장할 수 있어요.</p>'
      + '<div class="field"><label for="srUrl">유료 리포트 주소 (URL)</label><input class="in" id="srUrl" type="url" inputmode="url" placeholder="https://…" value="' + esc(url) + '"></div>'
      + '<div class="inline"><button type="button" class="btn" id="srSave">주소 저장</button><a class="btn primary" id="srOpen" href="' + esc(url) + '" target="_blank" rel="noopener">유료 리포트 열기 ↗</a></div>'
      + '<div class="inline" style="margin-top:8px"><a class="btn" id="srBasic" href="' + SAJU_REPORT_BASE + '" target="_blank" rel="noopener">기본 요약 리포트 열기 ↗</a></div>'
      + '<div class="sec-lb">리포트 구성 메모</div>'
      + '<div class="resultbox"><div class="rk"><span>연동 상태</span></div><div class="rv">① 무료 한 줄 운세 → ② 유료 리포트(사주·신년운세·궁합) → ③ 결제 후 대화가 꼬리에 꼬리를 무는 구조. 확정된 가격과 결제 수단만 안내에 써요.</div></div>';
  },
  bind: function () {
    $('srSave').addEventListener('click', function () {
      var u = $('srUrl').value.trim() || SAJU_REPORT_DELUXE;
      if (!/^https?:\/\//i.test(u)) { toast('http:// 또는 https://로 시작하는 주소를 넣어 주세요'); return; }
      lsSet('town_saju_report_url_v1', u);
      $('srUrl').value = u;
      $('srOpen').href = u;
      toast(u === SAJU_REPORT_DELUXE ? '기본 유료 리포트 주소로 저장했습니다' : '유료 리포트 주소를 저장했습니다');
    });
    $('srOpen').addEventListener('click', function (e) {
      var u = $('srUrl').value.trim();
      if (!/^https?:\/\//i.test(u)) { e.preventDefault(); toast('http:// 또는 https://로 시작하는 주소를 넣어 주세요'); return; }
      $('srOpen').href = u;
      lsSet('town_saju_report_url_v1', u);
    });
  }
};

var SAJU_HOOK_DEF = [
  ['사주에 신점에 바친 돈만, 오백만. 결국 직접 만들었습니다.',
   '이직해도 될까… 언제쯤 연락 올까… 2027 정미년에 물어보세요.',
   '을사년엔 울었고, 병오년엔 탔고, 정미년엔 어떡하죠?',
   '2027 정미년, 돈이 들어오는 사람은 이 글자 하나가 다릅니다.',
   '신년운세 비싸게 보기 전에, 3줄 팩트부터 확인하세요.'],
  ['나도 모르게 갖다 바치는 돈들 — 복채 내다 지갑이 비었습니까.',
   '올해 신년운세, “돌아간다”는 말만 들으셨나요?',
   '병오년은 지나갔고 정미년이 옵니다. 내 사주에 미(未)가 있나요?',
   '을사·병오·정미, 3년 흐름을 한 장으로 정리했습니다.',
   '질문이 달라지면 운세 정확도도 달라집니다. 프롬프트 1개.']
];
var STUDIO_HOOK_DEF = [
  ['대행사 월 200만 원 주던 일, 이 화면 하나로 끝냅니다.',
   '도매글 복붙에 매일 2시간? 켜두면 알아서 올라갑니다.',
   '사주 3초: 2027 정미년, 이 글자 없으면 돈이 안 모입니다.'],
  ['대행사 없이도 됩니다. 월 200만 원 아끼는 화면, 10초만 보세요.',
   '도매글 복붙 2시간을 3초로. 이 화면이 다 합니다.',
   '3초 안에 알려드립니다 — 2027 정미년, 내 사주에 이 글자.']
];
WIDGETS.hook = {
  html: function (b, p) {
    var isStudio = current === 'studio';
    var topic = lsGet(isStudio ? 'town_hook_studio_v1' : 'town_hook_saju_v1', isStudio ? '오피스 화면' : '2027 신년운세');
    var h = '<div class="field"><label>' + (isStudio ? '화면·주제' : '주제 키워드') + '</label><input class="in" id="hkTopic" maxlength="30" value="' + esc(topic) + '"></div>'
      + '<div class="sec-lb">' + (isStudio ? '첫 1.5초 훅 3안' : '콘텐츠 훅 5안') + '</div><div id="hkOut"></div>'
      + '<div class="inline" style="margin-top:10px"><button type="button" class="btn primary" id="hkShuffle">다른 문장 섞기</button><button type="button" class="btn" id="hkCopyAll">전체 복사</button></div>'
      + '<p class="hintline">' + (isStudio ? '첫 1.5초는 손실·역설·숫자·실패 고백 중 하나로. "여러분" 같은 광고 문장 금지.' : '저장·댓글을 부르는 한 문장 훅. 01번 릴스·카피작가에게 더 다듬게 할 수 있어요.') + '</p>';
    return h;
  },
  bind: function (b, p) {
    var isStudio = current === 'studio';
    var key = isStudio ? 'town_hook_studio_v1' : 'town_hook_saju_v1';
    var seed = 0;
    function build(shift) {
      var raw = $('hkTopic').value.trim();
      if (isStudio) {
        if (!raw || raw === '오피스 화면') return STUDIO_HOOK_DEF[shift % STUDIO_HOOK_DEF.length];
        var t = raw;
        var A = [
          t + ', 이거 모르면 오늘도 그냥 지나갑니다.',
          '잠깐 멈추세요 — ' + t + ', 10초면 보입니다.',
          '아무도 안 알려준 ' + t + ', 화면으로 보여드릴게요.'
        ];
        var B = [
          '솔직히 말하면, ' + t + ' 이렇게 하면 반은 먹고 들어갑니다.',
          t + ' 하다가 망한 사람이 마지막에 남긴 한 줄.',
          '3초 뒤에 ' + t + '의 진짜 얼굴이 나옵니다.'
        ];
        return (shift ? B : A);
      }
      if (!raw || raw === '2027 신년운세') return SAJU_HOOK_DEF[shift % SAJU_HOOK_DEF.length];
      var t = raw;
      var S = [
        [t + ', 이거 모르면 올해 돈 새요.', '사주에 "' + t + '" 있다는 말, 어디까지 맞을까요?', '딱 10초만 보세요 — ' + t + ' 이야기.', t + ' 때문에 고생한 사람, 꼭 보세요.', '아무도 안 알려주는 ' + t + ', 세 줄로 정리했습니다.'],
        ['올해 ' + t + ', 좋은 사람은 가까이, 피곤한 사람은 멀리.', '내 사주에 ' + t + '이(가) 있다면? 지금 확인하세요.', t + ' 하나만 바꿨는데 달라진 것들.', '돈이 들어오는 사람들의 ' + t + ' 습관 1가지.', t + ' — 재미로 보는 오늘의 한 줄.']
      ];
      return S[shift % S.length];
    }
    function paint() {
      var lines = build(seed);
      $('hkOut').innerHTML = lines.map(function (t, i) { return '<div class="copyline"><span>' + esc(t) + '</span><button type="button" class="btn sm" data-hcopy="' + i + '">복사</button></div>'; }).join('');
      $('hkOut').querySelectorAll('[data-hcopy]').forEach(function (el) {
        el.addEventListener('click', function () { copyText(lines[Number(el.getAttribute('data-hcopy'))], '훅을 복사했습니다'); });
      });
    }
    $('hkTopic').addEventListener('input', function () { lsSet(key, $('hkTopic').value.trim()); paint(); });
    $('hkShuffle').addEventListener('click', function () { seed++; paint(); toast('문장을 새로 섞었어요'); });
    $('hkCopyAll').addEventListener('click', function () { copyText(build(seed).join('\n'), '전체를 복사했습니다'); });
    paint();
  }
};

/* ---- 9.5 쇼츠·릴스 스튜디오관 ---- */
var SHOTS_DEF = [
  { v: '단골방 업로더 실행 화면', d: '켜두면 알아서 올라갑니다.', s: '단골방 업로더' },
  { v: '3D 한옥 타운 투어', d: '우리 오피스, 직접 걸어서 들어가요.', s: '3D 한옥 타운' },
  { v: '사주 웹앱 36쪽 압축판', d: '생년월일만 넣으면 리포트 완성.', s: '사주 웹앱' }
];
function shotsBlank() { return [{ v: '', d: '', s: '' }, { v: '', d: '', s: '' }, { v: '', d: '', s: '' }]; }
function shotsDefault() { return SHOTS_DEF.map(function (x) { return { v: x.v, d: x.d, s: x.s }; }); }
WIDGETS.shots = {
  html: function () {
    var rows = lsJson('town_shots_today_v1', null);
    if (!Array.isArray(rows) || rows.length !== 3) rows = shotsDefault();
    var h = '<p class="hintline" style="margin:0 0 10px">오늘 찍을 화면 <b>3컷</b>을 적어 두면, 촬영할 때 순서대로 따라가면 돼요.</p>';
    rows.forEach(function (r, i) {
      h += '<div class="sec-lb">컷 ' + pad2(i + 1) + '</div>'
        + '<div class="grid3"><div class="field"><label>화면</label><input class="in" data-sh="' + i + '-v" maxlength="30" placeholder="예) 오피스 전경" value="' + esc(r.v) + '"></div>'
        + '<div class="field"><label>대사</label><input class="in" data-sh="' + i + '-d" maxlength="40" placeholder="한 줄 대사" value="' + esc(r.d) + '"></div>'
        + '<div class="field"><label>자막</label><input class="in" data-sh="' + i + '-s" maxlength="24" placeholder="자막" value="' + esc(r.s) + '"></div></div>';
    });
    h += '<div class="inline" style="margin-top:8px"><button type="button" class="btn primary" id="shBtn">촬영표 복사</button><button type="button" class="btn" id="shClear">오늘 칸 비우기</button></div>';
    return h;
  },
  bind: function () {
    function getRows() { var r = lsJson('town_shots_today_v1', null); return (Array.isArray(r) && r.length === 3) ? r : shotsDefault(); }
    function save() {
      var rows = getRows();
      rows.forEach(function (r, i) {
        var v = sheetBody.querySelector('[data-sh="' + i + '-v"]'), d = sheetBody.querySelector('[data-sh="' + i + '-d"]'), s = sheetBody.querySelector('[data-sh="' + i + '-s"]');
        r.v = v ? v.value : ''; r.d = d ? d.value : ''; r.s = s ? s.value : '';
      });
      lsSet('town_shots_today_v1', JSON.stringify(rows));
    }
    sheetBody.querySelectorAll('[data-sh]').forEach(function (el) { el.addEventListener('input', save); });
    $('shBtn').addEventListener('click', function () {
      save(); var rows = getRows();
      var t = '[오늘 찍을 화면 · ' + todayKor() + ']\n' + rows.map(function (r, i) { return '컷 ' + (i + 1) + ' · 화면: ' + (r.v || '-') + ' / 대사: ' + (r.d || '-') + ' / 자막: ' + (r.s || '-'); }).join('\n');
      copyText(t, '촬영표를 복사했습니다');
    });
    $('shClear').addEventListener('click', function () { lsSet('town_shots_today_v1', JSON.stringify(shotsBlank())); openPin(curPinIdx); toast('오늘 칸을 비웠어요'); });
  }
};

var KEYWORD_DEF = ['직원', '자동화', '사주', '릴스'];
WIDGETS.keyword = {
  html: function () {
    var kw = lsGet('town_keyword_v1', KEYWORD_DEF[0]);
    return '<div class="sec-lb">매니챗 기본 키워드</div><div class="inline" style="margin-bottom:10px">'
      + KEYWORD_DEF.map(function (k) { return '<button type="button" class="btn sm' + (k === kw ? ' coral' : '') + '" data-kw="' + esc(k) + '">' + esc(k) + '</button>'; }).join('')
      + '</div><div class="field"><label for="kwIn">오늘의 댓글 키워드 (한 단어)</label><input class="in" id="kwIn" maxlength="12" style="font-size:18px;font-weight:800;text-align:center" value="' + esc(kw) + '"></div>'
      + '<div class="resultbox"><div class="rk"><span>미리보기</span></div><div class="rv big" id="kwPrev" style="text-align:center">' + esc(kw) + '</div></div>'
      + '<div class="inline" style="margin-top:10px"><button type="button" class="btn primary" id="kwCopy">키워드 복사</button></div>'
      + '<p class="hintline">릴스 캡션 마지막 줄에 <b>' + esc(kw) + '</b>를 넣고, 댓글에 그 단어를 남긴 사람에게 DM·링크를 보내요.</p>';
  },
  bind: function () {
    var inp = $('kwIn');
    function paintKw() {
      var v = inp.value.trim(); lsSet('town_keyword_v1', v);
      $('kwPrev').textContent = v || '—';
      sheetBody.querySelectorAll('[data-kw]').forEach(function (el) { el.classList.toggle('coral', el.getAttribute('data-kw') === v); });
    }
    inp.addEventListener('input', paintKw);
    sheetBody.querySelectorAll('[data-kw]').forEach(function (el) {
      el.addEventListener('click', function () { inp.value = el.getAttribute('data-kw'); paintKw(); });
    });
    $('kwCopy').addEventListener('click', function () { var v = inp.value.trim(); if (!v) { toast('키워드를 먼저 적어 주세요'); return; } copyText(v, '키워드를 복사했습니다'); });
  }
};

var NEXT_POST_DEF = {
  text: '@solvark.studio 정기 루틴: 월·수·금·일 10:00\n다음 편: 프리랜서 3.3% 원천징수 5년치 환급\n댓글 키워드 → DM으로 링크 안내'
};
WIDGETS.nextpost = {
  html: function () {
    var saved = lsJson('town_next_post_v1', null);
    var f = (saved && typeof saved === 'object') ? saved : NEXT_POST_DEF;
    return '<div class="field"><label>올릴 날짜</label><input class="in" id="npDate" type="date" value="' + esc(f.date || '') + '"></div>'
      + '<div class="field"><label for="npText">내일 올릴 글 — 주제·훅·캡션 메모</label><textarea id="npText" class="ta" rows="7" placeholder="주제: 오피스 첫 공개&#10;훅: 이 화면, 10초면 보입니다&#10;캡션: …">' + esc(f.text || '') + '</textarea></div>'
      + '<div class="inline"><button type="button" class="btn primary" id="npCopy">메모 복사</button></div>'
      + '<p class="hintline">여기 적은 메모는 이 브라우저에만 저장돼요. 08번 매일대본이 대본으로 다듬어 줍니다.</p>';
  },
  bind: function () {
    function save() { lsSet('town_next_post_v1', JSON.stringify({ date: $('npDate').value, text: $('npText').value })); }
    $('npDate').addEventListener('change', save);
    $('npText').addEventListener('input', function () { clearTimeout(save._t); save._t = setTimeout(save, 350); });
    $('npCopy').addEventListener('click', function () { copyText(($('npDate').value ? '[' + $('npDate').value + '] ' : '') + $('npText').value, '메모를 복사했습니다'); });
  }
};

/* ---- 9.6 세무·금고관 ---- */
WIDGETS.ledger = {
  html: function () {
    var L = lsJson('town_vault_ledger_v1', null) || { start: 0, rows: [] };
    if (!Array.isArray(L.rows)) L.rows = [];
    var total = Number(L.start) || 0;
    L.rows.forEach(function (r) { total += Number(r.a) || 0; });
    var h = '<div class="kpi-row"><div class="kpi"><b id="ldTotal" style="font-size:24px;color:' + (total < 0 ? '#E8484E' : '#161B22') + '">' + won(total) + '</b><span>남은 돈 (내가 적은 계산)</span></div></div>';
    h += '<div class="sec-lb">시작 잔고</div><div class="inline"><input class="in" id="ldStart" inputmode="numeric" placeholder="0" value="' + (L.start ? Number(L.start).toLocaleString('ko-KR') : '') + '"><button type="button" class="btn" id="ldStartSave">저장</button></div>';
    h += '<div class="sec-lb">입금 · 지출</div>'
      + '<div class="grid2"><div class="field" style="margin:0"><label>항목</label><input class="in" id="ldLabel" maxlength="30" placeholder="예) 업로더 구독 1건"></div><div class="field" style="margin:0"><label>금액 (원)</label><input class="in" id="ldAmt" inputmode="numeric" placeholder="0"></div></div>'
      + '<div class="inline" style="margin-top:8px"><button type="button" class="btn primary grow" id="ldIn">＋ 입금</button><button type="button" class="btn grow" id="ldOut">－ 지출</button></div>';
    if (L.rows.length) {
      h += '<div class="sec-lb">내역 ' + L.rows.length + '건</div><div>';
      L.rows.slice().reverse().forEach(function (r) {
        var a = Number(r.a) || 0;
        h += '<div class="rowitem"><span class="rn" style="background:' + (a >= 0 ? '#12A150' : '#475569') + '">' + (a >= 0 ? '+' : '−') + '</span><div class="rt"><b>' + esc(r.l || '내역') + '</b><div class="sub">' + esc(r.d || '') + '</div></div><div class="ra"><b style="font-size:12.5px;color:' + (a >= 0 ? '#0D7A3E' : '#334155') + '">' + (a >= 0 ? '+' : '−') + won(Math.abs(a)) + '</b>' + rowDelBtn('data-ldel="' + esc(r.id) + '"') + '</div></div>';
      });
      h += '</div>';
    } else {
      h += '<p class="hintline" style="margin-top:12px">아직 내역이 없어요 — 입금·지출을 적으면 바로 계산돼요.</p>';
    }
    h += '<p class="hintline">계좌 잔고와 자동으로 연결되지 않는 <b>메모 계산기</b>예요. 실제 숫자는 통장·카드 명세서와 한 번 더 맞춰 주세요.</p>';
    return h;
  },
  bind: function () {
    function get() { var L = lsJson('town_vault_ledger_v1', null) || { start: 0, rows: [] }; if (!Array.isArray(L.rows)) L.rows = []; return L; }
    $('ldStartSave').addEventListener('click', function () {
      var L = get(); L.start = num($('ldStart').value); lsSet('town_vault_ledger_v1', JSON.stringify(L)); toast('시작 잔고를 저장했습니다'); openPin(curPinIdx);
    });
    function add(sign) {
      var l = $('ldLabel').value.trim(), a = num($('ldAmt').value);
      if (!l) { toast('항목을 적어 주세요'); return; }
      if (!a) { toast('금액을 적어 주세요'); return; }
      var L = get(); L.rows.push({ id: uid('l'), l: l, a: sign * Math.abs(a), d: todayISO() });
      lsSet('town_vault_ledger_v1', JSON.stringify(L)); toast((sign > 0 ? '입금 ' : '지출 ') + won(Math.abs(a)) + ' — 기록했습니다'); openPin(curPinIdx);
    }
    $('ldIn').addEventListener('click', function () { add(1); });
    $('ldOut').addEventListener('click', function () { add(-1); });
    sheetBody.querySelectorAll('[data-ldel]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-ldel'), L = get();
        L.rows = L.rows.filter(function (r) { return r.id !== id; });
        lsSet('town_vault_ledger_v1', JSON.stringify(L)); toast('내역을 지웠습니다'); openPin(curPinIdx);
      });
    });
  }
};

var ORDER_REF_DEF = [
  { n: '사주 웹앱 #902351', m: '55,000 + 옵션 33,000', p: '88,000원' },
  { n: '사주 #891423', m: '50P 리포트 + 오행 키링', p: '30,000원' },
  { n: '단골방 업로더', m: '월 55,000 · 5개월 220,000 · 1년 390,000 · 1PC 전용', p: '월 55,000원' },
  { n: '솜씨당 #59452', m: '90분 원데이 · 정원 5명', p: '45,000원' }
];
var ORDER_ST = ['입금대기', '입금완료', '발송완료'];
WIDGETS.orders = {
  html: function () {
    var list = lsJson('town_orders_v1', []); if (!Array.isArray(list)) list = [];
    var sum = 0; list.forEach(function (o) { sum += Number(o.a) || 0; });
    var h = '<div class="sec-lb" style="margin-top:0">상품 기준표</div><div>';
    ORDER_REF_DEF.forEach(function (x) {
      h += '<div class="rowitem"><span class="rn" style="background:#475569">₩</span><div class="rt"><b>' + esc(x.n) + '</b><div class="sub">' + esc(x.m) + '</div></div><div class="ra"><b style="font-size:12.5px;white-space:nowrap">' + esc(x.p) + '</b></div></div>';
    });
    h += '</div><div class="sec-lb">내 주문</div>';
    if (list.length) {
      h += '<div class="kpi-row"><div class="kpi"><b>' + list.length + '</b><span>주문</span></div><div class="kpi"><b>' + won(sum) + '</b><span>주문 합계</span></div></div>';
      h += '<div><div style="display:grid;grid-template-columns:56px 1fr 86px 76px 24px;gap:6px;font-family:\'JetBrains Mono\',monospace;font-size:8.5px;letter-spacing:.1em;color:#8A97A8;padding:0 0 4px;border-bottom:1px solid #E5EAF0"><span>날짜</span><span>이름</span><span style="text-align:right">금액</span><span style="text-align:center">상태</span><span></span></div>';
      list.slice().reverse().forEach(function (o) {
        var st = ORDER_ST[Number(o.st) || 0] || ORDER_ST[0];
        h += '<div style="display:grid;grid-template-columns:56px 1fr 86px 76px 24px;gap:6px;align-items:center;padding:7px 0;border-bottom:1px dashed #E6EAF0;font-size:12px">'
          + '<span class="mono" style="font-size:10.5px;color:#64748B">' + esc(String(o.d || '').slice(5, 10)) + '</span>'
          + '<span style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(o.n) + '</span>'
          + '<span style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">' + won(o.a) + '</span>'
          + '<button type="button" class="btn sm' + (st === '발송완료' ? '' : (st === '입금완료' ? ' primary' : ' coral')) + '" data-ost="' + esc(o.id) + '" style="padding:3px 5px;font-size:10px">' + st + '</button>'
          + rowDelBtn('data-odel="' + esc(o.id) + '"') + '</div>';
      });
      h += '</div>';
    } else {
      h += '<p class="hintline" style="margin:0 0 4px">아직 주문이 없어요 — 아래에 적으면 <b>입금대기 → 입금완료 → 발송완료</b>로 넘길 수 있어요.</p>';
    }
    h += '<div class="sec-lb">주문 추가</div><div class="grid2"><div class="field" style="margin:0"><label>이름 (닉네임)</label><input class="in" id="orName" maxlength="24" placeholder="예) 단골 A"></div><div class="field" style="margin:0"><label>금액 (원)</label><input class="in" id="orAmt" inputmode="numeric" placeholder="0"></div></div>'
      + '<div class="inline" style="margin-top:8px"><input class="in" id="orDate" type="date" value="' + todayISO() + '" style="max-width:160px"><button type="button" class="btn primary grow" id="orAdd">주문 추가</button></div>';
    return h;
  },
  bind: function () {
    function get() { var l = lsJson('town_orders_v1', []); return Array.isArray(l) ? l : []; }
    $('orAdd').addEventListener('click', function () {
      var n = $('orName').value.trim(), a = num($('orAmt').value), d = $('orDate').value || todayISO();
      if (!n) { toast('이름을 적어 주세요'); return; }
      var l = get(); l.push({ id: uid('o'), d: d, n: n, a: a, st: 0 }); lsSet('town_orders_v1', JSON.stringify(l));
      toast('주문을 추가했습니다 — 입금대기'); openPin(curPinIdx);
    });
    sheetBody.querySelectorAll('[data-ost]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-ost'), l = get();
        l.forEach(function (o) { if (o.id === id) o.st = ((Number(o.st) || 0) + 1) % 3; });
        lsSet('town_orders_v1', JSON.stringify(l)); openPin(curPinIdx);
      });
    });
    sheetBody.querySelectorAll('[data-odel]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-odel');
        lsSet('town_orders_v1', JSON.stringify(get().filter(function (o) { return o.id !== id; })));
        toast('주문을 지웠습니다'); openPin(curPinIdx);
      });
    });
  }
};

var GRANT_DEF = [
  { id: 'g1', n: 'AI 불씨 마감', due: '2026-12-20' },
  { id: 'g2', n: '2027 창업지원사업 통합공고', due: '2026-12-22' },
  { id: 'g3', n: '한국벤처투자 AI 영상 공모전', due: '2026-12-29' },
  { id: 'g4', n: '배움사이버 신청 마감', due: '2026-12-30' },
  { id: 'g5', n: '모두의 창업 3기 예상', due: '2027-01-15' }
];
WIDGETS.grants = {
  html: function () {
    var list = lsJson('town_grants_v1', null);
    if (!Array.isArray(list)) { list = GRANT_DEF.slice(); lsSet('town_grants_v1', JSON.stringify(list)); }
    list = list.slice().sort(function (a, b) { return String(a.due || '').localeCompare(String(b.due || '')); });
    var h = '<p class="hintline" style="margin:0 0 10px">지원사업·공모전 마감을 적어 두면 <b>D-day</b>가 자동으로 매겨져요. 마감 3일 전부터 빨갛게 표시돼요.</p>';
    if (list.length) {
      h += '<div>';
      list.forEach(function (g) {
        var d = dayDiff(g.due); var cls = d === null ? '' : (d < 0 ? 'pill' : (d <= 3 ? 'pill coral' : 'pill ok'));
        h += '<div class="rowitem"><span class="rn" style="background:#1B2025">🎯</span><div class="rt"><b>' + esc(g.n) + '</b><div class="sub">마감 ' + esc(g.due || '-') + ' <span class="' + cls + '">' + (d === null ? '날짜 없음' : dLabel(g.due)) + '</span></div></div><div class="ra">' + rowDelBtn('data-gdel="' + esc(g.id) + '"') + '</div></div>';
      });
      h += '</div>';
    } else {
      h += '<div class="empty"><div class="empty-ic">📅</div><b>등록된 공고가 없어요</b><p>마감일이 정해진 공고·공모전을 아래에 적어 두세요.<br>공고는 <b>첫날</b> 알리고 서류는 전날까지 챙기는 걸 원칙으로 해요.</p></div>';
    }
    h += '<div class="sec-lb">공고 추가</div><div class="field"><label>공고 이름</label><input class="in" id="grName" maxlength="50" placeholder="예) 모두의 창업 3기"></div>'
      + '<div class="inline"><input class="in" id="grDue" type="date" style="max-width:170px"><button type="button" class="btn primary grow" id="grAdd">일정 추가</button></div>';
    return h;
  },
  bind: function () {
    function get() { var l = lsJson('town_grants_v1', []); return Array.isArray(l) ? l : []; }
    $('grAdd').addEventListener('click', function () {
      var n = $('grName').value.trim(), due = $('grDue').value;
      if (!n) { toast('공고 이름을 적어 주세요'); return; }
      if (!due) { toast('마감일을 골라 주세요'); return; }
      var l = get(); l.push({ id: uid('g'), n: n, due: due }); lsSet('town_grants_v1', JSON.stringify(l));
      toast('공고를 추가했습니다 — ' + dLabel(due)); openPin(curPinIdx);
    });
    sheetBody.querySelectorAll('[data-gdel]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-gdel');
        lsSet('town_grants_v1', JSON.stringify(get().filter(function (g) { return g.id !== id; })));
        toast('공고를 지웠습니다'); openPin(curPinIdx);
      });
    });
  }
};

WIDGETS.receipts = {
  html: function () {
    var list = lsJson('town_receipts_v1', []); if (!Array.isArray(list)) list = [];
    var sum = 0; list.forEach(function (r) { sum += Number(r.a) || 0; });
    var h = '<div class="kpi-row"><div class="kpi"><b>' + list.length + '</b><span>영수증</span></div><div class="kpi"><b>' + won(sum) + '</b><span>합계</span></div></div>';
    if (list.length) {
      h += '<div>';
      list.slice().reverse().forEach(function (r) {
        h += '<div class="rowitem"><span class="rn" style="background:#475569">🧾</span><div class="rt"><b>' + esc(r.t || '지출') + '</b><div class="sub">' + esc(r.d || '') + '</div></div><div class="ra"><b style="font-size:12.5px">' + won(r.a) + '</b>' + rowDelBtn('data-rdel="' + esc(r.id) + '"') + '</div></div>';
      });
      h += '</div>';
    } else {
      h += '<div class="empty"><div class="empty-ic">🗃️</div><b>서랍이 비어 있어요</b><p>날짜·항목·금액만 적어 두면 합계가 바로 나와요.<br>세무 신고 대행은 하지 않아요 — 확인할 것만 정리해요.</p></div>';
    }
    h += '<div class="sec-lb">영수증 추가</div><div class="grid2"><div class="field" style="margin:0"><label>항목</label><input class="in" id="rcItem" maxlength="30" placeholder="예) 재료비"></div><div class="field" style="margin:0"><label>금액 (원)</label><input class="in" id="rcAmt" inputmode="numeric" placeholder="0"></div></div>'
      + '<div class="inline" style="margin-top:8px"><input class="in" id="rcDate" type="date" value="' + todayISO() + '" style="max-width:160px"><button type="button" class="btn primary grow" id="rcAdd">서랍에 넣기</button></div>';
    return h;
  },
  bind: function () {
    function get() { var l = lsJson('town_receipts_v1', []); return Array.isArray(l) ? l : []; }
    $('rcAdd').addEventListener('click', function () {
      var t = $('rcItem').value.trim(), a = num($('rcAmt').value), d = $('rcDate').value || todayISO();
      if (!t) { toast('항목을 적어 주세요'); return; }
      var l = get(); l.push({ id: uid('r'), d: d, t: t, a: a }); lsSet('town_receipts_v1', JSON.stringify(l));
      toast('영수증을 서랍에 넣었습니다'); openPin(curPinIdx);
    });
    sheetBody.querySelectorAll('[data-rdel]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-rdel');
        lsSet('town_receipts_v1', JSON.stringify(get().filter(function (r) { return r.id !== id; })));
        toast('영수증을 뺐습니다'); openPin(curPinIdx);
      });
    });
  }
};

/* ---- 9.7 명상 정자 ---- */
var breath = { run: false, t: null, phase: 0, cycles: 0 };
WIDGETS.breath = {
  html: function () {
    return '<div class="breath-wrap"><div class="breath-orb" id="brOrb">준비</div><div class="breath-meta" id="brMeta">4초 들이쉬고 · 4초 멈추고 · 6초 내쉬기</div></div>'
      + '<div class="kpi-row"><div class="kpi"><b id="brCycle">0</b><span>호흡 세기</span></div><div class="kpi"><b id="brState" style="font-size:16px">쉬는 중</b><span>지금 상태</span></div></div>'
      + '<div class="inline"><button type="button" class="btn primary grow" id="brBtn">숨 고르기 시작</button></div>'
      + '<p class="hintline">시작하면 원이 커지고 작아져요. 화면을 잠깐 봐도, 눈을 감아도 좋아요.</p>';
  },
  bind: function () {
    var orb = $('brOrb'), st = $('brState'), cyc = $('brCycle'), btn = $('brBtn');
    var phases = [['들이쉬고', 4000, 'in'], ['멈추고', 4000, 'hold'], ['내쉬고', 6000, 'out']];
    breath = { run: false, t: null, phase: 0, cycles: breath.cycles || 0 };
    function step() {
      if (!breath.run) return;
      var ph = phases[breath.phase];
      orb.className = 'breath-orb ' + ph[2]; orb.textContent = ph[0];
      if (st) st.textContent = ph[0];
      breath.t = setTimeout(function () {
        if (!breath.run) return;
        breath.phase = (breath.phase + 1) % 3;
        if (breath.phase === 0) { breath.cycles++; if (cyc) cyc.textContent = String(breath.cycles); }
        step();
      }, ph[1]);
    }
    if (cyc) cyc.textContent = String(breath.cycles);
    btn.addEventListener('click', function () {
      if (breath.run) { WIDGETS.breath.stop(); return; }
      breath.run = true; breath.phase = 0; breath.t = null;
      btn.textContent = '멈추기'; btn.classList.remove('primary');
      step();
    });
  },
  stop: function () {
    breath.run = false; if (breath.t) clearTimeout(breath.t); breath.t = null;
    var o = $('brOrb'); if (o) { o.className = 'breath-orb'; o.textContent = '준비'; }
    var b = $('brBtn'); if (b) { b.textContent = '숨 고르기 시작'; b.classList.add('primary'); }
    var s = $('brState'); if (s) s.textContent = '쉬는 중';
  }
};

var FORTUNE_LINES = [
  '오늘은 지갑이 든든해 보이는 날. 카드값은 내일의 나에게 맡기세요.',
  '누가 "밥 한번"이라고 하면 웃으며 "다음에 꼭"이라고 답하는 게 오늘의 행운법.',
  '오늘 미룬 일은 내일의 나도 미루고 싶어합니다. 딱 하나만 하세요.',
  '커피 한 잔 값에 행복을 사는 날. 단, 두 잔은 안 됩니다.',
  '오늘은 말보다 손이 빠른 날. 답장은 짧게, 일은 하나만.',
  '어제의 걱정은 오늘 보니 밥값도 안 되는 경우가 많아요. 내려놓기.',
  '투자운: 푸드코트 불고기 세트 1개. 여력이 되면 사드세요.',
  '오늘 누군가 내 이름을 부르면 "할 일"일 확률이 높아요. 웃으며 대답하기.',
  '오늘의 귀인: 택배 기사님. 문 앞에서 얼른 받으세요.',
  '무한 새로고침 대신 한 번만 확인하는 게 오늘의 재물운에 좋아요.',
  '점심 메뉴를 3분 안에 못 정하면 오늘 운은 이미 결정됐습니다.',
  '복채는 마음으로. 0원 내고도 덕담은 받아 갑니다.',
  '오늘 자는 시간이 곧 성실함입니다. 휴대폰은 베개 말고 멀리.',
  '오늘은 "아까워서"가 아니라 "다음에"라고 말해도 되는 날.',
  '행운 색: 누런 종이색은 피하고 차콜·코랄. 지갑도 같은 색으로.',
  '하루에 하나만 끝내도 이번 주는 이깁니다. 오늘은 그 하나.'
];
var LANTERN_SVG = '<svg viewBox="0 0 96 120" aria-hidden="true"><g class="glow"><circle cx="48" cy="58" r="36" fill="rgba(255,150,120,.38)"/></g><line x1="48" y1="6" x2="48" y2="22" stroke="#94A3B8" stroke-width="2"/><rect x="34" y="20" width="28" height="6" rx="2" fill="#2A3038"/><rect class="body" x="26" y="26" width="44" height="56" rx="14" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1.5"/><path d="M26 42 h44 M26 58 h44" stroke="rgba(0,0,0,.08)" stroke-width="1.5"/><rect x="34" y="82" width="28" height="6" rx="2" fill="#2A3038"/><path d="M40 92 q8 14 16 0" stroke="#FF5A5F" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>';

WIDGETS.lantern = {
  html: function () {
    var d = new Date(); var doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    var line = FORTUNE_LINES[doy % FORTUNE_LINES.length];
    var L = lsJson('town_lantern_v1', null) || { d: todayISO(), n: 0 };
    if (L.d !== todayISO()) L = { d: todayISO(), n: 0 };
    var lit = L.n > 0;
    var h = '<div class="lantern-wrap"><div class="lantern' + (lit ? ' lit' : '') + '" id="lantern">' + LANTERN_SVG + '</div>'
      + '<p class="hintline" style="text-align:center;margin:8px 0 0">' + esc(line) + '</p></div>'
      + '<div class="kpi-row" style="margin-top:12px"><div class="kpi"><b id="lanternN">' + L.n + '</b><span>오늘 켜진 소원 등불</span></div><div class="kpi"><b>0원</b><span>복채 (마음으로만)</span></div></div>'
      + '<div class="inline"><button type="button" class="btn coral grow" id="lanternBtn">🪔 소원 등불 켜기 (무료)</button></div>'
      + '<p class="hintline">복채는 마음으로만 받아요 — 오늘의 한 줄 운세는 재미로 보는 유머예요.</p>';
    return h;
  },
  bind: function () {
    $('lanternBtn').addEventListener('click', function () {
      var L = lsJson('town_lantern_v1', null) || { d: todayISO(), n: 0 };
      if (L.d !== todayISO()) L = { d: todayISO(), n: 0 };
      L.n++; lsSet('town_lantern_v1', JSON.stringify(L));
      $('lantern').classList.add('lit'); $('lanternN').textContent = String(L.n);
      toast('소원 등불을 켰어요 — 오늘 ' + L.n + '번째 (복채는 마음으로만, 0원)');
    });
  }
};

var TEAS = ['대추차', '유자차', '녹차', '보리차', '캐모마일'];
var tea = { run: false, t: null, left: 180, pick: '대추차' };
WIDGETS.tea = {
  html: function () {
    var pick = lsGet('town_tea_v1', '대추차'); if (TEAS.indexOf(pick) < 0) pick = '대추차';
    return '<div class="teacups">' + TEAS.map(function (t) { return '<button type="button" class="teabtn' + (t === pick ? ' on' : '') + '" data-tea="' + t + '">' + t + '</button>'; }).join('') + '</div>'
      + '<div class="teatimer" id="teaTimer">03:00</div>'
      + '<div class="hintline" id="teaMsg" style="text-align:center;margin:0 0 10px">3분이면 향이 퍼져요. 그동안 어깨를 한번 내려 보세요.</div>'
      + '<div class="inline"><button type="button" class="btn primary grow" id="teaBtn">차 우리기 시작</button><button type="button" class="btn" id="teaReset">처음으로</button></div>'
      + '<p class="hintline">타이머는 이 화면을 열어 둔 동안만 돌아가요.</p>';
  },
  bind: function () {
    var pick = lsGet('town_tea_v1', '대추차'); if (TEAS.indexOf(pick) < 0) pick = '대추차';
    tea = { run: false, t: null, left: 180, pick: pick };
    var tm = $('teaTimer'), msg = $('teaMsg'), btn = $('teaBtn');
    function paint() { tm.textContent = pad2(Math.floor(tea.left / 60)) + ':' + pad2(tea.left % 60); }
    function tick() {
      if (!tea.run) return;
      tea.left--; paint();
      if (tea.left <= 0) {
        tea.run = false; tm.textContent = '00:00';
        msg.textContent = '차가 잘 우러났어요 ☕ — 한 모금 천천히 드셔요.';
        btn.textContent = '차 우리기 시작'; btn.classList.add('primary');
        toast('차가 잘 우러났어요 ☕'); return;
      }
      tea.t = setTimeout(tick, 1000);
    }
    sheetBody.querySelectorAll('[data-tea]').forEach(function (el) {
      el.addEventListener('click', function () {
        tea.pick = el.getAttribute('data-tea'); lsSet('town_tea_v1', tea.pick);
        sheetBody.querySelectorAll('.teabtn').forEach(function (x) { x.classList.toggle('on', x === el); });
        toast(tea.pick + ' — 따뜻하게 우려요');
      });
    });
    btn.addEventListener('click', function () {
      if (tea.run) { tea.run = false; if (tea.t) clearTimeout(tea.t); btn.textContent = '계속 우리기'; btn.classList.add('primary'); msg.textContent = tea.pick + ' — 잠깐 멈췄어요.'; return; }
      tea.run = true; btn.textContent = '멈추기'; btn.classList.remove('primary'); msg.textContent = tea.pick + ' 우려지는 중…'; paint(); tick();
    });
    $('teaReset').addEventListener('click', function () { tea.run = false; if (tea.t) clearTimeout(tea.t); tea.left = 180; paint(); btn.textContent = '차 우리기 시작'; btn.classList.add('primary'); msg.textContent = '3분이면 향이 퍼져요. 그동안 어깨를 한번 내려 보세요.'; });
    paint();
  },
  stop: function () { tea.run = false; if (tea.t) clearTimeout(tea.t); tea.t = null; }
};

var TOMORROW_DEF = '가장 큰 1가지 끝내고 가기';
WIDGETS.tomorrow = {
  html: function () {
    var f = lsJson('town_tomorrow_one_v1', null) || { text: TOMORROW_DEF, d: '' };
    return '<p class="hintline" style="margin:0 0 10px">내일 딱 <b>한 가지</b>만 정해요. 욕심내지 않고 하나만.</p>'
      + '<div class="field"><label for="tmText">내일 한 가지</label><input class="in" id="tmText" maxlength="60" style="font-size:15px;font-weight:700" placeholder="예) 업로더 안내문 1차 마무리" value="' + esc(f.text || '') + '"></div>'
      + '<div class="inline"><button type="button" class="btn primary grow" id="tmSave">저장</button></div>'
      + (f.text ? '<div class="resultbox" style="margin-top:12px"><div class="rk"><span>내일 한 가지</span><span>' + esc(f.d || '') + '</span></div><div class="rv big">' + esc(f.text) + '</div><label class="checkline" style="margin-top:8px"><input type="checkbox" id="tmDone"' + (f.done ? ' checked' : '') + '> 해냈어요 ✓</label></div>' : '<p class="hintline">저장하면 여기에 오늘의 한 가지가 박혀요.</p>');
  },
  bind: function () {
    $('tmSave').addEventListener('click', function () {
      var t = $('tmText').value.trim(); if (!t) { toast('내일 한 가지를 적어 주세요'); return; }
      lsSet('town_tomorrow_one_v1', JSON.stringify({ text: t, d: todayKor(), done: false }));
      toast('내일 한 가지를 정했어요'); openPin(curPinIdx);
    });
    var ck = $('tmDone');
    if (ck) ck.addEventListener('change', function () { lsSet('town_tomorrow_one_v1', JSON.stringify({ text: $('tmText').value.trim(), d: todayKor(), done: ck.checked })); toast(ck.checked ? '해냈어요 ✓' : '내일 다시 체크해요'); });
  }
};

/* ============================ 9.5 WATERFRONT LOUNGE · MEETING ============================ */
/* 수변 라운지 — 링크드인형 입주자·방문자 네트워킹 디렉토리.
   정적 사이트라 내 기기(localStorage)에만 저장되며 외부로 전송하지 않는다. */
var LK_ME = 'town_lounge_me_v1', LK_CARDS = 'town_lounge_cards_v1', LK_FILTER = 'town_lounge_filter_v1';
var LOUNGE_TAGS = ['AI·개발', '에듀테크', '콘텐츠·마케팅', '창업·투자', '공예·디자인'];
var LOUNGE_SAMPLE = [
  { id: 'svk', official: true, name: '서경옥', role: 'SOLVARK · Founder & CEO', tags: ['AI·개발', '창업·투자'], line: '9년 현장 실무를 AI 시스템으로 연결합니다 — AI 오피스 · 에듀테크.', tel: '010-7582-8504', email: 'solvark.studio@gmail.com', url: 'https://solvarkstudio-star.github.io/solvark-office/intro/' },
  { id: 's1', sample: true, name: '김도윤', role: 'LearnLoop(가상) · 에듀테크 PM', tags: ['에듀테크', 'AI·개발'], line: '학습 데이터로 아이마다 맞는 퀴즈 난이도를 설계합니다.' },
  { id: 's2', sample: true, name: '박서연', role: 'Studio Hanok(가상) · 브랜드 디자이너', tags: ['콘텐츠·마케팅', '공예·디자인'], line: '전통 공예 브랜드의 전시와 패키지를 디자인합니다.' },
  { id: 's3', sample: true, name: '이준호', role: 'Bluewater Ventures(가상) · 초기 투자 심사역', tags: ['창업·투자', 'AI·개발'], line: '초기 팀의 제품과 시장 검증을 함께 봅니다.' },
  { id: 's4', sample: true, name: '최민지', role: '프리랜서(가상) · 콘텐츠 전략가', tags: ['콘텐츠·마케팅'], line: '릴스와 뉴스레터로 브랜드의 이야기를 만듭니다.' }
];
var lngState = { tab: 'members', filter: lsGet(LK_FILTER, '전체') || '전체', open: '', ok: '', keep: false };
var curTag = '';

function loungeMe() { var o = lsJson(LK_ME, null); return (o && o.name) ? o : null; }
function loungeWallet() { var a = lsJson(LK_CARDS, []); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; }
function loungeAll() {
  var out = LOUNGE_SAMPLE.slice();
  var me = loungeMe();
  if (me) out.unshift({ id: 'me', me: true, name: me.name, role: me.role || '', tags: me.tag ? [me.tag] : [], line: me.line || '', contact: me.contact || '' });
  return out;
}
function loungeGet(id) { var all = loungeAll(); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
function loungeInWallet(id) { return loungeWallet().indexOf(id) >= 0; }
function loungeExchanged() { return loungeWallet().map(loungeGet).filter(Boolean); }

function loungeVcf(c) {
  var L = ['BEGIN:VCARD', 'VERSION:3.0', 'PRODID:-//SOLVARK//Waterfront Lounge Card//KO', 'FN;CHARSET=UTF-8:' + c.name];
  if (c.role) L.push('TITLE;CHARSET=UTF-8:' + c.role);
  if (c.tel) L.push('TEL;TYPE=CELL:' + c.tel);
  if (c.email) L.push('EMAIL;TYPE=WORK:' + c.email);
  if (c.url) L.push('URL:' + c.url);
  if (c.contact) L.push('NOTE;CHARSET=UTF-8:연락처 ' + c.contact);
  if (c.line) L.push('NOTE;CHARSET=UTF-8:' + c.line);
  if (c.official) L.push('ORG;CHARSET=UTF-8:SOLVARK (솔브아크)');
  if (c.sample) L.push('NOTE;CHARSET=UTF-8:샘플 프로필 — 가상의 예시입니다');
  L.push('END:VCARD');
  return L.join('\r\n');
}
function loungeCardText(c) {
  var rows = [c.name + (c.role ? ' · ' + c.role : '')];
  if (c.line) rows.push(c.line);
  if (c.tags && c.tags.length) rows.push('분야: ' + c.tags.join(', '));
  if (c.contact) rows.push('연락처: ' + c.contact);
  if (c.tel) rows.push('전화: ' + c.tel);
  if (c.email) rows.push('이메일: ' + c.email);
  if (c.url) rows.push('링크: ' + c.url);
  if (c.sample) rows.push('※ 샘플(데모) 프로필 — 가상의 예시입니다');
  return rows.join('\n');
}
function dlText(name, text, mime) {
  try {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { try { a.remove(); URL.revokeObjectURL(url); } catch (e) {} }, 400);
    return true;
  } catch (e) { return false; }
}

function lngMemberHtml(c) {
  var inW = loungeInWallet(c.id);
  var badge = c.me ? '<span class="mbadge me">내 프로필</span>' : (c.official ? '<span class="mbadge official">공개 프로필</span>' : '<span class="mbadge">샘플</span>');
  var actions;
  if (c.me) {
    actions = '<button type="button" class="btn sm" data-ltab="me">수정하기</button>';
  } else {
    actions = '<button type="button" class="btn sm" data-mdet="' + c.id + '" data-lbl="' + (c.sample ? '미리보기' : '명함 보기') + '">' + (lngState.open === c.id ? '접기' : (c.sample ? '미리보기' : '명함 보기')) + '</button>'
      + (inW ? '<button type="button" class="btn sm" data-ltab="wallet">교환 완료 ✓</button>' : '<button type="button" class="btn sm coral" data-mex="' + c.id + '">명함 교환</button>');
  }
  var h = '<article class="mcard' + (c.me ? ' me' : '') + (c.sample ? ' sample' : '') + '">'
    + '<div class="mava" aria-hidden="true">' + esc((c.name || '?').slice(0, 1)) + '</div>'
    + '<div class="mmain">'
    + '<div class="mhead"><b>' + esc(c.name) + '</b>' + badge + '</div>'
    + (c.role ? '<div class="mrole">' + esc(c.role) + '</div>' : '')
    + ((c.tags && c.tags.length) ? '<div class="mtags">' + c.tags.map(function (t) { return '<span class="mtag">' + esc(t) + '</span>'; }).join('') + '</div>' : '')
    + (c.line ? '<p class="mline">' + esc(c.line) + '</p>' : '')
    + '<div class="mact">' + actions + '</div>';
  if (!c.me) {
    h += '<div class="mdetail" data-mdetail="' + c.id + '"' + (lngState.open === c.id ? '' : ' hidden') + '>'
      + (c.official
        ? '<div class="dl"><b>전화</b><span>' + esc(c.tel) + '</span></div><div class="dl"><b>이메일</b><span>' + esc(c.email) + '</span></div><div class="dl"><b>홈페이지</b><span>' + esc(c.url) + '</span></div>'
        : '<div class="dl"><b>연락처</b><span>샘플 프로필이라 연락처가 없어요 (가상의 예시)</span></div>')
      + (c.contact ? '<div class="dl"><b>연락처</b><span>' + esc(c.contact) + '</span></div>' : '')
      + '<div class="mact">'
      + (c.official && c.url ? '<button type="button" class="btn sm" data-mlink="' + c.id + '">링크 복사</button>' : '')
      + '<button type="button" class="btn sm" data-mvcf="' + c.id + '">명함(.vcf) 저장</button>'
      + '<button type="button" class="btn sm" data-mcopy="' + c.id + '">텍스트 복사</button>'
      + '</div>'
      + '<div class="mexnote">' + (c.sample ? '샘플 배지가 붙은 가상의 예시 프로필입니다 — 실존 인물·회사와 무관해요.' : '솔브아크 공개 페이지에 이미 공개된 정보만 담았습니다.') + '</div>'
      + '</div>';
  }
  h += '</div></article>';
  return h;
}

function lngMembersHtml() {
  var f = lngState.filter || '전체';
  var all = loungeAll();
  var html = '<div class="lng-chips">' + ['전체'].concat(LOUNGE_TAGS).map(function (t) { return '<button type="button" class="lng-chip' + (t === f ? ' on' : '') + '" data-lf="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
  if (lngState.ok) html += '<div class="lng-ok"><span>' + esc(lngState.ok) + '</span><button type="button" class="btn sm" data-ltab="wallet">명함첩 보기</button></div>';
  var shown = all.filter(function (c) { return f === '전체' || (c.tags || []).indexOf(f) >= 0; });
  var mine = shown.filter(function (c) { return c.me; });
  var off = shown.filter(function (c) { return c.official; });
  var smp = shown.filter(function (c) { return c.sample; });
  if (mine.length) html += '<div class="lng-sec">내 프로필 · 방문자</div>' + mine.map(lngMemberHtml).join('');
  if (off.length) html += '<div class="lng-sec">솔브아크 공개 프로필</div>' + off.map(lngMemberHtml).join('');
  if (smp.length) html += '<div class="lng-sec">샘플 프로필 · 가상의 예시 (실존 인물 아님)</div>' + smp.map(lngMemberHtml).join('');
  if (!shown.length) html += '<div class="lng-empty"><b>이 분야의 멤버가 아직 없어요</b><p>다른 분야를 골라 보거나, 내 프로필을 등록해 첫 멤버가 되어 보세요.</p><button type="button" class="btn coral" data-ltab="me">내 프로필 등록</button></div>';
  html += '<p class="hintline">[명함 교환]을 누르면 서로의 명함이 내 명함첩에 담겨요. 지금은 이 기기에만 저장되는 미리보기 버전입니다.</p>';
  return html;
}

function lngMeHtml() {
  var me = loungeMe();
  var d = me || { name: '', role: '', tag: '', line: '', contact: '' };
  curTag = d.tag || '';
  var h = '';
  if (me) h += '<div class="meview"><div class="lng-sec" style="margin-top:0">라운지에 보이는 내 카드</div>' + lngMemberHtml(loungeGet('me')) + '</div>';
  h += '<form class="lng-form" id="lngForm" autocomplete="off">'
    + '<div class="field"><label for="lngName">이름 *</label><input class="in" id="lngName" maxlength="20" placeholder="예) 갱" value="' + esc(d.name) + '"></div>'
    + '<div class="field"><label for="lngRole">직함 · 소속</label><input class="in" id="lngRole" maxlength="40" placeholder="예) 대표 · 솔브아크 / 프리랜서 디자이너" value="' + esc(d.role || '') + '"></div>'
    + '<div class="field"><label>분야 태그</label><div class="tagpick" id="lngTags">' + LOUNGE_TAGS.map(function (t) { return '<button type="button" class="' + (t === curTag ? 'on' : '') + '" data-ltag="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>'
    + '<div class="field"><label for="lngLine">한 줄 소개</label><input class="in" id="lngLine" maxlength="80" placeholder="예) 공예 체험과 AI 콘텐츠를 연결하고 있어요" value="' + esc(d.line || '') + '"></div>'
    + '<div class="field"><label for="lngContact">연락처 또는 링크 (선택)</label><input class="in" id="lngContact" maxlength="60" placeholder="이메일 · 전화 · 링크" value="' + esc(d.contact || '') + '"></div>'
    + '<div class="inline"><button type="submit" class="btn coral grow">' + (me ? '내 카드 수정 저장' : '라운지에 등록') + '</button>' + (me ? '<button type="button" class="btn" id="lngMeDel">등록 삭제</button>' : '') + '</div>'
    + '<p class="hintline">입력한 정보는 이 브라우저(localStorage)에만 저장되고 외부로 전송되지 않아요. 서버 연동 전까지 다른 사람에게는 보이지 않습니다.</p>'
    + '</form>';
  return h;
}

function lngWalletHtml() {
  var list = loungeExchanged();
  if (!list.length) {
    return '<div class="lng-empty"><b>아직 교환한 명함이 없어요</b><p>라운지 멤버에서 [명함 교환]을 누르면<br>서로 주고받은 명함이 여기에 쌓입니다.</p><button type="button" class="btn coral" data-ltab="members">라운지 멤버 보러 가기</button></div>';
  }
  var h = '<div class="lng-sec">교환 완료 · ' + list.length + '장</div>';
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    h += '<div class="wcard">'
      + '<div class="whead"><span class="mava" style="width:30px;height:30px;font-size:11px" aria-hidden="true">' + esc((c.name || '?').slice(0, 1)) + '</span><b>' + esc(c.name) + '</b><span class="wbadge' + (c.sample ? ' demo' : '') + '">' + (c.sample ? '교환 완료 · 데모' : (c.official ? '교환 완료 · 공개' : '교환 완료 · 내 기기')) + '</span></div>'
      + (c.role ? '<div class="mrole">' + esc(c.role) + '</div>' : '')
      + (c.line ? '<p class="mline">' + esc(c.line) + '</p>' : '')
      + '<div class="wact">'
      + '<button type="button" class="btn sm" data-mvcf="' + c.id + '">.vcf 저장</button>'
      + '<button type="button" class="btn sm" data-mcopy="' + c.id + '">텍스트 복사</button>'
      + '<button type="button" class="btn sm ghost" data-mrm="' + c.id + '">빼기</button>'
      + '</div></div>';
  }
  h += '<p class="hintline">현재는 미리보기(정적 버전)라 교환 기록이 내 기기에만 남아요. 서버(Supabase 등) 연동 후 실제 상대와 맞교환됩니다.</p>';
  return h;
}

function loungePaneHtml() {
  if (lngState.tab === 'me') return lngMeHtml();
  if (lngState.tab === 'wallet') return lngWalletHtml();
  return lngMembersHtml();
}

function openLounge(tab) {
  lngState.tab = tab || 'members';
  renderLounge();
}
function renderLounge() {
  var sc = (lngState.keep && sheetIsOpen()) ? sheetBody.scrollTop : 0;
  lngState.keep = false;
  var tab = lngState.tab;
  var me = loungeMe();
  var html = '<div class="lng-notice">현재는 미리보기(정적 버전)로 내 기기에만 저장되며, 실제 다른 사람과 실시간 공유는 서버(Supabase 등) 연동 후 열립니다.</div>'
    + '<div class="lng-tabs" role="tablist">'
    + '<button type="button" class="lng-tab' + (tab === 'members' ? ' on' : '') + '" role="tab" data-lt="members">라운지 멤버 <span class="cnt">' + loungeAll().length + '</span></button>'
    + '<button type="button" class="lng-tab' + (tab === 'me' ? ' on' : '') + '" role="tab" data-lt="me">' + (me ? '내 프로필' : '내 프로필 등록') + '</button>'
    + '<button type="button" class="lng-tab' + (tab === 'wallet' ? ' on' : '') + '" role="tab" data-lt="wallet">교환한 명함첩 <span class="cnt">' + loungeWallet().length + '</span></button>'
    + '</div><div id="lngPane">' + loungePaneHtml() + '</div>';
  showSheet('SOLVARK LOUNGE · NETWORKING', '수변 라운지 · 명함 교환', html, '');
  sheetEl.classList.add('lng-sheet');
  bindLounge();
  if (sc) sheetBody.scrollTop = sc;
}

function loungeExchange(id) {
  var c = loungeGet(id); if (!c) return;
  var w = loungeWallet();
  if (w.indexOf(id) < 0) w.push(id);
  lsSet(LK_CARDS, JSON.stringify(w));
  lngState.ok = '명함을 주고받았어요 — ' + c.name + ' 님 명함이 내 명함첩에 저장됐어요.';
  lngState.keep = true;
  renderLounge();
  toast('명함 교환 완료 — ' + c.name + (c.sample ? ' (데모)' : ''));
}

function bindLounge() {
  var body = sheetBody;
  body.querySelectorAll('.lng-tab').forEach(function (el) { el.addEventListener('click', function () { lngState.tab = el.getAttribute('data-lt'); lngState.ok = ''; lngState.open = ''; renderLounge(); }); });
  body.querySelectorAll('[data-ltab]').forEach(function (el) { el.addEventListener('click', function () { lngState.tab = el.getAttribute('data-ltab'); lngState.ok = ''; lngState.open = ''; renderLounge(); }); });
  body.querySelectorAll('[data-lf]').forEach(function (el) { el.addEventListener('click', function () { lngState.filter = el.getAttribute('data-lf'); lsSet(LK_FILTER, lngState.filter); lngState.keep = true; renderLounge(); }); });
  body.querySelectorAll('[data-mex]').forEach(function (el) { el.addEventListener('click', function () { loungeExchange(el.getAttribute('data-mex')); }); });
  body.querySelectorAll('[data-mdet]').forEach(function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-mdet');
      lngState.open = lngState.open === id ? '' : id;
      body.querySelectorAll('[data-mdetail]').forEach(function (d) { d.hidden = d.getAttribute('data-mdetail') !== lngState.open; });
      body.querySelectorAll('[data-mdet]').forEach(function (b) { b.textContent = b.getAttribute('data-mdet') === lngState.open ? '접기' : (b.getAttribute('data-lbl') || '명함 보기'); });
    });
  });
  body.querySelectorAll('[data-mvcf]').forEach(function (el) { el.addEventListener('click', function () { var c = loungeGet(el.getAttribute('data-mvcf')); if (!c) return; var ok = dlText('solvark-lounge-' + c.name + '.vcf', loungeVcf(c), 'text/vcard'); toast(ok ? c.name + ' 명함(.vcf)을 저장했어요' : '파일로 저장하지 못했어요'); }); });
  body.querySelectorAll('[data-mcopy]').forEach(function (el) { el.addEventListener('click', function () { var c = loungeGet(el.getAttribute('data-mcopy')); if (c) copyText(loungeCardText(c), '명함을 복사했습니다'); }); });
  body.querySelectorAll('[data-mlink]').forEach(function (el) { el.addEventListener('click', function () { var c = loungeGet(el.getAttribute('data-mlink')); if (c && c.url) copyText(c.url, '홈페이지 링크를 복사했습니다'); }); });
  body.querySelectorAll('[data-mrm]').forEach(function (el) { el.addEventListener('click', function () { var id = el.getAttribute('data-mrm'); var w = loungeWallet().filter(function (x) { return x !== id; }); lsSet(LK_CARDS, JSON.stringify(w)); lngState.keep = true; renderLounge(); toast('명함첩에서 뺐어요'); }); });
  body.querySelectorAll('[data-ltag]').forEach(function (el) { el.addEventListener('click', function () { var t = el.getAttribute('data-ltag'); curTag = (curTag === t) ? '' : t; el.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ltag') === curTag); }); }); });
  var form = body.querySelector('#lngForm');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var nm = (body.querySelector('#lngName').value || '').trim();
    if (!nm) { toast('이름을 먼저 적어 주세요'); body.querySelector('#lngName').focus(); return; }
    var prof = { name: nm, role: (body.querySelector('#lngRole').value || '').trim(), tag: curTag, line: (body.querySelector('#lngLine').value || '').trim(), contact: (body.querySelector('#lngContact').value || '').trim() };
    lsSet(LK_ME, JSON.stringify(prof));
    lngState.tab = 'members'; lngState.filter = '전체'; lngState.ok = '라운지에 내 프로필을 등록했어요 — 아래 멤버 목록에 내 카드가 추가됐어요.';
    renderLounge();
    toast('내 프로필을 라운지에 등록했어요');
  });
  var del = body.querySelector('#lngMeDel');
  if (del) del.addEventListener('click', function () { lsDel(LK_ME); lngState.tab = 'me'; renderLounge(); toast('내 프로필을 삭제했어요'); });
}

/* ---- 수변 스팟 이동 + 유리 회의실 ---- */
function goSpot(kind) {
  markTarget(null);
  var sel = document.querySelectorAll('.spot, .spotlb');
  for (var i = 0; i < sel.length; i++) sel[i].classList.toggle('act', sel[i].getAttribute('data-spot') === kind);
  function clearAct() { var a = document.querySelectorAll('.spot.act, .spotlb.act'); for (var k = 0; k < a.length; k++) a[k].classList.remove('act'); }
  if (kind === 'meet') walkTo([30.5, 55.2], function () { clearAct(); openMeeting(); });
  else if (kind === 'lounge') walkTo([58.2, 69.2], function () { clearAct(); openLounge('members'); });
  else walkTo([49.4, 82.4], function () { clearAct(); openLounge('members'); });
}

var MEET_STAFF = ['01', '02', '05', '08'];
var MEET_AGENDA = { '01': '오늘 올릴 릴스 첫 1.5초 훅 점검', '02': '2027 지원사업 일정 · 결재', '05': '공고 마감 · 세무 정산 확인', '08': '오늘 브리핑 대본 다듬기' };
function openMeeting() {
  var rows = '';
  for (var i = 0; i < MEET_STAFF.length; i++) {
    var st = staff(MEET_STAFF[i]);
    rows += '<div class="meet-row"><span class="no">' + st.no + '</span><div><b>' + esc(st.name) + '</b><span>' + esc(MEET_AGENDA[st.no]) + '</span></div></div>';
  }
  var html = ''
    + '<div class="meet-axes"><span class="meet-axis hot">경영 본사 축</span><span class="meet-axis">01 본사 대표실</span><span class="meet-axis">유리 회의실</span><span class="meet-axis">06 세무·금고관</span></div>'
    + '<p class="hintline" style="margin:0 0 10px">유리 통창 안, 긴 회의 테이블에 핵심 직원 4인이 차분히 앉아 있어요. 돌아다니지 않고 대표님을 기다립니다.</p>'
    + '<div class="meet-list">' + rows + '</div>'
    + '<div class="meet-status"><i aria-hidden="true"></i>4명 착석 · 대기 중 · 오늘 안건 공유 준비됨</div>'
    + '<p class="hintline">회의실은 <b>본사 대표실(01)</b>과 같은 경영 본사 축이에요. <b>세무·금고관(06)</b>도 같은 축으로 묶여 결재·정산이 이어집니다.</p>';
  var foot = '<button type="button" class="btn" id="meetTax">세무·금고관 열기</button>'
    + '<button type="button" class="btn" id="meetCall">02 사업기획 호출</button>'
    + '<button type="button" class="btn coral grow" id="meetGo">오늘 결재함 열기 →</button>';
  showSheet('경영 본사 축 · 01 HQ · MEETING ROOM', '유리 회의실 · MEETING ROOM', html, foot);
  $('meetGo').addEventListener('click', function () { closeSheet(true); enterBuilding('hq'); openPin(0); });
  $('meetTax').addEventListener('click', function () { closeSheet(true); enterBuilding('tax'); });
  $('meetCall').addEventListener('click', function () { openCall('02', ''); });
}

/* ---- 낮 / 밤 모드 ---- */
var MODE_KEY = 'town_mode_v1';
var townMode = lsGet(MODE_KEY, 'day') === 'night' ? 'night' : 'day';
function ensureNightBg() { var img = $('townBgNight'); if (img && !img.getAttribute('src') && img.getAttribute('data-src')) img.src = img.getAttribute('data-src'); }
function applyMode(mode, silent) {
  townMode = mode === 'night' ? 'night' : 'day';
  var st = $('townStage'), tv = $('townView');
  if (st) st.classList.toggle('night', townMode === 'night');
  if (tv) tv.classList.toggle('night', townMode === 'night');
  document.querySelectorAll('.ms-btn').forEach(function (b) { var on = b.getAttribute('data-mode') === townMode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  if (townMode === 'night') ensureNightBg();
  lsSet(MODE_KEY, townMode);
  if (!silent) toast(townMode === 'night' ? '밤 모드 — 블루아워 수변 타운' : '낮 모드 — 맑은 수변 타운');
}

/* ============================ 10. BOOT & EVENTS ============================ */
var booted = false;
function boot() {
  if (booted) return; booted = true;
  avEl = $('townAv'); townCanvas = $('townCanvas'); intCanvas = $('intCanvas'); intBg = $('intBg');
  sheetEl = $('sheet'); sheetBack = $('sheetBack'); sheetBody = $('sheetBody'); sheetFoot = $('sheetFoot');
  sheetKick = $('sheetKick'); sheetTitle = $('sheetTitle');
  townView = $('townView'); interiorView = $('interiorView');

  buildTownMap();
  buildTownLights();
  refreshAvatars(); setAvPos(AV.pos[0], AV.pos[1]);
  $('todayChip').textContent = todayKor();
  applyMode(townMode, true);

  townCanvas.addEventListener('click', function (e) {
    var sp = e.target.closest('[data-spot]');
    if (sp) { goSpot(sp.getAttribute('data-spot')); return; }
    var btn = e.target.closest('[data-b]');
    if (btn) { walkToBuilding(btn.getAttribute('data-b')); return; }
    if (e.target.closest('button')) return;
    var r = townCanvas.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
    if (y < 14) { toast('건물 문이나 수변 데크를 눌러 주세요'); return; }
    goGround(x, y);
  });
  document.querySelectorAll('.ms-btn').forEach(function (b) { b.addEventListener('click', function () { applyMode(b.getAttribute('data-mode')); }); });
  $('townBList').addEventListener('click', function (e) { var btn = e.target.closest('[data-b]'); if (btn) walkToBuilding(btn.getAttribute('data-b')); });
  document.querySelectorAll('.avbtn').forEach(function (btn) { btn.addEventListener('click', function () { setGender(btn.getAttribute('data-gender')); }); });
  $('intPins').addEventListener('click', function (e) { var btn = e.target.closest('.ipin'); if (btn) openPin(Number(btn.getAttribute('data-i'))); });
  var vb = $('townVisBtn'); if (vb) vb.addEventListener('click', openVisSheet);
  $('ipSteps').addEventListener('click', function (e) { var btn = e.target.closest('.step'); if (btn) openPin(Number(btn.getAttribute('data-i'))); });
  $('exitBtn').addEventListener('click', exitInterior);
  $('ipBackBtn').addEventListener('click', exitInterior);
  $('ipCallBtn').addEventListener('click', function () { var b = byId(current); if (b) openCall(b.staff, ''); });
  $('sheetX').addEventListener('click', function () { closeSheet(); });
  sheetBack.addEventListener('click', function () { closeSheet(); });
  ['townLockBtn', 'lockBtn', 'lockBtn2'].forEach(function (id) { var el = $(id); if (el) el.addEventListener('click', lockNow); });
  bindPackUI('packLoadTown', 'packFileTown', 'packClearTown');
  bindPackUI('packLoadTown2', 'packFileTown2', 'packClearTown2');
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheetIsOpen()) closeSheet(); });
  window.addEventListener('resize', function () {
    layoutStage('town'); layoutStage('int');
    if (current) panToPct('int', curPinIdx >= 0 ? byId(current).pins[curPinIdx].x : 50, true);
    else panToPct('town', AV.pos[0], true);
  });
  window.addEventListener('orientationchange', function () { setTimeout(function () { layoutStage('town'); layoutStage('int'); }, 220); });

  layoutStage('town');
  if (layouts.town.narrow) panToPct('town', AV.pos[0], true);
  paintPack(); refreshBadges();
  document.body.dataset.ready = '1';
  setTimeout(function () { BUILDINGS.forEach(function (b) { var im = new Image(); im.src = b.img; }); ensureNightBg(); }, 400);
}

(function initLock() {
  var until = Number(lsGet(UNLOCK_KEY, '0'));
  if (until && Date.now() < until) {
    lockEl.style.display = 'none'; document.body.classList.remove('locked');
    $('app').setAttribute('aria-hidden', 'false');
    boot();
  } else {
    lockEl.style.display = 'flex'; document.body.classList.add('locked');
  }
})();

})();
