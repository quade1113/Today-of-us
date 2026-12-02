/*!
 * Today of Us · 今天的我们  v1.1.0
 * A little page a day: gather what happened on a date from your own app's data,
 * and let an AI companion write a short note about it.
 * MIT License
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TodayOfUs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- i18n
  var STRINGS = {
    zh: {
      title: 'Today of Us', subtitle: '今天的我们', today: '今天',
      weekdays: '日一二三四五六', weekPrefix: '星期',
      empty: '这一天还空空的。<br>去写点什么，或者聊聊天吧。',
      write: '让 {companion} 写小结', rewrite: '让 {companion} 重新写', writing: '{companion} 正在写…',
      save: '存成图片', noFacts: '这一天还没有记录，先写点什么吧～', offline: '{companion} 暂时连不上，稍后再试试吧。',
      dateFmt: function (d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; },
      longFmt: function (d, wk) { return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' + wk; },
      system: '你们有一本共同的日记本。每天结束时，你会为这一天写一小段话，放在「今天的我们」这一页的最后。',
      prompt: function (o) {
        return '这是' + o.dateText + (o.isToday ? '（今天）' : '') + '记录下来的事：\n- ' + o.facts.join('\n- ') +
          '\n\n请以你自己的口吻，写给' + o.me + '的这一天的小结。\n要求：中文，2～3 句，50～110 个字；具体地提到其中一两件事，温柔、自然、像在睡前跟对方说话；如果对方身体不舒服就轻轻关心一下；不要列清单，不要加标题、引号、署名或表情标记。';
      },
      footer: 'Today of Us · a little page a day'
    },
    en: {
      title: 'Today of Us', subtitle: 'a little page a day', today: 'Today',
      weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], weekPrefix: '',
      empty: 'Nothing here yet.<br>Write something, or say hello.',
      write: 'Ask {companion} for a note', rewrite: 'Ask {companion} again', writing: '{companion} is writing…',
      save: 'Save as image', noFacts: 'Nothing recorded for this day yet.', offline: "Couldn't reach {companion}. Try again later.",
      dateFmt: function (d) { return d.toLocaleDateString('en', { month: 'short', day: 'numeric' }); },
      longFmt: function (d, wk) { return d.toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' }) + ' · ' + wk; },
      system: 'You share a diary together. At the end of each day you write a few lines for that day, on the "Today of Us" page.',
      prompt: function (o) {
        return 'Here is what was recorded on ' + o.dateText + (o.isToday ? ' (today)' : '') + ':\n- ' + o.facts.join('\n- ') +
          '\n\nIn your own voice, write ' + o.me + ' a short note about this day.\nRules: 2–3 sentences, under 70 words; mention one or two specific things; warm and natural, like talking before bed; if they felt unwell, gently care for them; no lists, titles, quotes, signatures or emoji tags.';
      },
      footer: 'Today of Us · a little page a day'
    }
  };

  // ---------------------------------------------------------------- state
  var sources = [];
  var opts = {
    lang: 'zh',
    theme: 'default',            // 'default' | 'auto' (blend into the host page)
    names: { me: 'You', companion: 'Companion' },
    persona: '',                 // extra system prompt describing the companion
    storagePrefix: 'todayOfUs',  // localStorage key prefix for saved notes
    autoWriteAfterHour: 20,      // auto-write today's note after this hour (past days: always)
    ai: {
      endpoint: '/api/chat/completions', // OpenAI-compatible chat completions URL (use your own backend proxy)
      model: undefined,
      temperature: 0.85,
      headers: {},               // never put secret API keys here in a public web page
      request: null              // optional: async (messages) => string, for any other API
    },
    onChange: null
  };
  var failed = {};

  function t(key) { return STRINGS[opts.lang] ? STRINGS[opts.lang][key] : STRINGS.zh[key]; }
  function fill(s) { return String(s).replace(/\{companion\}/g, opts.names.companion).replace(/\{me\}/g, opts.names.me); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------------------------------------------------------- dates
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseKey(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return dayKey(d); }
  function dayOf(ts) { return ts ? dayKey(new Date(ts)) : ''; }
  function weekday(d) { var w = t('weekdays'); return (t('weekPrefix') || '') + (Array.isArray(w) ? w[d.getDay()] : w.charAt(d.getDay())); }

  // ---------------------------------------------------------------- storage
  function load(name, fallback) { try { var v = localStorage.getItem(opts.storagePrefix + ':' + name); return v == null ? fallback : JSON.parse(v); } catch (_) { return fallback; } }
  function save(name, v) { try { localStorage.setItem(opts.storagePrefix + ':' + name, JSON.stringify(v)); } catch (_) {} }

  // ---------------------------------------------------------------- sources
  /**
   * Register a data source.
   * collect(dateKey, helpers) returns null (nothing that day) or
   *   { text: 'shown on the card (plain text)', html?: 'or trusted HTML', fact?: 'what the AI is told (plain text)' }
   * or an array of those.
   */
  function addSource(src) {
    if (!src || typeof src.collect !== 'function') throw new Error('TodayOfUs.addSource: collect(dateKey) is required');
    sources.push({ id: src.id || ('source' + sources.length), icon: src.icon || '•', label: src.label || '', collect: src.collect, order: src.order == null ? sources.length : src.order });
    sources.sort(function (a, b) { return a.order - b.order; });
    return api;
  }
  function removeSource(id) { sources = sources.filter(function (s) { return s.id !== id; }); return api; }

  var helpers = { dayKey: dayKey, dayOf: dayOf, addDays: addDays, parseKey: parseKey, escape: esc };

  function gather(k) {
    k = k || dayKey();
    var rows = [], facts = [];
    sources.forEach(function (s) {
      var out;
      try { out = s.collect(k, helpers); } catch (e) { console.warn('[TodayOfUs] source "' + s.id + '" failed:', e); return; }
      (Array.isArray(out) ? out : [out]).forEach(function (r) {
        if (!r || (!r.text && !r.html)) return;
        rows.push({ id: s.id, icon: r.icon || s.icon, label: r.label || s.label, html: r.html != null ? String(r.html) : esc(r.text) });
        if (r.fact !== null && (r.fact || r.text)) facts.push(String(r.fact || r.text));
      });
    });
    return { date: k, rows: rows, facts: facts, summary: (load('summaries', {}) || {})[k] || '' };
  }

  // ---------------------------------------------------------------- AI
  async function callAI(messages) {
    if (typeof opts.ai.request === 'function') return String(await opts.ai.request(messages) || '');
    var body = { messages: messages, temperature: opts.ai.temperature };
    if (opts.ai.model) body.model = opts.ai.model;
    var res = await fetch(opts.ai.endpoint, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, opts.ai.headers || {}), body: JSON.stringify(body) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var data = await res.json();
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof text !== 'string') text = data && data.content && data.content[0] && data.content[0].text; // Anthropic Messages shape
    if (typeof text !== 'string' || !text.trim()) throw new Error('empty reply');
    return text;
  }

  async function writeSummary(k, o) {
    k = k || dayKey(); o = o || {};
    var g = gather(k);
    if (!g.facts.length) throw new Error('no-facts');
    var d = parseKey(k);
    var system = [opts.persona, t('system')].filter(Boolean).join('\n\n');
    var user = t('prompt')({ dateText: t('dateFmt')(d), isToday: k === dayKey(), facts: g.facts, me: opts.names.me, companion: opts.names.companion });
    var text = (await callAI([{ role: 'system', content: system }, { role: 'user', content: user }]))
      .replace(/\[MOOD:[^\]]*\]/g, '').trim().replace(/^["“”'「『]+|["“”'」』]+$/g, '').slice(0, 400);
    var all = load('summaries', {}) || {}; all[k] = text; save('summaries', all);
    if (typeof opts.onChange === 'function') opts.onChange(k, text);
    return text;
  }

  // ---------------------------------------------------------------- image
  function wrapText(ctx, text, max) { var out = [], line = ''; Array.from(text).forEach(function (ch) { if (ctx.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; }); if (line) out.push(line); return out; }
  async function renderImage(k) {
    k = k || dayKey();
    var g = gather(k), d = parseKey(k), W = 1080;
    var style = getComputedStyle(document.querySelector('.tou') || document.documentElement);
    var ink = (style.getPropertyValue('--tou-ink') || '').trim() || '#2c4166', soft = (style.getPropertyValue('--tou-muted') || '').trim() || '#7186a5';
    try { await document.fonts.ready; } catch (_) {}
    var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = 10;
    var body = '38px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
    x.font = body;
    var lines = g.rows.map(function (r) { var tmp = document.createElement('div'); tmp.innerHTML = r.html; return { label: r.icon + '  ' + r.label, text: wrapText(x, tmp.textContent || '', W - 250) }; });
    x.font = '42px Georgia, "PingFang SC", serif';
    var sum = g.summary ? wrapText(x, g.summary, W - 200) : [];
    var H = 420 + lines.reduce(function (h, l) { return h + 70 + l.text.length * 56; }, 0) + (sum.length ? 120 + sum.length * 66 : 0) + 160;
    c.height = H;
    var bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fdfbff'); bg.addColorStop(0.5, '#eef3fd'); bg.addColorStop(1, '#f6eef6');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.fillStyle = ink; x.font = 'italic 96px Georgia, serif'; x.fillText(t('title'), W / 2, 210);
    x.font = body; x.fillStyle = soft; x.fillText(t('longFmt')(d, weekday(d)), W / 2, 295);
    var y = 400; x.textAlign = 'left';
    lines.forEach(function (l) { x.fillStyle = soft; x.font = '600 30px -apple-system, "PingFang SC", sans-serif'; x.fillText(l.label, 100, y); y += 56; x.fillStyle = ink; x.font = body; l.text.forEach(function (s) { x.fillText(s, 150, y); y += 56; }); y += 14; });
    if (sum.length) { y += 30; x.fillStyle = ink; x.font = '42px Georgia, "PingFang SC", serif'; sum.forEach(function (s) { x.fillText(s, 100, y); y += 66; }); x.textAlign = 'right'; x.fillStyle = soft; x.font = '30px -apple-system, sans-serif'; x.fillText('— ' + opts.names.companion, W - 100, y + 10); }
    x.textAlign = 'center'; x.fillStyle = soft; x.font = 'italic 30px Georgia, serif'; x.fillText(t('footer'), W / 2, H - 60);
    return new Promise(function (resolve) { c.toBlob(resolve, 'image/png'); });
  }
  async function saveImage(k) {
    k = k || dayKey();
    var blob = await renderImage(k), name = 'Today-of-Us-' + k + '.png';
    try { var file = new File([blob], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: t('title') }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  // ---------------------------------------------------------------- auto theme
  // Reads the host page around the mount point (text colour, fonts, background
  // brightness, button colour) and derives the --tou-* variables from it.
  function parseColor(str) {
    var m = String(str || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/);
    if (!m) return null;
    var a = m[4] == null ? 1 : (String(m[4]).slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    return [+m[1], +m[2], +m[3], a];
  }
  function rgba(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')'; }
  function luminance(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function backgroundBehind(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var cs = getComputedStyle(n), c = parseColor(cs.backgroundColor);
      if (c && c[3] > 0.5) return c;
      var g = (cs.backgroundImage || '').match(/rgba?\([^)]+\)/g);           // first colour of a gradient
      if (g && g.length) { var gc = parseColor(g[Math.floor(g.length / 2)]); if (gc && gc[3] > 0.3) return gc; }
      if (cs.backgroundImage && cs.backgroundImage.indexOf('url(') >= 0) return null; // photo: decide from text colour
    }
    return parseColor(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
  }
  function applyAutoTheme(host) {
    // read the page *around* the widget (the widget itself sets its own colours and fonts)
    var ctx = host.parentElement || document.body, cs = getComputedStyle(ctx), ink = parseColor(cs.color) || [44, 65, 102, 1];
    var bg = backgroundBehind(ctx), dark = bg ? luminance(bg) < 0.35 : luminance(ink) > 0.5;
    var heading = document.querySelector('h1, h2, h3'), headFont = heading ? getComputedStyle(heading).fontFamily : cs.fontFamily;
    var accent = null;
    Array.prototype.some.call(document.querySelectorAll('button, .btn, [role=button], a'), function (b) {
      if (host.contains(b)) return false;
      var bcs = getComputedStyle(b), c = parseColor(bcs.backgroundColor);
      if (c && c[3] > 0.6 && Math.abs(luminance(c) - (bg ? luminance(bg) : 0.5)) > 0.15) { accent = c; return true; }
      return false;
    });
    if (!accent) accent = ink;
    var v = {
      '--tou-ink': rgba(ink, 1), '--tou-soft': rgba(ink, 0.82), '--tou-muted': rgba(ink, 0.6), '--tou-line': rgba(ink, 0.14),
      '--tou-body': cs.fontFamily, '--tou-serif': headFont, '--tou-title-font': headFont,
      '--tou-accent': rgba(accent, 1), '--tou-accent-ink': luminance(accent) > 0.45 ? '#1d2433' : '#ffffff',
      '--tou-card': dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.42)',
      '--tou-edge': dark ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.7)',
      '--tou-sheen': dark ? 'linear-gradient(165deg,rgba(255,255,255,.10),rgba(255,255,255,0) 45%)' : 'linear-gradient(165deg,rgba(255,255,255,.5),rgba(255,255,255,.1) 40%,rgba(255,255,255,.18))',
      '--tou-shadow': dark ? '0 14px 34px -18px rgba(0,0,0,.7)' : '0 14px 34px -18px ' + rgba(ink, 0.35)
    };
    Object.keys(v).forEach(function (k) { host.style.setProperty(k, v[k]); });
    host.classList.add('tou-auto'); host.classList.toggle('tou-dark', dark);
    return { dark: dark, ink: v['--tou-ink'], accent: v['--tou-accent'], font: cs.fontFamily };
  }
  function clearAutoTheme(host) {
    ['--tou-ink', '--tou-soft', '--tou-muted', '--tou-line', '--tou-body', '--tou-serif', '--tou-title-font', '--tou-accent', '--tou-accent-ink', '--tou-card', '--tou-edge', '--tou-sheen', '--tou-shadow'].forEach(function (k) { host.style.removeProperty(k); });
    host.classList.remove('tou-auto', 'tou-dark');
  }

  // ---------------------------------------------------------------- UI
  function mount(target, mountOpts) {
    var host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) throw new Error('TodayOfUs.mount: element not found');
    mountOpts = mountOpts || {};
    var current = mountOpts.date || dayKey(), busy = false;
    host.classList.add('tou');
    var theme = mountOpts.theme || opts.theme;
    function applyTheme() { if (theme === 'auto') return applyAutoTheme(host); clearAutoTheme(host); return null; }
    host.innerHTML =
      '<div class="tou-nav"><button type="button" class="tou-prev" aria-label="previous day">‹</button><div class="tou-when"><strong></strong><small></small></div><button type="button" class="tou-next" aria-label="next day">›</button></div>' +
      '<section class="tou-card"><div class="tou-title"></div><div class="tou-rows"></div><div class="tou-summary"></div></section>' +
      '<div class="tou-actions"><button type="button" class="tou-write"></button><button type="button" class="tou-save"></button></div>';
    var $ = function (s) { return host.querySelector(s); };
    function render() {
      var d = parseKey(current), g = gather(current), isToday = current === dayKey();
      $('.tou-when strong').textContent = t('dateFmt')(d);
      $('.tou-when small').textContent = d.getFullYear() + ' · ' + weekday(d) + (isToday ? ' · ' + t('today') : '');
      $('.tou-next').disabled = current >= dayKey();
      $('.tou-title').textContent = t('title');
      $('.tou-rows').innerHTML = g.rows.length
        ? g.rows.map(function (r) { return '<div class="tou-row"><i>' + esc(r.icon) + '</i><div><b>' + esc(r.label) + '</b><p>' + r.html + '</p></div></div>'; }).join('')
        : '<div class="tou-empty">' + t('empty') + '</div>';
      var box = $('.tou-summary'); box.classList.remove('tou-loading');
      box.innerHTML = g.summary ? '<p>' + esc(g.summary) + '</p><small>— ' + esc(opts.names.companion) + '</small>' : '';
      $('.tou-write').textContent = fill(g.summary ? t('rewrite') : t('write'));
      $('.tou-save').textContent = t('save');
      var late = current < dayKey() || new Date().getHours() >= opts.autoWriteAfterHour;
      if (!g.summary && late && g.facts.length && !failed[current] && mountOpts.autoWrite !== false) write(false);
    }
    async function write(force) {
      if (busy) return; var k = current, g = gather(k);
      if (!g.facts.length) { if (force) alert(t('noFacts')); return; }
      busy = true; var box = $('.tou-summary'); box.classList.add('tou-loading'); if (!box.innerHTML) box.innerHTML = '<p>' + esc(fill(t('writing'))) + '</p>';
      try { await writeSummary(k); delete failed[k]; }
      catch (e) { failed[k] = true; if (force) alert(fill(t('offline'))); }
      finally { busy = false; if (current === k) render(); }
    }
    $('.tou-prev').onclick = function () { current = addDays(current, -1); render(); };
    $('.tou-next').onclick = function () { var n = addDays(current, 1); if (n <= dayKey()) { current = n; render(); } };
    $('.tou-write').onclick = function () { write(true); };
    $('.tou-save').onclick = function () { saveImage(current); };
    applyTheme();
    render();
    return {
      render: render,
      setDate: function (k) { current = k; render(); },
      setTheme: function (name) { theme = name; return applyTheme(); },   // 'default' | 'auto'; call again after the host page changes its look
      get date() { return current; }
    };
  }

  function configure(o) {
    o = o || {};
    if (o.ai) { opts.ai = Object.assign({}, opts.ai, o.ai); }
    if (o.names) { opts.names = Object.assign({}, opts.names, o.names); }
    ['lang', 'theme', 'persona', 'storagePrefix', 'autoWriteAfterHour', 'onChange'].forEach(function (k) { if (o[k] !== undefined) opts[k] = o[k]; });
    return api;
  }

  var api = {
    version: '1.1.0',
    configure: configure,
    addSource: addSource,
    removeSource: removeSource,
    gather: gather,
    writeSummary: writeSummary,
    getSummary: function (k) { return (load('summaries', {}) || {})[k || dayKey()] || ''; },
    renderImage: renderImage,
    saveImage: saveImage,
    mount: mount,
    applyAutoTheme: applyAutoTheme,
    helpers: helpers,
    dayKey: dayKey,
    addDays: addDays
  };
  return api;
});
