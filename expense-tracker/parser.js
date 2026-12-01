/*!
 * expense-tracker/parser.js
 * 삼성·현대·롯데·우리카드 이용내역(.xlsx/.xls-HTML)과 은행 거래내역(.xlsx/.xls/.csv)을
 * 브라우저 안에서만 파싱하는 모듈. Node에서도 require로 쓸 수 있다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ExpenseParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 카테고리 정의
   * ------------------------------------------------------------------ */
  var CATEGORIES = [
    { key: '식비·카페', color: '#f97316' },
    { key: '공과금·관리', color: '#0ea5e9' },
    { key: '보험·건강보험', color: '#8b5cf6' },
    { key: '교통·주유·하이패스', color: '#14b8a6' },
    { key: '쇼핑·온라인', color: '#ec4899' },
    { key: '의료·약국', color: '#ef4444' },
    { key: '구독·IT·해외', color: '#6366f1' },
    { key: '기타', color: '#94a3b8' }
  ];
  var CATEGORY_KEYS = CATEGORIES.map(function (c) { return c.key; });

  /* 브랜드/고유명사: 업종보다 우선 (예: 쿠팡이츠 = PG(온라인)이지만 식비) */
  var BRAND_WORDS = [
    ['한국전력', '공과금·관리'], ['한전', '공과금·관리'], ['도시가스', '공과금·관리'], ['상수도', '공과금·관리'],
    ['건강보험공단', '보험·건강보험'], ['국민연금', '보험·건강보험'], ['건강보험', '보험·건강보험'],
    ['삼성화재', '보험·건강보험'], ['삼성화', '보험·건강보험'], ['현대해상', '보험·건강보험'], ['db손해보험', '보험·건강보험'], ['한화손해보험', '보험·건강보험'],
    ['메리츠화재', '보험·건강보험'], ['kb손해보험', '보험·건강보험'], ['교보생명', '보험·건강보험'], ['삼성생명', '보험·건강보험'],
    ['한국도로공사', '교통·주유·하이패스'], ['하이패스', '교통·주유·하이패스'],
    ['카카오t', '교통·주유·하이패스'], ['카카오택시', '교통·주유·하이패스'], ['카카오_택시', '교통·주유·하이패스'],
    ['티머니', '교통·주유·하이패스'], ['쏘카', '교통·주유·하이패스'], ['코레일', '교통·주유·하이패스'],
    ['쿠팡이츠', '식비·카페'], ['배달의민족', '식비·카페'], ['배민', '식비·카페'], ['요기요', '식비·카페'],
    ['스타벅스', '식비·카페'], ['메가커피', '식비·카페'], ['컴포즈커피', '식비·카페'], ['투썸', '식비·카페'],
    ['쿠팡', '쇼핑·온라인'], ['알리익스프레스', '쇼핑·온라인'], ['aliexpress', '쇼핑·온라인'], ['테무', '쇼핑·온라인'],
    ['다이소', '쇼핑·온라인'], ['이마트', '쇼핑·온라인'], ['홈플러스', '쇼핑·온라인'], ['롯데마트', '쇼핑·온라인'],
    ['무신사', '쇼핑·온라인'], ['11번가', '쇼핑·온라인'], ['지마켓', '쇼핑·온라인'], ['옥션', '쇼핑·온라인'],
    ['트립닷컴', '쇼핑·온라인'], ['야놀자', '쇼핑·온라인'],
    ['google', '구독·IT·해외'], ['구글', '구독·IT·해외'], ['넷플릭스', '구독·IT·해외'], ['netflix', '구독·IT·해외'],
    ['유튜브', '구독·IT·해외'], ['youtube', '구독·IT·해외'], ['스포티파이', '구독·IT·해외'], ['spotify', '구독·IT·해외'],
    ['openai', '구독·IT·해외'], ['챗gpt', '구독·IT·해외'], ['애플', '구독·IT·해외'], ['apple.com', '구독·IT·해외'],
    ['마이크로소프트', '구독·IT·해외'], ['microsoft', '구독·IT·해외'], ['adobe', '구독·IT·해외'],
    ['카페24', '구독·IT·해외'], ['가비아', '구독·IT·해외'], ['후이즈', '구독·IT·해외'],
    ['팬딩', '구독·IT·해외'], ['아임웹', '구독·IT·해외'], ['aws', '구독·IT·해외'],
    ['코웨이', '구독·IT·해외'], ['렌탈', '구독·IT·해외'], ['구독', '구독·IT·해외'],
    ['약국', '의료·약국'], ['병원', '의료·약국'], ['의원', '의료·약국'], ['치과', '의료·약국'], ['한의원', '의료·약국'],
    /* 편의점·마트·서점 등 생활 브랜드 */
    ['지에스25', '식비·카페'], ['gs25', '식비·카페'], ['씨유', '식비·카페'], ['이마트24', '식비·카페'],
    ['세븐일레븐', '식비·카페'], ['스토리웨이', '식비·카페'], ['돈까스', '식비·카페'], ['갈비', '식비·카페'],
    ['하나로마트', '쇼핑·온라인'], ['로컬푸드', '쇼핑·온라인'], ['알라딘', '쇼핑·온라인'],
    ['교보문고', '쇼핑·온라인'], ['예스24', '쇼핑·온라인'], ['트립', '쇼핑·온라인'], ['네이버', '쇼핑·온라인'],
    ['곰탕', '식비·카페'], ['가마솥', '식비·카페'], ['비스트로', '식비·카페'],
    ['군청', '공과금·관리'], ['구청', '공과금·관리'], ['시청', '공과금·관리'], ['에너지', '공과금·관리'],
    ['와이드모바일', '공과금·관리'], ['텔레콤', '공과금·관리'],
    ['이동의즐거움', '교통·주유·하이패스']
  ];

  /* 일반 가맹점 키워드 (업종 정보가 없거나 업종이 애매할 때) */
  var MERCHANT_WORDS = [
    ['식당', '식비·카페'], ['식육', '식비·카페'], ['한식', '식비·카페'], ['중식', '식비·카페'], ['일식', '식비·카페'],
    ['분식', '식비·카페'], ['김밥', '식비·카페'], ['국밥', '식비·카페'], ['횟집', '식비·카페'], ['정육', '식비·카페'],
    ['카페', '식비·카페'], ['커피', '식비·카페'], ['베이커리', '식비·카페'], ['제과', '식비·카페'], ['빵', '식비·카페'],
    ['치킨', '식비·카페'], ['피자', '식비·카페'], ['주점', '식비·카페'], ['호프', '식비·카페'], ['술집', '식비·카페'],
    ['편의점', '식비·카페'], ['급식', '식비·카페'], ['도시락', '식비·카페'], ['반찬', '식비·카페'], ['디저트', '식비·카페'],
    ['전력', '공과금·관리'], ['가스', '공과금·관리'], ['수도', '공과금·관리'], ['관리비', '공과금·관리'],
    ['통신', '공과금·관리'], ['skt', '공과금·관리'], ['kt', '공과금·관리'], ['lgu', '공과금·관리'], ['유플러스', '공과금·관리'],
    ['보험', '보험·건강보험'], ['연금', '보험·건강보험'], ['캐피탈', '기타'],
    ['택시', '교통·주유·하이패스'], ['지하철', '교통·주유·하이패스'], ['버스', '교통·주유·하이패스'],
    ['주유', '교통·주유·하이패스'], ['통행료', '교통·주유·하이패스'], ['주차', '교통·주유·하이패스'],
    ['대리운전', '교통·주유·하이패스'], ['주유소', '교통·주유·하이패스'],
    ['마트', '쇼핑·온라인'], ['매점', '쇼핑·온라인'], ['백화점', '쇼핑·온라인'], ['아울렛', '쇼핑·온라인'],
    ['온라인', '쇼핑·온라인'], ['페이', '쇼핑·온라인'], ['쇼핑', '쇼핑·온라인'], ['스포츠', '쇼핑·온라인'],
    ['약국', '의료·약국'], ['병원', '의료·약국'], ['의원', '의료·약국'], ['피부과', '의료·약국'], ['치과', '의료·약국'],
    ['한의원', '의료·약국'], ['한약', '의료·약국'], ['클리닉', '의료·약국'], ['보건', '의료·약국'],
    ['월세', '공과금·관리'], ['임대료', '공과금·관리'], ['임대', '공과금·관리'],
    /* 해외 가맹점(영문) */
    ['taxi', '교통·주유·하이패스'], ['railway', '교통·주유·하이패스'], ['metro', '교통·주유·하이패스'],
    ['airport', '교통·주유·하이패스'], ['airlines', '교통·주유·하이패스'], ['uber', '교통·주유·하이패스'],
    ['restaurant', '식비·카페'], ['fastfood', '식비·카페'], ['coffee', '식비·카페'], ['luckin', '식비·카페'],
    ['meituan', '식비·카페'], ['starbucks', '식비·카페'], ['bakery', '식비·카페'], ['hotpot', '식비·카페'],
    ['hotel', '기타'], ['jiudian', '기타'], ['resort', '기타'],
    ['cloudflare', '구독·IT·해외'], ['netflix', '구독·IT·해외'], ['spotify', '구독·IT·해외'],
    ['supermarket', '쇼핑·온라인'], ['mart', '쇼핑·온라인'], ['store', '쇼핑·온라인'], ['shop', '쇼핑·온라인'],
    ['pharmacy', '의료·약국'], ['hospital', '의료·약국'], ['clinic', '의료·약국']
  ];

  /* 카드사 업종(가맹점업종) 코드 → 카테고리 */
  var INDUSTRY_MAP = [
    ['공과금', '공과금·관리'], ['전기', '공과금·관리'], ['가스', '공과금·관리'], ['수도', '공과금·관리'],
    ['통신', '공과금·관리'], ['방송', '공과금·관리'], ['관리비', '공과금·관리'],
    ['보험', '보험·건강보험'], ['연금', '보험·건강보험'],
    ['주유', '교통·주유·하이패스'], ['교통', '교통·주유·하이패스'], ['버스', '교통·주유·하이패스'],
    ['지하철', '교통·주유·하이패스'], ['택시', '교통·주유·하이패스'], ['철도', '교통·주유·하이패스'],
    ['항공', '교통·주유·하이패스'], ['주차', '교통·주유·하이패스'],
    ['한식', '식비·카페'], ['중식', '식비·카페'], ['일식', '식비·카페'], ['양식', '식비·카페'],
    ['분식', '식비·카페'], ['패스트푸드', '식비·카페'], ['주점', '식비·카페'], ['카페', '식비·카페'],
    ['제과', '식비·카페'], ['음식', '식비·카페'], ['식품', '식비·카페'], ['뷔페', '식비·카페'],
    ['약국', '의료·약국'], ['병원', '의료·약국'], ['의원', '의료·약국'], ['치과', '의료·약국'],
    ['피부과', '의료·약국'], ['한의원', '의료·약국'], ['의료', '의료·약국'], ['보건', '의료·약국'],
    ['슈퍼마켓', '쇼핑·온라인'], ['연쇄점', '쇼핑·온라인'], ['백화점', '쇼핑·온라인'], ['마트', '쇼핑·온라인'],
    ['편의점', '식비·카페'], ['온라인', '쇼핑·온라인'], ['pg', '쇼핑·온라인'], ['간편결제', '쇼핑·온라인'],
    ['전자상거래', '쇼핑·온라인'], ['홈쇼핑', '쇼핑·온라인'], ['아울렛', '쇼핑·온라인'],
    ['소프트웨어', '구독·IT·해외'], ['정보통신', '구독·IT·해외'], ['인터넷', '구독·IT·해외'],
    ['숙박', '쇼핑·온라인'], ['여행', '쇼핑·온라인']
  ];

  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/\(주\)|주식회사|\(유\)|유한회사/g, '')
      .replace(/[\s\-_.·,()\[\]{}*'"`]/g, '');
  }

  /* 업종 문자열에서 카테고리 찾기 (부분 일치) */
  function industryCategory(industry) {
    var ind = norm(industry);
    if (!ind) return null;
    var best = null, bestLen = 0;
    for (var i = 0; i < INDUSTRY_MAP.length; i++) {
      var w = norm(INDUSTRY_MAP[i][0]);
      if (w && ind.indexOf(w) >= 0 && w.length > bestLen) { best = INDUSTRY_MAP[i][1]; bestLen = w.length; }
    }
    return best;
  }

  function wordCategory(list, merchant) {
    var m = norm(merchant);
    if (!m) return null;
    var best = null, bestLen = 0;
    for (var i = 0; i < list.length; i++) {
      var w = norm(list[i][0]);
      if (w && m.indexOf(w) >= 0 && w.length > bestLen) { best = list[i][1]; bestLen = w.length; }
    }
    return best;
  }

  /**
   * 가맹점명·업종으로 카테고리 추정.
   * 우선순위: 브랜드/고유명사 → 카드사 업종 → 일반 키워드 → 기타
   */
  function classify(merchant, industry, override) {
    if (override && CATEGORY_KEYS.indexOf(override) >= 0) return override;
    var c = wordCategory(BRAND_WORDS, merchant);
    if (c) return c;
    c = industryCategory(industry);
    if (c) return c;
    c = wordCategory(MERCHANT_WORDS, merchant);
    if (c) return c;
    return '기타';
  }

  /* ------------------------------------------------------------------ *
   * 값 파싱 유틸
   * ------------------------------------------------------------------ */
  var AMOUNT_NOISE = /[₩￦원\s,]/g;

  function parseAmount(v) {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).replace(AMOUNT_NOISE, '').replace(/[−–—]/g, '-');
    if (!s || s === '-') return NaN;
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.charAt(0) === '-') { neg = true; s = s.slice(1); }
    s = s.replace(/[^0-9.]/g, '');
    if (!s) return NaN;
    var n = parseFloat(s);
    if (!isFinite(n)) return NaN;
    return neg ? -n : n;
  }

  function pad2(n) { n = String(n); return n.length < 2 ? '0' + n : n; }

  function isoFromYmd(y, m, d) {
    y = parseInt(y, 10); m = parseInt(m, 10); d = parseInt(d, 10);
    if (!(y > 1900 && y < 2200) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function parseDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v.getTime())) {
      return v.getFullYear() + '-' + pad2(v.getMonth() + 1) + '-' + pad2(v.getDate());
    }
    if (typeof v === 'number') {
      if (v > 20000 && v < 80000) { // 엑셀 시리얼
        var dt = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
        return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
      }
      var ns = String(Math.round(v));
      if (ns.length === 8) return isoFromYmd(ns.slice(0, 4), ns.slice(4, 6), ns.slice(6, 8));
      return '';
    }
    var s = String(v).trim();
    var m = s.match(/(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/);
    if (m) return isoFromYmd(m[1], m[2], m[3]);
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return isoFromYmd(m[1], m[2], m[3]);
    m = s.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/);
    if (m) return isoFromYmd('20' + m[1], m[2], m[3]);
    return '';
  }

  function parseTime(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v.getTime())) return pad2(v.getHours()) + ':' + pad2(v.getMinutes());
    if (typeof v === 'number' && v >= 0 && v < 1) { // 엑셀 시간값
      var mins = Math.round(v * 24 * 60);
      return pad2(Math.floor(mins / 60) % 24) + ':' + pad2(mins % 60);
    }
    var s = String(v).trim();
    var m = s.match(/(\d{1,2}):(\d{2})/);
    if (m) return pad2(m[1]) + ':' + m[2];
    m = s.match(/^(\d{2})(\d{2})(\d{2})?$/);
    if (m) return pad2(m[1]) + ':' + m[2];
    return '';
  }

  /* ------------------------------------------------------------------ *
   * 파일 바이트 → 텍스트 (UTF-8 / EUC-KR 자동 감지)
   * ------------------------------------------------------------------ */
  function decodeBytes(buffer) {
    var u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (u8.length >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(u8.subarray(3));
    }
    if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8.length >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (e) { /* EUC-KR 등 */ }
    try {
      return new TextDecoder('euc-kr').decode(u8);
    } catch (e) { /* TextDecoder가 euc-kr 미지원 */ }
    return new TextDecoder('utf-8').decode(u8);
  }

  function isZip(buffer) {
    var u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return u8.length > 3 && u8[0] === 0x50 && u8[1] === 0x4B && (u8[2] === 0x03 || u8[2] === 0x05);
  }

  /* 예전 엑셀(.xls, BIFF8)은 OLE2 복합문서(D0 CF 11 E0)로 시작한다 */
  function isOle(buffer) {
    var u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return u8.length > 8 && u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0;
  }

  function looksLikeHtml(text) {
    var head = text.slice(0, 4000).toLowerCase();
    return head.indexOf('<table') >= 0 || head.indexOf('<html') >= 0 || head.indexOf('<tr') >= 0;
  }

  /* ------------------------------------------------------------------ *
   * HTML 표 → 2차원 배열
   * ------------------------------------------------------------------ */
  function htmlTables(text) {
    var tables = [];
    if (typeof DOMParser !== 'undefined') {
      var doc = new DOMParser().parseFromString(text, 'text/html');
      var els = doc.querySelectorAll('table');
      for (var i = 0; i < els.length; i++) {
        var rows = [];
        var trs = els[i].querySelectorAll('tr');
        for (var j = 0; j < trs.length; j++) {
          var cells = trs[j].querySelectorAll('th,td');
          var row = [];
          for (var k = 0; k < cells.length; k++) {
            row.push((cells[k].textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim());
          }
          rows.push(row);
        }
        tables.push(rows);
      }
      return tables;
    }
    // DOMParser 없을 때 (Node 테스트용) 정규식 폴백
    var reTable = /<table[^>]*>([\s\S]*?)<\/table>/gi, mt;
    while ((mt = reTable.exec(text))) {
      var body = mt[1], rows2 = [], reRow = /<tr[^>]*>([\s\S]*?)<\/tr>/gi, mr;
      while ((mr = reRow.exec(body))) {
        var cells2 = [], reCell = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi, mc;
        while ((mc = reCell.exec(mr[1]))) {
          cells2.push(mc[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim());
        }
        rows2.push(cells2);
      }
      tables.push(rows2);
    }
    return tables;
  }

  /* ------------------------------------------------------------------ *
   * 구분자 텍스트(CSV/TSV) → 2차원 배열
   * ------------------------------------------------------------------ */
  function parseDelimited(text) {
    text = text.replace(/^\uFEFF/, '');
    var firstLine = text.split(/\r?\n/)[0] || '';
    var tabs = (firstLine.match(/\t/g) || []).length;
    var commas = (firstLine.match(/,/g) || []).length;
    var delim = tabs > commas ? '\t' : ',';
    var rows = [], row = [], cur = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else { inQ = false; }
        } else cur += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === delim) {
        row.push(cur); cur = '';
      } else if (ch === '\r') {
        /* skip */
      } else if (ch === '\n') {
        row.push(cur); cur = ''; rows.push(row); row = [];
      } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.map(function (r) { return r.map(function (c) { return String(c).replace(/^\s+|\s+$/g, ''); }); })
      .filter(function (r) { return r.some(function (c) { return c !== ''; }); });
  }

  /* ------------------------------------------------------------------ *
   * 헤더 매핑
   * ------------------------------------------------------------------ */
  var FIELDS = {
    date: ['승인일자', '이용일자', '승인일', '이용일', '거래일자', '거래일시', '거래일', '사용일자', '날짜'],
    time: ['승인시각', '이용시간', '거래시각', '거래시간', '시간'],
    merchant: ['가맹점명', '이용가맹점', '가맹점', '사용처', '거래기록사항', '거래내용', '적요', '내용', '받는분'],
    amount: ['승인금액', '이용금액', '거래금액', '사용금액', '결제금액', '금액'],
    withdraw: ['출금금액', '출금액', '출금', '찾은금액', '지출금액'],
    deposit: ['입금금액', '입금액', '입금', '맡긴금액', '수입금액'],
    balance: ['거래후잔액', '잔액', '잔고'],
    fee: ['수수료'],
    cancelFlag: ['취소여부', '취소구분'],
    cancelDate: ['취소일자', '취소일'],
    cancelAmount: ['취소금액'],
    inst: ['일시불할부구분', '이용구분', '결제구분', '거래구분'],
    status: ['승인구분', '매입여부'],
    kind: ['거래종류'],
    months: ['할부개월'],
    approval: ['승인번호', '거래번호', '전표번호'],
    cardNo: ['카드번호', '카드종류', '이용카드'],
    owner: ['본인가족구분', '카드구분'],
    industry: ['업종', '가맹점업종', '업태']
  };
  var FIELD_ORDER = ['date', 'time', 'merchant', 'withdraw', 'deposit', 'balance', 'fee', 'amount',
    'cancelFlag', 'cancelDate', 'cancelAmount', 'inst', 'status', 'kind', 'months', 'approval',
    'cardNo', 'owner', 'industry'];

  function normHeader(h) {
    return String(h == null ? '' : h).replace(/\s+/g, '').replace(/\((원|건|일|분)\)/g, '').replace(/[₩￦]/g, '');
  }

  function buildHeaderMap(row) {
    var map = {}, used = {};
    // 1차: 정확히 일치
    FIELD_ORDER.forEach(function (f) {
      for (var i = 0; i < row.length; i++) {
        if (used[i]) continue;
        var h = normHeader(row[i]);
        if (!h) continue;
        if (FIELDS[f].some(function (a) { return normHeader(a) === h; })) { map[f] = i; used[i] = 1; break; }
      }
    });
    // 2차: 부분 일치 (금액·날짜 오탐 방지를 위해 일부 필드 제외)
    FIELD_ORDER.forEach(function (f) {
      if (map[f] != null) return;
      if (f === 'amount' || f === 'date') return;
      for (var i = 0; i < row.length; i++) {
        if (used[i]) continue;
        var h = normHeader(row[i]);
        if (!h) continue;
        if (FIELDS[f].some(function (a) { return h.indexOf(normHeader(a)) >= 0; })) { map[f] = i; used[i] = 1; break; }
      }
    });
    return map;
  }

  function headerScore(map) {
    var s = 0;
    if (map.date != null) s += 2;
    if (map.merchant != null) s += 2;
    if (map.amount != null || map.withdraw != null || map.deposit != null) s += 2;
    if (map.approval != null) s += 1;
    if (map.cancelFlag != null) s += 1;
    if (map.industry != null) s += 1;
    return s;
  }

  function findHeader(rows) {
    var best = null;
    var limit = Math.min(rows.length, 30);
    for (var i = 0; i < limit; i++) {
      if (!rows[i] || rows[i].length < 3) continue;
      var map = buildHeaderMap(rows[i]);
      var score = headerScore(map);
      if (score >= 4 && (!best || score > best.score)) best = { index: i, map: map, score: score };
    }
    return best;
  }

  /* ------------------------------------------------------------------ *
   * 표 → 거래 행
   * ------------------------------------------------------------------ */
  function cell(row, i) { return (i != null && i < row.length) ? row[i] : ''; }

  function isSummaryRow(row, map) {
    var d = String(cell(row, map.date)).trim();
    var m = String(cell(row, map.merchant)).trim();
    if (d === '-' || d === '') {
      if (/소계|합계|총|계$/.test(m)) return true;
      if (m === '') return true; // 빈 행
      return false;
    }
    if (/^(합계|소계|총계|총합계)/.test(m)) return true;
    return false;
  }

  function rowsFromTable(rows, opts) {
    opts = opts || {};
    var hd = findHeader(rows);
    if (!hd) return { rows: [], map: null, headerIndex: -1, canceledCount: 0 };
    var map = hd.map, collected = [], out = [], canceled = 0;
    var isBank = opts.type === 'bank';

    for (var i = hd.index + 1; i < rows.length; i++) {
      var r = rows[i];
      if (!r || !r.length) continue;
      if (isSummaryRow(r, map)) continue;
      var date = parseDate(cell(r, map.date));
      if (!date) continue;
      var merchant = String(cell(r, map.merchant) || '').replace(/\s+/g, ' ').trim();

      var amount, flow = 'out';
      if (isBank && (map.withdraw != null || map.deposit != null)) {
        var outAmt = parseAmount(cell(r, map.withdraw));
        var inAmt = parseAmount(cell(r, map.deposit));
        if (isFinite(outAmt) && outAmt > 0) { amount = outAmt; flow = 'out'; }
        else if (isFinite(inAmt) && inAmt > 0) { amount = inAmt; flow = 'in'; }
        else continue;
      } else {
        amount = parseAmount(cell(r, map.withdraw != null ? map.withdraw : map.amount));
        if (!isFinite(amount) || amount === 0) continue;
        if (isBank && amount < 0) { flow = 'in'; amount = -amount; }
        else if (isBank && map.amount != null) {
          var h = normHeader(cell(rows[hd.index], map.amount));
          if (h.indexOf('입출금') >= 0) { flow = 'in'; } // 입출금 한 컬럼: 양수는 입금으로 본다
        }
      }
      if (!merchant && !isBank) continue;
      if (!merchant) merchant = '(내용 없음)';
      var cancelFlag = String(cell(r, map.cancelFlag) || '').trim();
      var cancelDate = String(cell(r, map.cancelDate) || '').trim();
      var cancelAmount = parseAmount(cell(r, map.cancelAmount));
      var isCanceled = amount < 0
        || /취소/.test(cancelFlag) || /^y$/i.test(cancelFlag)
        || (!!cancelDate && cancelDate !== '-')
        || (isFinite(cancelAmount) && cancelAmount > 0);

      var inst = String(cell(r, map.inst) || '').trim();
      var months = String(cell(r, map.months) || '').trim();
      var industry = String(cell(r, map.industry) || '').trim();
      var kind = String(cell(r, map.kind) || '').trim();

      collected.push({
        date: date,
        time: parseTime(cell(r, map.time)),
        merchant: merchant,
        industry: industry,
        kind: kind,
        flow: flow,
        amount: Math.abs(amount),
        canceled: isCanceled,
        inst: inst || (isBank ? (flow === 'in' ? '입금' : '출금') : ''),
        months: months && months !== '-' ? months : '',
        approvalNo: String(cell(r, map.approval) || '').trim(),
        cardNo: String(cell(r, map.cardNo) || '').trim(),
        owner: String(cell(r, map.owner) || '').trim()
      });
    }

    /* 승인취소 짝 처리:
     * 가승인(+) 행과 그 취소(-/전체취소) 행이 같은 승인번호를 쓰면 둘 다 실제 지출이 아니므로 뺀다.
     * (예: 삼성카드 카카오T 가승인 13,700원 → 전체취소 -13,700원) */
    var canceledApprovals = {};
    collected.forEach(function (r) {
      if (r.canceled && r.approvalNo) canceledApprovals[r.approvalNo] = true;
    });
    collected.forEach(function (r) {
      if (r.canceled) { canceled += 1; return; }
      if (r.approvalNo && canceledApprovals[r.approvalNo]) { canceled += 1; return; }
      out.push(r);
    });
    return { rows: out, map: map, headerIndex: hd.index, canceledCount: canceled };
  }

  /* ------------------------------------------------------------------ *
   * 카드사/은행 인식
   * ------------------------------------------------------------------ */
  var BANK_NAMES = [
    ['신협', '신협'], ['새마을', '새마을금고'], ['농협', 'NH농협'], ['올원', 'NH농협'], ['수협', '수협'], ['우체국', '우체국'],
    ['국민', 'KB국민'], ['신한', '신한'], ['하나', '하나'], ['우리', '우리'], ['기업', 'IBK기업'],
    ['카카오뱅크', '카카오뱅크'], ['토스뱅크', '토스뱅크'], ['케이뱅크', '케이뱅크'], ['sc제일', 'SC제일'],
    ['씨티', '씨티'], ['부산', '부산'], ['대구', '대구'], ['광주', '광주'], ['전북', '전북'], ['경남', '경남']
  ];
  var CARD_NAMES = [
    ['삼성', '삼성카드'], ['samsung', '삼성카드'], ['현대', '현대카드'], ['hyundai', '현대카드'],
    ['롯데', '롯데카드'], ['lotte', '롯데카드'], ['우리', '우리카드'], ['woori', '우리카드'],
    ['신한', '신한카드'], ['shinhan', '신한카드'], ['국민', 'KB국민카드'], ['kb', 'KB국민카드'],
    ['하나', '하나카드'], ['hana', '하나카드'], ['농협', 'NH농협카드'], ['nh', 'NH농협카드'],
    ['비씨', 'BC카드'], ['bc', 'BC카드'], ['씨티', '씨티카드'], ['카카오뱅크', '카카오뱅크카드']
  ];

  function detectSource(fileName, type, hintText) {
    var n = String(fileName || '').toLowerCase();
    var i;
    if (type === 'bank') {
      for (i = 0; i < BANK_NAMES.length; i++) if (n.indexOf(BANK_NAMES[i][0]) >= 0) return BANK_NAMES[i][1];
      var t = String(hintText || '').toLowerCase();
      for (i = 0; i < BANK_NAMES.length; i++) if (t.indexOf(BANK_NAMES[i][0]) >= 0) return BANK_NAMES[i][1];
      return '은행';
    }
    for (i = 0; i < CARD_NAMES.length; i++) if (n.indexOf(CARD_NAMES[i][0]) >= 0) return CARD_NAMES[i][1];
    return '카드';
  }

  function guessType(rows) {
    var hd = findHeader(rows || []);
    if (hd) {
      var m = hd.map;
      if ((m.withdraw != null || m.deposit != null) && (m.merchant != null)) return 'bank';
      if (m.merchant != null && (m.amount != null || m.withdraw != null)) return 'card';
    }
    return 'card';
  }

  /* 표 앞부분(제목·조회기간 등)의 글자를 모아 은행명 힌트로 쓴다 */
  function headText(rows, upto) {
    var parts = [];
    for (var i = 0; i < Math.min(rows.length, upto || 12); i++) {
      if (rows[i]) parts.push(rows[i].join(' '));
    }
    return parts.join(' ');
  }

  /* ------------------------------------------------------------------ *
   * 우리카드 전용 파서 (국내 이용내역 / 해외 승인내용)
   * ------------------------------------------------------------------ */
  function numText(n) { try { return Number(n).toLocaleString('ko-KR'); } catch (e) { return String(n); } }

  /* 제목·조회기간 줄에서 "2026.11.01 ~ 2026.11.30" 을 찾아 연도를 보충한다 */
  function findPeriod(rows) {
    var re = /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*~\s*(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/;
    for (var i = 0; i < Math.min(rows.length, 8); i++) {
      var m = (rows[i] || []).join(' ').match(re);
      if (m) return { year: +m[1], month: +m[2], endYear: +m[4], endMonth: +m[5] };
    }
    return null;
  }

  /* '11.30' / '11.30 17:36:08' → '2026-11-30' (연도는 조회기간 기준) */
  function monthDayDate(s, period) {
    var m = String(s).match(/(\d{1,2})[.\-\/](\d{1,2})/);
    if (!m) return '';
    var mo = parseInt(m[1], 10), d = parseInt(m[2], 10);
    var year = period ? period.year : new Date().getFullYear();
    if (period && period.endYear) {
      if (mo < period.month - 6) year = period.endYear;          // 연말→연초 넘김
      else if (mo > period.endMonth + 6) year = period.year - 1;  // 연초→연말 역방향
    }
    return isoFromYmd(year, mo, d);
  }

  function findByHeader(h, needle) {
    var n = normHeader(needle);
    for (var j = 0; j < h.length; j++) {
      if (normHeader(h[j]).indexOf(n) >= 0) return j;
    }
    return -1;
  }

  /* 우리카드 국내: 이용일(MM.DD HH:MM:SS) / 취소금액 상계 */
  function parseWooriDomestic(rows) {
    var period = findPeriod(rows);
    var hdIdx = -1, h = null;
    for (var i = 0; i < Math.min(rows.length, 10); i++) {
      var r = rows[i] || [];
      for (var j = 0; j < r.length; j++) {
        if (normHeader(r[j]).indexOf('이용가맹점') >= 0) { hdIdx = i; h = r; break; }
      }
      if (hdIdx >= 0) break;
    }
    if (hdIdx < 0) return { rows: [], canceledCount: 0 };
    var iDate = findByHeader(h, '이용일'), iApr = findByHeader(h, '승인번호'),
      iCard = findByHeader(h, '이용카드'), iMer = findByHeader(h, '이용가맹점'),
      iInst = findByHeader(h, '이용구분'), iMon = findByHeader(h, '할부개월'),
      iAmt = findByHeader(h, '이용금액'), iCan = findByHeader(h, '취소금액');
    var out = [], canceled = 0;
    for (var k = hdIdx + 1; k < rows.length; k++) {
      var row = rows[k] || [];
      var raw = String(cell(row, iDate) || '').trim();
      if (!/^\d{1,2}[.\-\/]\d{1,2}/.test(raw)) continue; // 반복 헤더·빈행
      var date = monthDayDate(raw, period);
      if (!date) continue;
      var merchant = String(cell(row, iMer) || '').replace(/\s+/g, ' ').trim();
      if (!merchant) continue;
      var amt = parseAmount(cell(row, iAmt));
      var can = parseAmount(cell(row, iCan));
      if (!isFinite(amt)) continue;
      if (!isFinite(can)) can = 0;
      var net = amt - can;
      if (net <= 0) { canceled += 1; continue; }
      out.push({
        date: date,
        time: parseTime(raw.replace(/^\d{1,2}[.\-\/]\d{1,2}/, '')),
        merchant: merchant, industry: '', kind: '', flow: 'out',
        amount: net,
        inst: String(cell(row, iInst) || '').trim(),
        months: String(cell(row, iMon) || '').trim(),
        approvalNo: String(cell(row, iApr) || '').trim(),
        cardNo: String(cell(row, iCard) || '').trim(),
        owner: '',
        note: can > 0 ? ('일부 취소 −' + numText(can)) : ''
      });
    }
    return { rows: out, canceledCount: canceled };
  }

  /* 우리카드 해외: 한 거래가 2행(주행＋보조행)으로 내려온다 */
  function parseWooriOverseas(rows) {
    var period = findPeriod(rows);
    var hdIdx = -1, h = null;
    for (var i = 0; i < Math.min(rows.length, 12); i++) {
      var r = rows[i] || [];
      var joined = r.map(normHeader).join('|');
      if (joined.indexOf('이용가맹점') >= 0 && joined.indexOf('결제금액') >= 0) { hdIdx = i; h = r; break; }
    }
    if (hdIdx < 0) return { rows: [], canceledCount: 0 };
    var iDate = findByHeader(h, '이용일'), iCard = findByHeader(h, '이용카드'),
      iMer = findByHeader(h, '이용가맹점'), iInst = findByHeader(h, '이용구분'),
      iAmt = findByHeader(h, '이용금액'), iCur = findByHeader(h, '현지'),
      iPay = findByHeader(h, '결제금액'), iCan = findByHeader(h, '취소금액');
    var out = [], canceled = 0;
    for (var k = hdIdx + 1; k < rows.length; k++) {
      var row = rows[k] || [];
      var raw = String(cell(row, iDate) || '').trim();
      if (!/^\d{1,2}[.\-\/]\d{1,2}$/.test(raw)) continue; // 보조행·반복헤더
      var merchant = String(cell(row, iMer) || '').replace(/\s+/g, ' ').trim();
      if (!merchant) continue;
      var date = monthDayDate(raw, period);
      if (!date) continue;
      var pay = parseAmount(cell(row, iPay));
      var amt = parseAmount(cell(row, iAmt));
      var can = parseAmount(cell(row, iCan));
      if (!isFinite(can)) can = 0;
      var amount = (isFinite(pay) && pay > 0) ? pay : (isFinite(amt) ? amt : NaN);
      if (!isFinite(amount)) continue;
      var net = amount - can;
      if (net <= 0) { canceled += 1; continue; }
      // 바로 아래 보조행에서 승인번호·시각을 가져온다
      var approval = '', time = '';
      var sub = rows[k + 1] || [];
      var subDate = String(cell(sub, iDate) || '').trim();
      if (/^\d{1,2}:\d{2}/.test(subDate)) { time = parseTime(subDate); approval = String(cell(sub, iCard) || '').trim(); }
      var cur = String(cell(row, iCur) || '').trim();
      out.push({
        date: date, time: time,
        merchant: merchant, industry: '', kind: '', flow: 'out',
        amount: net,
        inst: String(cell(row, iInst) || '').trim(),
        months: '', approvalNo: approval,
        cardNo: String(cell(row, iCard) || '').trim(),
        owner: '',
        note: [cur, can > 0 ? ('일부 취소 −' + numText(can)) : ''].filter(Boolean).join(' · ')
      });
    }
    return { rows: out, canceledCount: canceled };
  }

  function detectFormat(rows) {
    var t = '';
    for (var i = 0; i < Math.min(rows.length, 6); i++) t += (rows[i] || []).join(' ');
    t = t.replace(/\s+/g, '');
    if (t.indexOf('이용가맹점(은행)명') >= 0 || t.indexOf('국내이용내역') >= 0) return 'woori-domestic';
    if (t.indexOf('해외승인내용') >= 0 || t.indexOf('해외승인') >= 0) return 'woori-overseas';
    if (t.indexOf('결제금액') >= 0 && t.indexOf('현지') >= 0 && t.indexOf('이용가맹점') >= 0) return 'woori-overseas';
    return 'generic';
  }

  /* ------------------------------------------------------------------ *
   * 파일 1개 파싱
   * ------------------------------------------------------------------ */
  function collectTables(buffer) {
    if (isZip(buffer) || isOle(buffer)) {
      if (typeof XLSX === 'undefined') throw new Error('xlsx 라이브러리를 불러오지 못했습니다. (오프라인: vendor/xlsx.full.min.js 확인)');
      var wb = XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: true });
      var tables = [];
      wb.SheetNames.forEach(function (name) {
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false });
        tables.push({ name: name, rows: aoa });
      });
      return { kind: 'sheet', tables: tables };
    }
    var text = decodeBytes(buffer);
    if (looksLikeHtml(text)) {
      var ts = htmlTables(text);
      return { kind: 'html', tables: ts.map(function (rows, idx) { return { name: 'table ' + (idx + 1), rows: rows }; }) };
    }
    return { kind: 'text', tables: [{ name: 'csv', rows: parseDelimited(text) }] };
  }

  function parseBuffer(buffer, fileName) {
    var collected = collectTables(buffer);
    var best = null;
    collected.tables.forEach(function (t) {
      var fmt = detectFormat(t.rows);
      var parsed, type;
      if (fmt === 'woori-domestic' || fmt === 'woori-overseas') {
        parsed = fmt === 'woori-domestic' ? parseWooriDomestic(t.rows) : parseWooriOverseas(t.rows);
        type = 'card';
      } else {
        type = guessType(t.rows);
        parsed = rowsFromTable(t.rows, { type: type });
      }
      var outCount = parsed.rows.filter(function (r) { return r.flow !== 'in'; }).length;
      if (!best || outCount > best.outCount) {
        best = {
          rows: parsed.rows, type: type, sheet: t.name, fmt: fmt,
          canceledCount: parsed.canceledCount || 0, outCount: outCount,
          hint: headText(t.rows)
        };
      }
    });
    if (!best) return { source: '알 수 없음', type: 'card', rows: [], canceledCount: 0, fileName: fileName, sheet: '' };
    var source = /^woori/.test(best.fmt) ? '우리카드' : detectSource(fileName, best.type, best.hint);
    var rows = best.rows.map(function (r) {
      return finalizeRow(r, { source: source, type: best.type, fileName: fileName, sheet: best.sheet });
    });
    return {
      source: source,
      type: best.type,
      sheet: best.sheet,
      fileName: fileName,
      canceledCount: best.canceledCount,
      rows: rows
    };
  }

  /* ------------------------------------------------------------------ *
   * 행 마무리 (id, 카테고리, 카드 라벨)
   * ------------------------------------------------------------------ */
  var seq = 0;
  function maskCard(cardNo) {
    var s = String(cardNo || '').trim();
    if (!s) return '';
    var digits = s.replace(/[^0-9]/g, '');
    if (digits.length >= 12) return s.replace(/\d(?=\d{4})/g, '*');
    return s;
  }

  function finalizeRow(r, meta) {
    seq += 1;
    var cardLabel = '';
    if (meta.type === 'card' && r.cardNo) {
      cardLabel = /^[0-9*\-]+$/.test(r.cardNo) ? maskCard(r.cardNo) : r.cardNo;
    }
    var key = [meta.source, r.flow || 'out', r.date, r.time, r.merchant, r.amount, r.approvalNo].join('|');
    return {
      id: 'r' + seq + '_' + Math.random().toString(36).slice(2, 8),
      key: key,
      source: meta.source,
      type: meta.type,
      flow: r.flow || 'out',
      fileName: meta.fileName || '',
      date: r.date,
      time: r.time || '',
      merchant: r.merchant,
      industry: r.industry || '',
      kind: r.kind || '',
      amount: r.amount,
      inst: r.inst || '',
      months: r.months || '',
      approvalNo: r.approvalNo || '',
      cardLabel: cardLabel,
      owner: r.owner || '',
      note: r.note || '',
      category: classify(r.merchant, r.industry, meta.categoryOverride),
      dupReason: '',
      userCategory: false
    };
  }

  /* ------------------------------------------------------------------ *
   * 중복/카드대금/본인 이체 감지
   * ------------------------------------------------------------------ */
  var CARD_PAY_RE = /(삼성|현대|롯데|우리|신한|국민|kb|하나|농협|nh|비씨|bc|씨티)\s*카드|카드대금|카드결제|카드청구|결제대금/;

  /**
   * @param rows 거래 행 배열
   * @param opts {myName: '본인 이름'} — 있으면 그 이름이 들어간 이체를 '본인 계좌이체'로 표시
   */
  function analyzeProgress(rows, opts) {
    opts = opts || {};
    var myName = (opts.myName || '').replace(/\s+/g, '');
    var cardTotals = {};
    rows.forEach(function (r) {
      if (r.type === 'card' && r.flow !== 'in') cardTotals[r.source] = (cardTotals[r.source] || 0) + r.amount;
    });
    var seen = {};
    rows.forEach(function (r) {
      r.dupReason = '';
      r.dupKind = '';
      if (!r.key) r.key = [r.source, r.flow || 'out', r.date, r.time, r.merchant, r.amount, r.approvalNo].join('|');
      if (r.type === 'bank' && r.flow !== 'in') {
        if (CARD_PAY_RE.test(r.merchant)) {
          r.dupKind = '카드대금';
          r.dupReason = '카드대금 출금(카드내역과 중복)';
          Object.keys(cardTotals).forEach(function (k) {
            var short = k.replace(/카드$/, '');
            if (r.merchant.indexOf(short) >= 0 && Math.abs(cardTotals[k] - r.amount) <= 1) {
              r.dupReason = '카드대금 출금(합계 일치)';
            }
          });
        } else if (myName && r.merchant.replace(/\s+/g, '').indexOf(myName) >= 0) {
          r.dupKind = '본인이체';
          r.dupReason = '본인 계좌이체(' + myName + ')';
        } else if (r.merchant.indexOf('본인') >= 0 && /이체|출금/.test(r.merchant + r.kind)) {
          r.dupKind = '본인이체';
          r.dupReason = '본인 계좌이체';
        }
      }
      if (seen[r.key]) {
        // 은행 내역처럼 승인번호·시각이 없는 행은 같은 금액이 반복될 수 있으므로 중복으로 단정하지 않는다
        if (r.approvalNo || r.time || r.type === 'card') {
          r.dupReason = r.dupReason || '동일 거래 중복';
          r.dupKind = r.dupKind || '중복';
          r.isDuplicate = true;
        } else {
          r.isDuplicate = false;
        }
      } else {
        seen[r.key] = true;
        r.isDuplicate = false;
      }    });
    return rows;
  }

  function totals(rows) {
    var bySource = {}, byCategory = {}, byMonth = {}, total = 0, count = 0, income = 0;
    rows.forEach(function (r) {
      if (r.flow === 'in') { income += r.amount; return; }
      total += r.amount; count += 1;
      bySource[r.source] = (bySource[r.source] || 0) + r.amount;
      byCategory[r.category] = (byCategory[r.category] || 0) + r.amount;
      var m = r.date.slice(0, 7);
      byMonth[m] = (byMonth[m] || 0) + r.amount;
    });
    return { total: total, count: count, income: income, bySource: bySource, byCategory: byCategory, byMonth: byMonth };
  }

  return {
    CATEGORIES: CATEGORIES,
    CATEGORY_KEYS: CATEGORY_KEYS,
    classify: classify,
    parseAmount: parseAmount,
    parseDate: parseDate,
    parseTime: parseTime,
    decodeBytes: decodeBytes,
    isZip: isZip,
    isOle: isOle,
    looksLikeHtml: looksLikeHtml,
    htmlTables: htmlTables,
    parseDelimited: parseDelimited,
    buildHeaderMap: buildHeaderMap,
    findHeader: findHeader,
    rowsFromTable: rowsFromTable,
    parseBuffer: parseBuffer,
    analyzeProgress: analyzeProgress,
    totals: totals,
    detectSource: detectSource,
    guessType: guessType,
    detectFormat: detectFormat,
    parseWooriDomestic: parseWooriDomestic,
    parseWooriOverseas: parseWooriOverseas,
    findPeriod: findPeriod
  };
});
