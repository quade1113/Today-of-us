# Today of Us · 今天的我们

> A little page a day — gather what happened on a date from **your own app's data**, and let an AI companion write a few warm lines about it.
>
> 每天一页：从**你自己网页里已有的数据**汇总这一天发生了什么，再由 AI 伴侣写一段温柔的小结。

<p align="center"><img src="docs/preview.jpg" width="300" alt="Today of Us preview"> &nbsp; <img src="docs/card.jpg" width="270" alt="Saved image"></p>

[English](#english) · [中文](#中文)

---

## English

### Why

Everyone's companion app is different — some have a diary, some track moods, music, sleep, workouts… **Today of Us** doesn't assume any of them. You plug in the things *your* app has as small **sources**, and it takes care of the rest:

- 📅 one page per day, flip back through earlier days
- ✍️ a short note from your AI companion, based on that day's records
- 🖼️ save / share the page as an image (iPhone opens the share sheet)
- 🪶 one JS file + one CSS file, no build step, no dependencies

### Quick start

```html
<link rel="stylesheet" href="today-of-us.css">
<div id="today"></div>
<script src="today-of-us.js"></script>
<script>
  TodayOfUs.configure({
    lang: 'en',                                   // 'en' or 'zh'
    names: { me: 'Mia', companion: 'Sol' },
    persona: 'You are Sol, Mia\'s gentle AI companion.',
    ai: { endpoint: '/api/chat/completions', model: 'your-model' }
  });

  TodayOfUs.addSource({
    id: 'diary', icon: '📖', label: 'Diary',
    collect(date) {                               // date = 'YYYY-MM-DD'
      const entry = myDiary.find(e => e.date === date);
      if (!entry) return null;                    // nothing that day → row hidden
      return {
        text: entry.title,                        // shown on the card
        fact: 'Wrote a diary entry: ' + entry.content   // what the AI is told
      };
    }
  });

  TodayOfUs.mount('#today');
</script>
```

Open [`examples/demo.html`](examples/demo.html) to see a full example that works offline (the AI reply is faked).

### Sources

```js
TodayOfUs.addSource({
  id: 'music',            // unique id
  icon: '🎧',             // shown on the card
  label: 'Listened to',   // shown on the card
  order: 3,               // optional sort order
  collect(date, helpers) {
    // return null, one row, or an array of rows:
    // { text: 'plain text', html?: 'trusted HTML instead of text', fact?: 'what the AI sees' }
    // fact: null → shown on the card but NOT sent to the AI
  }
});
```

`helpers` has `dayKey(date)`, `dayOf(timestamp)`, `addDays(key, n)`, `parseKey(key)`, `escape(text)`.

Ideas for sources: mood, diary, chat count, songs, sleep / wake time, steps, photos, weather, period day, todo list…

### The AI

`ai.endpoint` should be an **OpenAI-compatible** `chat/completions` URL. Anthropic Messages-style replies are understood too. For any other API, pass your own function:

```js
TodayOfUs.configure({ ai: { request: async (messages) => { /* call anything */ return 'the note'; } } });
```

- Past days get a note automatically when opened; today gets one after `autoWriteAfterHour` (default 20:00). The button can (re)write any time.
- Notes are cached per day in `localStorage` (`todayOfUs:summaries`).

> ⚠️ **Never put an API key in a public web page.** Call the AI through your own backend proxy that adds the key on the server.

### Privacy

Everything stays in the browser. Only the `fact` strings of the day you ask about are sent to the AI endpoint you configure. Use `fact: null` for anything you don't want the AI to see.

### API

| Method | What it does |
|---|---|
| `configure(options)` | `lang`, `theme` (`'default'` / `'auto'`), `names`, `persona`, `ai`, `autoWriteAfterHour`, `storagePrefix`, `onChange(date, note)` |
| `addSource(source)` / `removeSource(id)` | plug data in / out |
| `gather(date?)` | `{ date, rows, facts, summary }` — build your own UI with this |
| `writeSummary(date?)` | ask the AI for the day's note, returns the text |
| `getSummary(date?)` | cached note or `''` |
| `mount(el, { date?, autoWrite?, theme? })` | render the page; returns `{ render(), setDate(key), setTheme(name) }` |
| `renderImage(date?)` / `saveImage(date?)` | PNG blob / share or download it |

### Theming

Four ways, from zero effort to full control:

1. **Default** — the frosted-blue card you see above.
2. **Auto** — `TodayOfUs.mount('#today', { theme: 'auto' })` reads the page around it (text colour, fonts, light or dark background, button colour) and blends in. Call `view.setTheme('auto')` again if your page changes its look (e.g. dark mode).
3. **CSS variables** — override on `.tou`: `--tou-ink`, `--tou-soft`, `--tou-muted`, `--tou-card`, `--tou-edge`, `--tou-accent`, `--tou-accent-ink`, `--tou-title-font`, `--tou-serif`, `--tou-body`, `--tou-sheen`, `--tou-shadow`.
4. **Your own UI** — skip `mount()` and draw `TodayOfUs.gather(date)` yourself.

<p align="center"><img src="docs/auto-theme.jpg" width="640" alt="default vs auto theme on a dark site and a paper-style site"></p>

---

## 中文

### 为什么做这个

每个人的 AI 伴侣网页都不一样：有人有日记，有人记心情、听歌、作息、运动……**Today of Us** 不假设你有哪些功能。你只要把**自己网页里有的东西**，接成一个个小小的「数据来源」，剩下的交给它：

- 📅 每天一页，可以往前翻看过去每一天
- ✍️ AI 伴侣根据当天的记录，写一段两三句的小结
- 🖼️ 存成图片 / 分享（iPhone 上会弹出分享面板）
- 🪶 一个 JS 文件 + 一个 CSS 文件，不需要打包，没有依赖

### 快速开始

```html
<link rel="stylesheet" href="today-of-us.css">
<div id="today"></div>
<script src="today-of-us.js"></script>
<script>
  TodayOfUs.configure({
    lang: 'zh',
    names: { me: 'Mia', companion: 'Sol' },
    persona: '你是 Sol，Mia 的 AI 伴侣，说话温柔。',
    ai: { endpoint: '/api/chat/completions', model: '你的模型' }
  });

  TodayOfUs.addSource({
    id: 'diary', icon: '📖', label: '日记',
    collect(date) {                               // date 是 'YYYY-MM-DD'
      const entry = myDiary.find(e => e.date === date);
      if (!entry) return null;                    // 这天没有 → 这一行不显示
      return {
        text: '《' + entry.title + '》',            // 卡片上显示的
        fact: '写了日记：' + entry.content          // 告诉 AI 的
      };
    }
  });

  TodayOfUs.mount('#today');
</script>
```

打开 [`examples/demo.html`](examples/demo.html) 可以看到完整示例，不联网也能用（AI 回复是模拟的）。

### 数据来源

```js
TodayOfUs.addSource({
  id: 'music', icon: '🎧', label: '一起听', order: 3,
  collect(date, helpers) {
    // 返回 null、一行，或者多行组成的数组：
    // { text: '纯文本', html?: '可信的 HTML（代替 text）', fact?: '告诉 AI 的内容' }
    // fact: null → 只显示在卡片上，不发给 AI
  }
});
```

`helpers` 里有 `dayKey(date)`、`dayOf(时间戳)`、`addDays(日期, n)`、`parseKey(日期)`、`escape(文本)`。

可以接的来源举例：心情、日记、聊天条数、听过的歌、起床 / 睡觉时间、步数、照片、天气、生理期、待办……

### AI 设置

`ai.endpoint` 填一个**兼容 OpenAI 格式**的 `chat/completions` 地址；Anthropic Messages 格式的回复也能识别。其他接口可以自己写调用函数：

```js
TodayOfUs.configure({ ai: { request: async (messages) => { /* 调用任何接口 */ return '小结'; } } });
```

- 打开过去的日子会自动写小结；今天会在 `autoWriteAfterHour`（默认晚上 8 点）之后自动写；按钮随时可以写或重写。
- 小结按天保存在 `localStorage`（`todayOfUs:summaries`）。

> ⚠️ **千万不要把 API Key 写在公开的网页里。** 请通过你自己的后端代理调用 AI，由服务器加上 Key。

### 隐私

所有数据都留在浏览器里。只有你查看的那一天的 `fact` 文字，会发给你自己设置的 AI 接口。不想让 AI 看到的内容，用 `fact: null`。

### 接口一览

| 方法 | 作用 |
|---|---|
| `configure(options)` | `lang`、`theme`（`'default'` / `'auto'`）、`names`、`persona`、`ai`、`autoWriteAfterHour`、`storagePrefix`、`onChange(日期, 小结)` |
| `addSource(source)` / `removeSource(id)` | 接入 / 移除数据来源 |
| `gather(date?)` | 返回 `{ date, rows, facts, summary }`，可以用它自己画界面 |
| `writeSummary(date?)` | 让 AI 写这一天的小结，返回文字 |
| `getSummary(date?)` | 已保存的小结，没有则为 `''` |
| `mount(el, { date?, autoWrite?, theme? })` | 渲染页面，返回 `{ render(), setDate(日期), setTheme(名字) }` |
| `renderImage(date?)` / `saveImage(date?)` | 生成 PNG / 分享或下载 |

### 换成你的风格

四种方式，从完全不用改到完全自己做：

1. **默认样式**：就是上面那张雾蓝玻璃卡片。
2. **自动适配**：`TodayOfUs.mount('#today', { theme: 'auto' })`，会读取它所在位置的文字颜色、字体、背景深浅、按钮颜色，自动融进你的网页。网页换了样子（比如切到深色模式）后，再调用一次 `view.setTheme('auto')` 就行。
3. **改 CSS 变量**：在 `.tou` 上覆盖 `--tou-ink`、`--tou-soft`、`--tou-muted`、`--tou-card`、`--tou-edge`、`--tou-accent`、`--tou-accent-ink`、`--tou-title-font`、`--tou-serif`、`--tou-body`、`--tou-sheen`、`--tou-shadow`。
4. **自己画界面**：不调用 `mount()`，用 `TodayOfUs.gather(date)` 拿到数据，按你的设计自己画。

<p align="center"><img src="docs/auto-theme.jpg" width="640" alt="默认样式与自动适配（深色网页、手帐风网页）对比"></p>

---

## License

[MIT](LICENSE)
