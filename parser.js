// 안드로이드 WifiTextParser.java와 같은 규칙. 공통 테스트: android/app/src/test/resources/cases.json
(function (root) {
  const PW = 'pass\\s?word|pass\\s?code|passwd|pass|p\\s?[/.]\\s?w|pwd|pw', PW_KO = '비밀\\s*번호|비\\s?번|패스\\s*워드|암호';
  const ID = 'ssid|id|network(?:\\s*name)?|name', ID_KO = '아이디|네트워크(?:\\s*(?:이름|명))?|와이파이\\s*(?:이름|명)|이름';
  const WF = 'wi\\s?-?\\s?fi', WF_KO = '와이파이|무선\\s*인터넷', END = '(?![A-Za-z0-9_])';
  const LABEL = `((?:${PW})${END}|${PW_KO})|((?:${ID})${END}|${ID_KO})|((?:${WF})${END}|${WF_KO})`;
  const LEAD = /^\s*(?:(?:는|은|이|가)(?=[\s:：A-Za-z0-9])|is\s)?\s*[:：;=\-–—>→|.,)\]/]*\s*/i;
  const NOTE = /\s*[(（][^)）]*[가-힣][^)）]*[)）]?\s*$/;
  const ENDING = /\s*(?:입니다|입니당|이에요|이예요|예요|에요)[\s.!~^]*$/;
  const NO_PW = /없음|없어요|없습니다|^none$|^open$|^no$/i;
  const NOISE = /^(?:free|zone|존|무료|안내|available|here|사용|이용|비치|info|이용\s*안내|무료\s*제공|가능)[\s!.~]*$/i;
  const PHONE = /^(?:0\d{1,2}[-.)]?\d{3,4}[-.]?\d{4}|1[568]\d\d-?\d{4})$/;
  const HINT = /iptime|olleh|^kt[_-]|^sk[_-]|u\+|giga|wi-?fi|guest|[_-]?(?:5g|2\.?4g|2g)(?:hz)?$/i;

  function toRows(input) {
    const lines = [...input].sort((a, b) => a.top + a.bottom - b.top - b.bottom), rows = [];
    for (const l of lines) {
      const last = rows[rows.length - 1], ref = last && last[0];
      if (ref && 2 * (Math.min(ref.bottom, l.bottom) - Math.max(ref.top, l.top)) > Math.max(1, Math.min(ref.bottom - ref.top, l.bottom - l.top))) last.push(l);
      else rows.push([l]);
    }
    return rows.map(r => r.sort((a, b) => a.left - b.left).map(l => l.text.trim()).join(' '));
  }

  function split(rows) {
    const out = [];
    const push = (kind, raw) => {
      let v = (kind ? raw.replace(LEAD, '') : raw).trim().replace(NOTE, '').replace(ENDING, '').trim();
      if (NOISE.test(v) || !/[\p{L}\p{N}]/u.test(v)) v = '';
      if (kind || v) out.push({ kind, value: v });
    };
    for (const row of rows) {
      const re = new RegExp(LABEL, 'gi');
      let m, kind = 0, from = 0;
      while ((m = re.exec(row))) {
        // 구형 iOS는 정규식 lookbehind를 지원하지 않아 앞 글자를 직접 확인한다
        if (/^[A-Za-z]/.test(m[0]) && m.index && /[A-Za-z0-9_-]/.test(row[m.index - 1])) { re.lastIndex = m.index + 1; continue; }
        push(kind, row.slice(from, m.index));
        kind = m[1] !== undefined ? 1 : m[2] !== undefined ? 2 : 3;
        from = re.lastIndex;
      }
      push(kind, row.slice(from));
    }
    return out;
  }

  function parse(rows) {
    const segs = split(rows), used = new Set(), r = { ssid: '', password: '', open: false, ssids: [] };
    const addSsid = v => v.split(/\s+\/\s+|\s*,\s*/).map(s => s.trim()).forEach(p => { if (p && !r.ssids.includes(p)) r.ssids.push(p); });
    const setPw = v => {
      if (r.password) return;
      if (NO_PW.test(v.trim())) { r.open = true; return; }
      const p = v.replace(/[가-힣].*$/, '').replace(/\s+/g, '');
      if (p) { r.password = p; r.open = false; }
    };
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], next = segs[i + 1];
      if (s.kind === 2 && !s.value && next && next.kind === 1) {
        const m = next.value.match(/^(\S.*?)\s*\/\s*(\S+)$/);
        if (m) { addSsid(m[1]); setPw(m[2]); i++; continue; }
        const a = segs[i + 2], b = segs[i + 3];
        if (!next.value && a && b && !a.kind && !b.kind) {
          addSsid(a.value); setPw(b.value); used.add(i + 2).add(i + 3); i += 3; continue;
        }
      }
      if (!s.kind) continue;
      let v = s.value;
      if (!v && next && !next.kind && !used.has(i + 1) && (s.kind !== 3 || /^[\x20-\x7e]+$/.test(next.value))) { v = next.value; used.add(i + 1); }
      if (!v) continue;
      if (s.kind === 1) setPw(v);
      else if (s.kind === 2) addSsid(v);
      else if (!r.ssids.length && /[A-Za-z0-9]/.test(v)) addSsid(v);
    }
    const rest = segs.filter((s, i) => !s.kind && !used.has(i)).map(s => s.value);
    if (!r.ssids.length) {
      const hit = rest.flatMap(v => v.split(/\s+/)).find(t => t.length >= 4 && HINT.test(t));
      if (hit) r.ssids.push(hit);
    }
    if (!r.password && !r.open) {
      const tokens = rest.flatMap(v => { const j = v.replace(/\s+/g, ''); return /^\d+$/.test(j) ? [j] : v.split(/\s+/); });
      r.password = tokens.find(t => /^[\x21-\x7e]{8,63}$/.test(t) && /\d/.test(t) && !/^\d+[-:.~/,][\d:.~/,-]*$/.test(t)
        && !PHONE.test(t) && !/https?:|www\.|\.com|\.kr|^@/i.test(t) && !r.ssids.includes(t)) || '';
    }
    r.ssid = r.ssids[0] || '';
    return r;
  }

  function parseQr(raw) {
    if (!/^WIFI:/i.test(raw || '')) return null;
    const fields = {};
    let cur = '';
    const flush = () => { if (cur[1] === ':') fields[cur[0].toUpperCase()] = cur.slice(2); cur = ''; };
    for (let i = 5; i < raw.length; i++) {
      if (raw[i] === '\\' && i + 1 < raw.length) cur += raw[++i];
      else if (raw[i] === ';') flush();
      else cur += raw[i];
    }
    flush();
    if (!fields.S) return null;
    return { ssid: fields.S, password: fields.P || '', open: !fields.P || /^nopass$/i.test(fields.T || ''), ssids: [fields.S], fromQr: true, raw };
  }

  function toQr(ssid, password) {
    const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
    return password ? `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;` : `WIFI:T:nopass;S:${esc(ssid)};;`;
  }

  const api = { toRows, parse, parseQr, toQr, hasConfusing: p => /[0Oo1lI|]/.test(p) };
  if (typeof module !== 'undefined') module.exports = api; else root.WifiParser = api;
})(this);
