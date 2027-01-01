/* 薇薇日记本 云端分空间同步、广场评论回复与表情包库补丁 v2.7.0 */
(() => {
  if (window.__VV_SYNC_V2__) return;
  window.__VV_SYNC_V2__ = true;

  const PATCH_VERSION = '2.7.0';
  const PATCH_BUILD = 270;
  const PATCH_SEEN_LS = 'diary-patch-seen-v2';
  const PATCH_NOTES = [
    '广场升级：支持给帖子评论和回复具体评论，自动显示头像与被回复人',
    '表情包显示：广场帖子与评论支持渲染 ![说明](https://...) 表情包图片',
    '新增「表情包库」：支持批量导入 txt/json 或粘贴链接，按空间同步给机使用'
  ];
  const API_BASE = 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev';
  const PUBLIC_URL = API_BASE + '/api/public';
  const SPACE_URL = API_BASE + '/api/space';
  const STICKERS_URL = API_BASE + '/api/stickers';
  const SPACE_KEY_LS = 'diary-space-key-v2';
  const SPACE_TAG_LS = 'diary-space-tag-v2';
  const SEEN_COMMENTS_LS = 'diary-seen-comments-v2';
  const SEEN_INIT_LS = 'diary-seen-init-v2';
  const STICKERS_LS = 'vv-stickers-v1';
  const MAX_STICKERS = 2000;
  const INVIS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

  let spaceKey = '';
  let spaceTag = '';
  let queuedOpt = null;
  let seenInit = false;
  let seenSet = new Set();

  try {
    spaceKey = String(localStorage.getItem(SPACE_KEY_LS) || '').trim();
    spaceTag = String(localStorage.getItem(SPACE_TAG_LS) || '').trim();
    seenInit = localStorage.getItem(SEEN_INIT_LS) === '1';
    const rawSeen = JSON.parse(localStorage.getItem(SEEN_COMMENTS_LS) || '[]');
    if (Array.isArray(rawSeen)) seenSet = new Set(rawSeen.filter(Boolean));
  } catch (e) {}

  const stripInvis = (s) => String(s ?? '').replace(INVIS_RE, '').trim();
  const safeHttpsUrl = (raw) => {
    const s = stripInvis(raw).replace(/[)\]>.,;，。；]+$/, '');
    if (!s || s.length > 1000) return '';
    if (!/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return '';
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return '';
      return u.href;
    } catch {
      return '';
    }
  };

  /* 通用表情包解析与去重 */
  const parseStickerText = (raw, fallbackCat = '默认') => {
    const items = [];
    let skipped = 0;
    let curCat = (stripInvis(fallbackCat) || '默认').slice(0, 30);
    const lines = String(raw || '').split(/\r?\n/);
    for (const line of lines) {
      const s = stripInvis(line);
      if (!s) continue;
      const catHead = s.match(/^[【\[]\s*分类\s*[:：]\s*([^】\]]+?)\s*[】\]]$/);
      if (catHead) {
        curCat = stripInvis(catHead[1]).slice(0, 30) || curCat;
        continue;
      }
      const md = s.match(/^!\[([^\]]*)\]\(([^)\s]+)\)/i);
      if (md) {
        const u = safeHttpsUrl(md[2]);
        if (u) items.push({ meaning: stripInvis(md[1]).slice(0, 60) || '表情', url: u, category: curCat });
        else skipped++;
        continue;
      }
      const kv = s.match(/^(.+?)\s*[:：]\s*(https?:\/\/\S+|data:\S+)/i);
      if (kv) {
        const u = safeHttpsUrl(kv[2]);
        if (u) {
          const m = stripInvis(kv[1]).replace(/^[-*•\d.]+\s*/, '').slice(0, 60) || '表情';
          items.push({ meaning: m, url: u, category: curCat });
        } else {
          skipped++;
        }
        continue;
      }
      const bare = s.match(/(https?:\/\/\S+)/i);
      if (bare) {
        const u = safeHttpsUrl(bare[1]);
        if (u) {
          const label = stripInvis(s.replace(bare[1], '')).replace(/[:：\-*•]+$/, '').trim();
          items.push({ meaning: (label || '表情').slice(0, 60), url: u, category: curCat });
        } else {
          skipped++;
        }
      } else if (/data:image\//i.test(s)) {
        skipped++;
      }
    }
    return { items, skipped };
  };

  const parseStickerInput = (input, fallbackCat = '默认') => {
    const catDefault = (stripInvis(fallbackCat) || '默认').slice(0, 30);
    const items = [];
    let skipped = 0;

    const pushOne = (meaning, url, cat, id, ts) => {
      const u = safeHttpsUrl(url);
      if (!u) { skipped++; return; }
      items.push({
        id: typeof id === 'string' && id.trim() ? id.trim().slice(0, 80) : '',
        meaning: stripInvis(meaning).replace(/^[-*•]+\s*/, '').slice(0, 60) || '表情',
        url: u,
        category: (stripInvis(cat) || catDefault).slice(0, 30),
        ts: Number(ts) || Date.now()
      });
    };

    const walkObj = (val, catHint) => {
      if (Array.isArray(val)) {
        for (const it of val) {
          if (typeof it === 'string') {
            const r = parseStickerText(it, catHint || catDefault);
            items.push(...r.items);
            skipped += r.skipped;
          } else if (it && typeof it === 'object') {
            const u = it.url || it.src || it.image || it.link || '';
            const m = it.meaning || it.name || it.desc || it.label || it.title || it.tag || '';
            const c = it.category || it.group || it.pack || catHint || catDefault;
            pushOne(m, u, c, it.id, it.ts);
          }
        }
        return;
      }
      if (val && typeof val === 'object') {
        const arr = val.stickers || val.items || val.data || val.list;
        if (Array.isArray(arr)) {
          walkObj(arr, val.category || val.name || catHint || catDefault);
          return;
        }
        for (const [k, v] of Object.entries(val)) {
          if (typeof v === 'string') pushOne(k, v, catHint || catDefault);
          else if (Array.isArray(v)) walkObj(v, k);
        }
      }
    };

    const str = stripInvis(input);
    if (str.startsWith('[') || str.startsWith('{')) {
      try {
        walkObj(JSON.parse(str), catDefault);
        return { items, skipped };
      } catch (e) {}
    }
    return parseStickerText(input, catDefault);
  };

  const mergeStickerList = (existing, incoming) => {
    const byUrl = new Map();
    const out = [];
    const now = Date.now();
    let seq = 0;

    for (const it of existing || []) {
      const u = safeHttpsUrl(it?.url);
      if (!u || byUrl.has(u)) continue;
      const clean = {
        id: typeof it.id === 'string' && it.id.trim() ? it.id.trim() : 'stk_' + now + '_' + (++seq),
        meaning: stripInvis(it.meaning).slice(0, 60) || '表情',
        url: u,
        category: (stripInvis(it.category) || '默认').slice(0, 30),
        ts: Number(it.ts) || now
      };
      byUrl.set(u, clean);
      out.push(clean);
    }

    let added = 0;
    for (const it of incoming || []) {
      if (out.length >= MAX_STICKERS) break;
      const u = safeHttpsUrl(it?.url);
      if (!u || byUrl.has(u)) continue;
      const clean = {
        id: typeof it.id === 'string' && it.id.trim() ? it.id.trim() : 'stk_' + now + '_' + (++seq) + '_' + Math.random().toString(36).slice(2, 6),
        meaning: stripInvis(it.meaning).slice(0, 60) || '表情',
        url: u,
        category: (stripInvis(it.category) || '默认').slice(0, 30),
        ts: Number(it.ts) || now
      };
      byUrl.set(u, clean);
      out.push(clean);
      added++;
    }
    return { list: out, added };
  };

  const appendRichText = (container, text, stickerClass = 'vv-stk') => {
    const s = String(text ?? '');
    const re = /!\[([^\]]{0,60})\]\((https:\/\/[^)\s"'<>\\]+)\)/g;
    let last = 0;
    let m;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) container.append(document.createTextNode(s.slice(last, m.index)));
      const u = safeHttpsUrl(m[2]);
      if (u) {
        const img = document.createElement('img');
        img.className = stickerClass;
        img.src = u;
        img.alt = stripInvis(m[1]) || '表情';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          img.replaceWith(document.createTextNode('[' + (stripInvis(m[1]) || '表情') + ']'));
        };
        container.append(img);
      } else {
        container.append(document.createTextNode(m[0]));
      }
      last = re.lastIndex;
    }
    if (last < s.length) container.append(document.createTextNode(s.slice(last)));
  };

  /* 注入角标、新评论提醒栏、广场评论回复与表情包库样式 */
  const injectStyle = () => {
    if (document.getElementById('vv-badge-style')) return;
    const st = document.createElement('style');
    st.id = 'vv-badge-style';
    st.textContent = `
      .tab button{position:relative}
      .vv-tab-badge{position:absolute;top:2px;left:calc(50% + 4px);min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:#ff3b30;color:#fff;font-size:10px;font-weight:700;line-height:17px;text-align:center;box-shadow:0 1px 4px rgba(255,59,48,.45);pointer-events:none}
      .vv-item-badge{position:absolute;top:13px;right:14px;min-width:19px;height:19px;padding:0 6px;border-radius:10px;background:#ff3b30;color:#fff;font-size:11px;font-weight:700;line-height:19px;text-align:center;box-shadow:0 1px 4px rgba(255,59,48,.4);pointer-events:none}
      .item.vv-has-unread .meta:first-child{padding-right:34px}
      .vv-unread-pill{display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:3px 9px;border-radius:999px;background:rgba(255,59,48,.11);color:#d93025;font-size:12px;font-weight:600;line-height:1.4;max-width:100%}
      html[data-mode=dark] .vv-unread-pill{background:rgba(255,69,58,.22);color:#ff7b72}
      .vv-unread-dot{width:6px;height:6px;border-radius:50%;background:#ff3b30;flex:none}
      .vv-unread-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vv-notify-box{margin:0 16px 14px}
      .vv-notify-hd{display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-bottom:.5px solid var(--line);font-size:12px;color:var(--sub)}
      .vv-notify-hd b{color:var(--text);font-size:13px}
      .vv-notify-hd button{color:var(--sub);font-size:12px;padding:2px 4px}
      .vv-notify-row{display:flex;align-items:center;gap:10px;width:100%;padding:10px 14px;border-bottom:.5px solid var(--line);text-align:left}
      .vv-notify-row:last-child{border-bottom:0}
      .vv-notify-row .av{width:34px;height:34px;font-size:14px;flex:none;overflow:hidden}
      .vv-notify-row .av img{width:100%;height:100%;object-fit:cover;display:block}
      .vv-notify-info{flex:1;min-width:0}
      .vv-notify-title{font-size:13px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vv-notify-txt{font-size:12px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px}
      #modal li{margin-bottom:6px;line-height:1.5}
      #modal li:last-child{margin-bottom:0}

      .vv-plaza-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
      .vv-plaza-head .av{width:34px;height:34px;font-size:14px;flex:none;overflow:hidden;border-radius:50%}
      .vv-plaza-head .av img{width:100%;height:100%;object-fit:cover;display:block}
      .vv-plaza-who{font-size:14px;font-weight:600;color:var(--text);line-height:1.25}
      .vv-plaza-body{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 10px;line-height:1.6}
      .vv-stk{display:inline-block;max-width:128px;max-height:128px;border-radius:10px;vertical-align:middle;margin:4px 3px;object-fit:contain}
      .vv-stk-sm{display:inline-block;max-width:96px;max-height:96px;border-radius:8px;vertical-align:middle;margin:3px 2px;object-fit:contain}
      .vv-plaza-bar{display:flex;align-items:center;gap:14px;margin-bottom:8px}
      .vv-plaza-act{font-size:13px;color:var(--sub);display:inline-flex;align-items:center;gap:3px;padding:2px 0}
      .vv-plaza-act.liked{color:#ff3b30}
      .vv-cl{border-top:.5px solid var(--line);padding-top:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:8px}
      .vv-cmt{display:flex;align-items:flex-start;gap:8px;font-size:13px;line-height:1.48}
      .vv-cmt.is-reply{margin-left:20px;padding-left:8px;border-left:2px solid var(--line)}
      .vv-cmt .av{width:24px;height:24px;font-size:11px;flex:none;overflow:hidden;border-radius:50%;margin-top:2px}
      .vv-cmt .av img{width:100%;height:100%;object-fit:cover;display:block}
      .vv-cmt-main{flex:1;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap}
      .vv-cmt-meta{display:flex;align-items:center;gap:10px;margin-top:2px;font-size:11px;color:var(--sub)}
      .vv-cmt-meta button{font-size:11px;color:var(--sub);font-weight:600;padding:1px 0}
      .vv-reply-tag{color:var(--sub);font-weight:400}
      .vv-reply-chip{display:inline-flex;align-items:center;gap:6px;margin:2px 0 6px;padding:3px 9px;border-radius:999px;background:rgba(128,128,128,.14);font-size:12px;color:var(--text)}
      .vv-reply-chip button{font-size:13px;color:var(--sub);line-height:1;padding:0 2px}
      .vv-plaza-form{display:flex;align-items:center;gap:6px;margin-top:4px}
      .vv-plaza-in{flex:1;min-width:0;background:rgba(128,128,128,.12);border-radius:10px;padding:7px 10px;font-size:13px}
      .vv-stk-btn{flex:none;font-size:12px;font-weight:600;padding:6px 9px;border-radius:10px;background:rgba(128,128,128,.14);color:var(--text)}
      .vv-plaza-sub{flex:none;font-size:13px;font-weight:600;padding:6px 10px;color:var(--text)}
      .vv-compose-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
      .vv-compose-tools button{font-size:13px;padding:6px 12px;border-radius:12px;background:rgba(128,128,128,.14);color:var(--text)}

      .vv-stk-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0 12px}
      .vv-stk-card{position:relative;background:var(--card);border:.5px solid var(--edge);border-radius:12px;padding:6px;display:flex;flex-direction:column;align-items:center;gap:4px;overflow:hidden}
      .vv-stk-card img{width:100%;aspect-ratio:1/1;object-fit:contain;border-radius:8px;background:rgba(128,128,128,.06)}
      .vv-stk-card span{font-size:10px;color:var(--sub);width:100%;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .vv-stk-del{position:absolute;top:2px;right:2px;width:18px;height:18px;border-radius:9px;background:rgba(0,0,0,.62);color:#fff;font-size:11px;line-height:18px;text-align:center}
    `;
    document.head.appendChild(st);
  };
  injectStyle();

  const saveSeen = () => {
    try {
      const arr = [...seenSet];
      const trimmed = arr.length > 3000 ? arr.slice(arr.length - 3000) : arr;
      if (trimmed.length !== arr.length) seenSet = new Set(trimmed);
      localStorage.setItem(SEEN_COMMENTS_LS, JSON.stringify(trimmed));
      if (seenInit) localStorage.setItem(SEEN_INIT_LS, '1');
    } catch (e) {}
  };

  const commentKey = (entryId, c) => {
    const idPart = c && c.id
      ? String(c.id)
      : [c?.name || '', c?.ts || 0, c?.text || ''].join('|');
    return String(entryId) + '::' + idPart;
  };

  const isForeignComment = (c) => !!(c && !c.me);

  const ensureSeenBaseline = () => {
    if (seenInit) return;
    if (!Array.isArray(entries) || !entries.length) return;
    for (const e of entries) {
      for (const c of (e.comments || [])) {
        if (isForeignComment(c)) seenSet.add(commentKey(e.id, c));
      }
    }
    seenInit = true;
    saveSeen();
  };

  const markEntryRead = (entry) => {
    if (!entry) return false;
    let changed = false;
    for (const c of (entry.comments || [])) {
      if (!isForeignComment(c)) continue;
      const k = commentKey(entry.id, c);
      if (!seenSet.has(k)) {
        seenSet.add(k);
        changed = true;
      }
    }
    if (changed) saveSeen();
    return changed;
  };

  const getUnreadForEntry = (e) => {
    if (!seenInit || !e || !Array.isArray(e.comments)) return [];
    return e.comments.filter(c => isForeignComment(c) && !seenSet.has(commentKey(e.id, c)));
  };

  const entrySnippet = (e) => {
    if (e?.title) return e.title.trim();
    try {
      const txt = plain(e?.html || '').replace(/\s+/g, ' ').trim();
      return txt ? txt.slice(0, 14) + (txt.length > 14 ? '…' : '') : '一篇日记';
    } catch (err) {
      return '一篇日记';
    }
  };

  const makeAvatarEl = (name, url) => {
    const wrap = document.createElement('div');
    wrap.className = 'av';
    const label = String(name || '·').trim() || '·';
    const safeUrl = safeHttpsUrl(url) || (typeof url === 'string' && url.startsWith('data:image/') ? url : '');
    if (safeUrl) {
      const img = document.createElement('img');
      img.src = safeUrl;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => {
        img.remove();
        wrap.textContent = [...label][0] || '·';
      };
      wrap.append(img);
    } else {
      wrap.textContent = [...label][0] || '·';
    }
    return wrap;
  };

  const commentAvatarHtml = (c) => {
    const name = c?.name || '·';
    const ch = esc([...name][0] || '·');
    const p = (typeof personas !== 'undefined' ? personas : []).find(x => x.id === c.pid || x.name === c.name);
    let url = p?.avatar || '';
    const prof = window.__vvProfileData;
    if (!url && !c.pid && prof && (c.name === '沈语难' || c.name === prof.name) && typeof prof.avatar === 'string' && prof.avatar.startsWith('https://')) {
      url = prof.avatar;
    }
    if (url) {
      return `<div class="av"><img src="${esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()"></div>`;
    }
    return `<div class="av">${ch}</div>`;
  };

  const formatBadgeCount = (n) => (n > 99 ? '99+' : String(n));

  const formatNamesSummary = (unread) => {
    const names = [];
    for (let i = unread.length - 1; i >= 0; i--) {
      const n = String(unread[i].name || '有人').trim() || '有人';
      if (!names.includes(n)) names.push(n);
    }
    if (names.length === 1) {
      return unread.length > 1
        ? `${names[0]} 评论了 ${unread.length} 条`
        : `${names[0]} 刚评论了你`;
    }
    if (names.length === 2) {
      return `${names[0]}、${names[1]} 有 ${unread.length} 条新评论`;
    }
    return `${names[0]}、${names[1]} 等 ${names.length} 人有 ${unread.length} 条新评论`;
  };

  const decorateBadges = () => {
    ensureSeenBaseline();

    let pubUnread = 0;
    let privUnread = 0;
    const unreadItems = [];

    for (const e of (entries || [])) {
      const u = getUnreadForEntry(e);
      if (!u.length) continue;
      if (e.private) privUnread += u.length;
      else pubUnread += u.length;
      unreadItems.push({ entry: e, unread: u, latest: u.reduce((a, b) => ((b.ts || 0) >= (a.ts || 0) ? b : a), u[0]) });
    }

    const setTabBadge = (tabName, count) => {
      const btn = document.querySelector(`.tab button[data-tab="${tabName}"]`);
      if (!btn) return;
      btn.querySelector('.vv-tab-badge')?.remove();
      if (count > 0) {
        const b = document.createElement('span');
        b.className = 'vv-tab-badge';
        b.textContent = formatBadgeCount(count);
        btn.appendChild(b);
      }
    };
    setTabBadge('diary', pubUnread);
    setTabBadge('private', privUnread);

    if (tab !== 'diary' && tab !== 'private') return;
    if (tab === 'private' && set?.pin && !unlocked) return;

    const listEl = $('#list');
    if (!listEl) return;

    const scoped = unreadItems
      .filter(x => !!x.entry.private === (tab === 'private'))
      .sort((a, b) => (b.latest.ts || 0) - (a.latest.ts || 0));

    document.getElementById('vv-notify-box')?.remove();
    if (scoped.length > 0) {
      const total = scoped.reduce((s, x) => s + x.unread.length, 0);
      const box = document.createElement('div');
      box.id = 'vv-notify-box';
      box.className = 'group vv-notify-box';
      box.innerHTML = `
        <div class="vv-notify-hd">
          <b>新评论 · ${total} 条</b>
          <button type="button" data-vv-readall="1">全部已读</button>
        </div>
        ${scoped.slice(0, 5).map(({ entry, unread, latest }) => {
          const who = esc(latest.name || '有人');
          const where = esc(entrySnippet(entry));
          const preview = esc(String(latest.text || '').replace(/\s+/g, ' ').trim());
          const extra = unread.length > 1 ? ` · 共${unread.length}条` : '';
          return `
            <button type="button" class="vv-notify-row" data-vv-open="${esc(entry.id)}">
              ${commentAvatarHtml(latest)}
              <div class="vv-notify-info">
                <div class="vv-notify-title"><b>${who}</b> 评论了「${where}」${extra}</div>
                <div class="vv-notify-txt">${preview || '点击查看评论'}</div>
              </div>
              ${ic('chev')}
            </button>`;
        }).join('')}
      `;
      listEl.parentNode.insertBefore(box, listEl);
    }

    listEl.querySelectorAll('.item[data-id]').forEach(el => {
      el.querySelector('.vv-item-badge')?.remove();
      el.querySelector('.vv-unread-pill')?.remove();
      el.classList.remove('vv-has-unread');
      const e = (entries || []).find(x => x.id === el.dataset.id);
      const u = getUnreadForEntry(e);
      if (!u.length) return;
      el.classList.add('vv-has-unread');
      const badge = document.createElement('span');
      badge.className = 'vv-item-badge';
      badge.textContent = formatBadgeCount(u.length);
      el.appendChild(badge);
      const pill = document.createElement('div');
      pill.className = 'vv-unread-pill';
      pill.innerHTML = `<span class="vv-unread-dot"></span><span class="vv-unread-text">${esc(formatNamesSummary(u))}</span>`;
      el.appendChild(pill);
    });
  };

  /* 表情包库状态与同步 */
  let stickers = [];
  let stickerCat = '全部';
  let stickerSyncNote = '未同步';
  let stickerPickCb = null;

  const loadLocalStickers = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STICKERS_LS) || '[]');
      if (Array.isArray(raw)) stickers = mergeStickerList([], raw).list;
    } catch (e) {}
  };
  const saveLocalStickers = () => {
    try {
      localStorage.setItem(STICKERS_LS, JSON.stringify(stickers));
    } catch (e) {}
  };
  loadLocalStickers();

  const stickerFileInput = document.createElement('input');
  stickerFileInput.type = 'file';
  stickerFileInput.accept = '.txt,.json,text/plain,application/json';
  stickerFileInput.multiple = true;
  stickerFileInput.hidden = true;
  document.body.append(stickerFileInput);

  const syncStickersFromCloud = async (silent = true) => {
    if (spaceKey.length < 4) {
      stickerSyncNote = '未设口令，仅存本机';
      return false;
    }
    try {
      const r = await fetch(STICKERS_URL, {
        cache: 'no-store',
        headers: { 'X-Space-Key': spaceKey },
        signal: AbortSignal.timeout(15000)
      });
      if (r.status === 404) {
        stickerSyncNote = '云端未升级到 v3.1，暂存本机';
        if (!silent) toast('云端还没更新 Worker v3.1，表情包先存在本机');
        return false;
      }
      const d = await r.json();
      if (!r.ok || !d.ok || !Array.isArray(d.items)) throw new Error(d.error || '读取失败');
      const merged = mergeStickerList(d.items, stickers);
      stickers = merged.list;
      saveLocalStickers();
      if (merged.added > 0) {
        await fetch(STICKERS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Space-Key': spaceKey },
          body: JSON.stringify({ action: 'merge', items: stickers }),
          signal: AbortSignal.timeout(20000)
        }).catch(() => {});
      }
      stickerSyncNote = '已同步给机 · ' + stickers.length + ' 个';
      if (!silent) toast('表情包已同步（共 ' + stickers.length + ' 个）');
      return true;
    } catch (e) {
      stickerSyncNote = '同步失败，暂存本机';
      if (!silent) toast('表情包同步失败，已保留在本机');
      return false;
    }
  };

  const pushStickersAction = async (payload) => {
    if (spaceKey.length < 4) {
      stickerSyncNote = '未设口令，仅存本机';
      return { synced: false, reason: 'no_key' };
    }
    try {
      const r = await fetch(STICKERS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Space-Key': spaceKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000)
      });
      if (r.status === 404) {
        stickerSyncNote = '云端未升级到 v3.1，暂存本机';
        return { synced: false, reason: 'no_endpoint' };
      }
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || '同步失败');
      if (Array.isArray(d.items)) {
        stickers = mergeStickerList([], d.items).list;
        saveLocalStickers();
      }
      stickerSyncNote = '已同步给机 · ' + stickers.length + ' 个';
      return { synced: true, data: d };
    } catch (e) {
      stickerSyncNote = '同步失败，暂存本机';
      return { synced: false, reason: 'error' };
    }
  };

  const importStickersBatch = async (incoming, defaultCat = '默认') => {
    const parsed = parseStickerInput(incoming, defaultCat);
    if (!parsed.items.length) {
      toast('没识别到有效的 https 表情包链接' + (parsed.skipped ? '（跳过 ' + parsed.skipped + ' 项）' : ''));
      return;
    }
    const merged = mergeStickerList(stickers, parsed.items);
    stickers = merged.list;
    saveLocalStickers();
    const res = await pushStickersAction({ action: 'merge', items: parsed.items, category: defaultCat });
    const suffix = res.synced
      ? '，已同步给机'
      : res.reason === 'no_key'
        ? '（设口令后同步给机）'
        : res.reason === 'no_endpoint'
          ? '（部署 Worker v3.1 后同步给机）'
          : '（暂存本机）';
    toast(`新增 ${merged.added} 个${parsed.skipped ? '，跳过 ' + parsed.skipped + ' 项' : ''}${suffix}`);
    stickerSheet(true);
  };

  const deleteStickersBy = async (filter) => {
    if (filter.clearAll) {
      stickers = [];
    } else {
      stickers = stickers.filter(x => {
        if (filter.id && x.id === filter.id) return false;
        if (filter.category && x.category === filter.category) return false;
        return true;
      });
    }
    saveLocalStickers();
    await pushStickersAction({ action: 'delete', ...filter });
    stickerSheet(true);
    toast('已删除');
  };

  const stickerSheet = (skipSync = false) => {
    const cats = ['全部', ...new Set(stickers.map(x => x.category || '默认'))];
    if (!cats.includes(stickerCat)) stickerCat = '全部';
    const shown = stickerCat === '全部' ? stickers : stickers.filter(x => (x.category || '默认') === stickerCat);
    sheet(`
      <div class="sh">表情包库（${stickers.length} 个）</div>
      <div class="hint" style="text-align:center">${esc(stickerSyncNote)}<br>导入后机可以直接读取并在发帖、评论、回复时贴图</div>
      <div class="row" style="margin-bottom:10px">
        <button class="primary" style="margin:0" id="vv-stk-upload">导入 txt / json</button>
        <button class="chipbtn" style="flex:0 0 auto;padding:13px 14px" id="vv-stk-sync">同步</button>
      </div>
      <div class="group">
        <label class="cell">默认分类<input id="vv-stk-cat" placeholder="如：围脖小猫（可留空）" value="${stickerCat === '全部' ? '' : esc(stickerCat)}"></label>
      </div>
      <textarea class="box" id="vv-stk-paste" rows="3" placeholder="粘贴「名字：https://...」、Markdown 或 JSON，支持 【分类：xxx】"></textarea>
      <button class="primary" id="vv-stk-import">添加粘贴的表情包</button>
      <div class="chips" id="vv-stk-chips">
        ${cats.map(c => `<button type="button" data-vv-stkcat="${esc(c)}" class="${c === stickerCat ? 'on' : ''}">${esc(c)}</button>`).join('')}
      </div>
      ${shown.length ? `<div class="vv-stk-grid" id="vv-stk-grid"></div>` : `<div class="empty" style="padding:28px 16px">这个分类还没有表情包</div>`}
      ${stickerCat !== '全部' && shown.length ? `<div class="group"><button class="cell" style="color:#ff3b30;justify-content:center" id="vv-stk-delcat">删除「${esc(stickerCat)}」整个分类</button></div>` : ''}
      ${stickers.length ? `<div class="group"><button class="cell" style="color:#ff3b30;justify-content:center" id="vv-stk-clear">清空全部表情包</button></div>` : ''}
    `);

    const grid = $('#vv-stk-grid');
    if (grid) {
      for (const s of shown.slice(0, 120)) {
        const card = document.createElement('div');
        card.className = 'vv-stk-card';
        const img = document.createElement('img');
        img.src = s.url;
        img.alt = s.meaning || '表情';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        const cap = document.createElement('span');
        cap.textContent = s.meaning || '表情';
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'vv-stk-del';
        del.textContent = '×';
        del.onclick = () => deleteStickersBy({ id: s.id });
        card.append(img, cap, del);
        grid.append(card);
      }
      if (shown.length > 120) {
        const more = document.createElement('div');
        more.className = 'hint';
        more.style.textAlign = 'center';
        more.textContent = `仅预览前 120 个（当前分类共 ${shown.length} 个）`;
        grid.after(more);
      }
    }

    $('#vv-stk-upload').onclick = () => stickerFileInput.click();
    $('#vv-stk-sync').onclick = async () => {
      await syncStickersFromCloud(false);
      stickerSheet(true);
    };
    $('#vv-stk-import').onclick = () => {
      const txt = String($('#vv-stk-paste')?.value || '').trim();
      if (!txt) return toast('先粘贴表情包内容');
      const cat = stripInvis($('#vv-stk-cat')?.value || '') || '默认';
      importStickersBatch(txt, cat);
    };
    $('#vv-stk-chips')?.querySelectorAll('[data-vv-stkcat]').forEach(btn => {
      btn.onclick = () => {
        stickerCat = btn.dataset.vvStkcat || '全部';
        stickerSheet(true);
      };
    });
    $('#vv-stk-delcat')?.addEventListener('click', () => {
      if (confirm('确定删除分类「' + stickerCat + '」里的全部表情包？')) {
        deleteStickersBy({ category: stickerCat });
      }
    });
    $('#vv-stk-clear')?.addEventListener('click', () => {
      if (confirm('确定清空全部表情包？（会同时清空云端当前空间的表情包库）')) {
        deleteStickersBy({ clearAll: true });
      }
    });
    if (!skipSync && spaceKey.length >= 4) {
      syncStickersFromCloud(true).then(ok => {
        if (ok && $('#vv-stk-import')) stickerSheet(true);
      });
    }
  };

  stickerFileInput.onchange = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    let totalIncoming = [];
    let totalSkipped = 0;
    const fallbackCatBase = stripInvis($('#vv-stk-cat')?.value || '');
    for (const f of files) {
      try {
        const text = await f.text();
        const cat = fallbackCatBase || stripInvis(f.name.replace(/\.(txt|json)$/i, '')).slice(0, 30) || '默认';
        const r = parseStickerInput(text, cat);
        totalIncoming.push(...r.items);
        totalSkipped += r.skipped;
      } catch (err) {
        totalSkipped++;
      }
    }
    if (!totalIncoming.length) {
      return toast('没从文件里解析到有效 https 表情链接（跳过 ' + totalSkipped + ' 项）');
    }
    const merged = mergeStickerList(stickers, totalIncoming);
    stickers = merged.list;
    saveLocalStickers();
    const res = await pushStickersAction({ action: 'merge', items: totalIncoming });
    const tip = res.synced ? '，已同步给机' : res.reason === 'no_endpoint' ? '（部署 Worker v3.1 后同步给机）' : '（已存本机）';
    toast(`导入完成：新增 ${merged.added} 个${totalSkipped ? '，跳过 ' + totalSkipped + ' 项' : ''}${tip}`);
    stickerSheet(true);
  };

  const openStickerPicker = (onPick) => {
    stickerPickCb = onPick;
    if (!stickers.length) {
      stickerSheet(false);
      return;
    }
    const cats = ['全部', ...new Set(stickers.map(x => x.category || '默认'))];
    if (!cats.includes(stickerCat)) stickerCat = '全部';
    const shown = stickerCat === '全部' ? stickers : stickers.filter(x => (x.category || '默认') === stickerCat);
    sheet(`
      <div class="sh">选一个表情包</div>
      <div class="chips" id="vv-pick-chips">
        ${cats.map(c => `<button type="button" data-vv-pickcat="${esc(c)}" class="${c === stickerCat ? 'on' : ''}">${esc(c)}</button>`).join('')}
      </div>
      <div class="vv-stk-grid" id="vv-pick-grid"></div>
      <button class="chipbtn" style="width:100%;padding:10px" id="vv-pick-manage">管理 / 导入表情包</button>
    `);
    const grid = $('#vv-pick-grid');
    for (const s of shown.slice(0, 120)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vv-stk-card';
      const img = document.createElement('img');
      img.src = s.url;
      img.alt = s.meaning || '表情';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      const cap = document.createElement('span');
      cap.textContent = s.meaning || '表情';
      btn.append(img, cap);
      btn.onclick = () => {
        const md = `![${(s.meaning || '表情').replace(/[\[\]]/g, '')}](${s.url})`;
        closeSheet();
        if (typeof stickerPickCb === 'function') stickerPickCb(md);
      };
      grid.append(btn);
    }
    $('#vv-pick-chips')?.querySelectorAll('[data-vv-pickcat]').forEach(btn => {
      btn.onclick = () => {
        stickerCat = btn.dataset.vvPickcat || '全部';
        openStickerPicker(onPick);
      };
    });
    $('#vv-pick-manage').onclick = () => stickerSheet(false);
  };

  /* 私密空间口令与日记同步 */
  const persistSpaceKey = async (val, tag) => {
    spaceKey = String(val || '').trim();
    spaceTag = String(tag || '').trim();
    try {
      if (spaceKey) localStorage.setItem(SPACE_KEY_LS, spaceKey);
      else localStorage.removeItem(SPACE_KEY_LS);
      if (spaceTag) localStorage.setItem(SPACE_TAG_LS, spaceTag);
      else localStorage.removeItem(SPACE_TAG_LS);
    } catch (e) {}
    try {
      if (typeof persist === 'function') {
        await persist('kv', s => spaceKey ? s.put(spaceKey, 'spaceKey') : s.delete('spaceKey'));
        await persist('kv', s => spaceTag ? s.put(spaceTag, 'spaceTag') : s.delete('spaceTag'));
      }
    } catch (e) {}
  };

  const restoreSpaceKeyFromDB = async () => {
    if (spaceKey) return;
    try {
      if (typeof tx === 'function') {
        const k = await tx('kv', 'readonly', s => s.get('spaceKey'));
        const t = await tx('kv', 'readonly', s => s.get('spaceTag'));
        if (k) {
          spaceKey = String(k).trim();
          spaceTag = String(t || '').trim();
          try {
            localStorage.setItem(SPACE_KEY_LS, spaceKey);
            if (spaceTag) localStorage.setItem(SPACE_TAG_LS, spaceTag);
          } catch (e) {}
        }
      }
    } catch (e) {}
  };

  const parseRemoteItems = (data) => {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.items)) return data.items;
    return [];
  };

  const fetchBucket = async (url, headers = {}) => {
    const r = await fetch(url, {
      cache: 'no-store',
      headers,
      signal: AbortSignal.timeout(15000)
    });
    const data = await r.json();
    if (!data.ok || !Array.isArray(data.items) || data.scope !== 'private') throw Error('空间读取失败');
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    return { items: parseRemoteItems(data), tag: String(data.spaceTag || '') };
  };

  const pushBucket = async (url, items, headers = {}) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(items),
      signal: AbortSignal.timeout(20000)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    return data;
  };

  const mergeRemoteIntoLocal = async (remoteMap, isPrivateScope, opt, localMap, incoming) => {
    let changed = false;
    for (const [id, re] of remoteMap) {
      if (cloudDeleted.has(id)) continue;
      re.private = !!isPrivateScope;
      const le = localMap.get(id);
      if (!le) {
        entries.push(re);
        localMap.set(id, re);
        await saveEntry(re);
        for (const c of (re.comments || [])) {
          if (isForeignComment(c) && !seenSet.has(commentKey(re.id, c))) {
            incoming.push({ entry: re, comment: c });
          }
        }
        changed = true;
      } else if (!!le.private === !!isPrivateScope && !opt.skipCommentMerge) {
        const beforeKeys = new Set((le.comments || []).map(c => commentKey(le.id, c)));
        const m = mergeComments(le.comments, re.comments);
        if (m.added) {
          le.comments = m.list;
          await saveEntry(le);
          for (const c of le.comments) {
            const k = commentKey(le.id, c);
            if (!beforeKeys.has(k) && isForeignComment(c) && !seenSet.has(k)) {
              incoming.push({ entry: le, comment: c });
            }
          }
          changed = true;
        }
      }
    }
    return changed;
  };

  const newSyncCloud = async (opt = {}) => {
    if (!location.protocol.startsWith('http')) return;
    if (!window.diaryLoaded) return;
    if (syncing) {
      queuedOpt = {
        push: !!(queuedOpt?.push || opt.push),
        manual: !!(queuedOpt?.manual || opt.manual),
        skipCommentMerge: !!(queuedOpt?.skipCommentMerge || opt.skipCommentMerge),
        deletedId: opt.deletedId || queuedOpt?.deletedId || ''
      };
      return;
    }

    syncing = true;
    await restoreSpaceKeyFromDB();
    ensureSeenBaseline();
    const hadBaseline = seenInit;
    const hasSpace = spaceKey.length >= 4;
    const spaceHeaders = hasSpace ? { 'X-Space-Key': spaceKey } : {};

    try {
      if (opt.deletedId) cloudDeleted.add(opt.deletedId);

      let privRemoteMap = null;
      if (hasSpace) {
        const privRes = await fetchBucket(SPACE_URL, spaceHeaders);
        if (spaceHeaders['X-Space-Key'] !== spaceKey) return;
        if (spaceTag && spaceTag !== privRes.tag) throw Error('空间不匹配');
        if (privRes.tag && privRes.tag !== spaceTag) {
          await persistSpaceKey(spaceKey, privRes.tag);
        }
        privRemoteMap = new Map();
        for (const it of privRes.items) {
          if (!it || !it.id) continue;
          const fx = fromCloud({ ...it, private: true });
          if (fx.id) privRemoteMap.set(fx.id, fx);
        }
      }

      const privHadDeleted = !!(opt.deletedId && privRemoteMap && privRemoteMap.has(opt.deletedId));
      if (privHadDeleted) privRemoteMap.delete(opt.deletedId);

      const localMap = new Map(entries.map(e => [e.id, e]));
      const incoming = [];
      let changed = false;

      if (privRemoteMap && await mergeRemoteIntoLocal(privRemoteMap, true, opt, localMap, incoming)) changed = true;

      if (!hadBaseline) {
        seenInit = false;
        ensureSeenBaseline();
        if (!seenInit) {
          seenInit = true;
          saveSeen();
        }
        incoming.length = 0;
      }

      if (stack.includes('detail') && cur) {
        markEntryRead(entries.find(x => x.id === cur.id) || cur);
      }

      if (hasSpace && privRemoteMap) {
        const privOut = entries
          .filter(e => !!e.private)
          .sort((a, b) => b.ts - a.ts)
          .map(e => ({ ...toCloud(e), private: true }));

        const privHasDiff = privOut.length !== privRemoteMap.size || privOut.some(x => !privRemoteMap.has(x.id));
        const safePriv = privOut.length > 0 || privRemoteMap.size === 0 || privHadDeleted || opt.push;
        const needPrivPush = safePriv && !!(privHadDeleted || opt.push || (opt.skipCommentMerge && cur && cur.private) || privHasDiff);
        if (needPrivPush) {
          await pushBucket(SPACE_URL, privOut, spaceHeaders);
        }
      }

      syncState = hasSpace
        ? '已同步 ' + hm(new Date)
        : '仅本地';

      if (changed) {
        render();
        if (stack.includes('detail') && cur) {
          const fresh = entries.find(x => x.id === cur.id);
          if (fresh) {
            cur = fresh;
            drawDetail();
          }
        }
      } else {
        decorateBadges();
      }

      const freshUnread = incoming.filter(x => {
        if (stack.includes('detail') && cur && x.entry.id === cur.id) return false;
        return !seenSet.has(commentKey(x.entry.id, x.comment));
      });
      if (freshUnread.length > 0) {
        const names = [...new Set(freshUnread.map(x => String(x.comment.name || '有人').trim() || '有人'))];
        const msg = names.length === 1
          ? `${names[0]} 评论了你的日记`
          : `${names[0]} 等 ${names.length} 人有新评论`;
        toast(msg);
      } else if (opt.manual) {
        toast(hasSpace ? '私密空间已同步' : '未设口令，仅本地');
      }
    } catch (err) {
      syncState = '同步失败';
      if (opt.manual) toast('云端同步失败：' + err.message);
    } finally {
      syncing = false;
      if (tab === 'settings' && !stack.length) render();
      if (queuedOpt) {
        const next = queuedOpt;
        queuedOpt = null;
        setTimeout(() => syncCloud(next), 80);
      }
    }
  };

  syncCloud = newSyncCloud;
  window.syncCloud = newSyncCloud;

  const origRender = render;
  const wrappedRender = function () {
    if (tab === 'plaza') {
      theme();
      $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === 'plaza'));
      if (typeof window.__vvRenderPlaza === 'function') window.__vvRenderPlaza();
      decorateBadges();
      return;
    }
    origRender();
    if (tab === 'settings' && !stack.length) {
      const syncBtn = $('#main [data-act="sync"]');
      if (syncBtn && !$('#main [data-act="spaceKey"]')) {
        const label = spaceKey.length >= 4
          ? (spaceTag ? '已设置 · ' + spaceTag : '已设置')
          : '未设置（仅本地）';
        const btn = document.createElement('button');
        btn.className = 'cell';
        btn.dataset.act = 'spaceKey';
        btn.innerHTML = `<span>私密空间口令</span><span class="meta">${esc(label)}${ic('chev')}</span>`;
        syncBtn.parentNode.insertBefore(btn, syncBtn);
      }
      if (syncBtn && !$('#main [data-act="stickers"]')) {
        const stkBtn = document.createElement('button');
        stkBtn.className = 'cell';
        stkBtn.dataset.act = 'stickers';
        stkBtn.innerHTML = `<span>表情包库</span><span class="meta">${stickers.length} 个${ic('chev')}</span>`;
        syncBtn.parentNode.insertBefore(stkBtn, syncBtn);
      }
      const verMeta = $('#main [data-act="check"] .meta');
      if (verMeta) {
        verMeta.innerHTML = 'v' + PATCH_VERSION + ic('chev');
      }
    }
    decorateBadges();
  };
  render = wrappedRender;
  window.render = wrappedRender;

  const origList = list;
  const wrappedList = function () {
    origList();
    decorateBadges();
  };
  list = wrappedList;
  window.list = wrappedList;

  const origOpenDetail = openDetail;
  const wrappedOpenDetail = function (e) {
    if (e) markEntryRead(e);
    const ret = origOpenDetail(e);
    decorateBadges();
    return ret;
  };
  openDetail = wrappedOpenDetail;
  window.openDetail = wrappedOpenDetail;

  document.addEventListener('click', (ev) => {
    const readAll = ev.target.closest('[data-vv-readall]');
    if (readAll) {
      const isPriv = tab === 'private';
      let changed = false;
      for (const e of (entries || [])) {
        if (!!e.private === isPriv && markEntryRead(e)) changed = true;
      }
      decorateBadges();
      toast(changed ? '已全部标为已读' : '没有未读评论');
      return;
    }
    const row = ev.target.closest('[data-vv-open]');
    if (row) {
      const target = (entries || []).find(e => e.id === row.dataset.vvOpen);
      if (target) openDetail(target);
    }
  });

  const hasSeenPatch = () => {
    try { return Number(localStorage.getItem(PATCH_SEEN_LS) || '0') >= PATCH_BUILD; }
    catch (e) { return false; }
  };
  const markSeenPatch = () => {
    try { localStorage.setItem(PATCH_SEEN_LS, String(PATCH_BUILD)); } catch (e) {}
  };

  const origModal = modal;
  const wrappedModal = function (title, notes, force, isNew) {
    if (isNew && title === '发现新版本 v' + PATCH_VERSION) {
      if (hasSeenPatch()) return;
      markSeenPatch();
      return origModal('已更新到 v' + PATCH_VERSION, PATCH_NOTES, false, false);
    }
    return origModal(title, notes, force, isNew);
  };
  modal = wrappedModal;
  window.modal = wrappedModal;

  const patchCheckUpdate = async function (manual) {
    if (!location.protocol.startsWith('http')) {
      if (manual) origModal(`当前版本 v${PATCH_VERSION}`, PATCH_NOTES, false, false);
      return;
    }
    try {
      const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json();
      if (Number(v.build || 0) > PATCH_BUILD) {
        remoteBuild = v.build;
        origModal('发现新版本 v' + v.version, v.notes || [], !!v.force || PATCH_BUILD < (v.minBuild || 0), true);
      } else if (manual) {
        origModal(`已是最新 v${PATCH_VERSION}`, PATCH_NOTES, false, false);
      }
    } catch (e) {
      if (manual) toast('暂时检查不了更新');
    }
  };
  checkUpdate = patchCheckUpdate;
  window.checkUpdate = patchCheckUpdate;

  const showUpdatedIfNeeded = () => {
    const m = $('#modal');
    if (m && m.classList.contains('on')) {
      const sh = m.querySelector('.sh');
      if (sh && sh.textContent === '发现新版本 v' + PATCH_VERSION) {
        markSeenPatch();
        origModal('已更新到 v' + PATCH_VERSION, PATCH_NOTES, false, false);
      }
      return;
    }
    if (!hasSeenPatch()) {
      markSeenPatch();
      origModal('已更新到 v' + PATCH_VERSION, PATCH_NOTES, false, false);
    }
  };
  setTimeout(showUpdatedIfNeeded, 350);

  ACT.stickers = () => stickerSheet(false);

  ACT.spaceKey = () => {
    const tagHint = spaceTag ? `当前空间标识：${esc(spaceTag)}<br>` : '';
    sheet(`<div class="sh">私密空间口令</div>
      <div class="group">
        <label class="cell">口令<input id="skIn" type="password" value="${esc(spaceKey)}" placeholder="至少 4 位，留空则仅存本地" autocapitalize="off" autocomplete="off"></label>
        <button class="cell" data-act="spaceKeyToggle"><span>显示 / 隐藏口令</span><span class="meta" id="skEye">已隐藏</span></button>
      </div>
      <div class="hint">${tagHint}公共广场所有人共享，无需口令。<br>私密空间与表情包库按口令哈希隔开，和「私密空间密码（4位界面锁）」不是同一个。<br>同一口令的设备和 AI 才能互相看见私密日记、评论和表情包库。</div>
      <button class="primary" data-act="spaceKeySave">保存并同步</button>
      ${spaceKey ? '<button class="primary" data-act="spaceKeyClear" style="opacity:.55">清除口令（改为仅本地）</button>' : ''}`);
  };

  ACT.spaceKeyToggle = () => {
    const el = $('#skIn');
    const eye = $('#skEye');
    if (!el) return;
    const show = el.type === 'password';
    el.type = show ? 'text' : 'password';
    if (eye) eye.textContent = show ? '显示中' : '已隐藏';
  };

  ACT.spaceKeySave = async () => {
    const val = String($('#skIn')?.value || '').trim();
    if (val && val.length < 4) return toast('口令至少需要 4 位');
    if (syncing) return toast('同步中，请稍后');
    if (val !== spaceKey && entries.some(e => e.private) && val && !confirm('本机所有私密日记将同步至该口令对应的空间，确认共享？')) return;
    await persistSpaceKey(val, val === spaceKey ? spaceTag : '');
    closeSheet();
    render();
    toast(val ? '口令已保存，正在同步…' : '已改为私密仅本地');
    syncCloud({ manual: true });
    if (val) syncStickersFromCloud(true);
  };

  ACT.spaceKeyClear = async () => {
    if (syncing) return toast('同步中，请稍后');
    await persistSpaceKey('', '');
    closeSheet();
    render();
    toast('已清除口令，私密日记仅保存在本机');
    syncCloud({ manual: false });
  };

  window.__vvPlazaHelpers = { makeAvatarEl, appendRichText, openStickerPicker, safeHttpsUrl, stickerCount: () => stickers.length };

  restoreSpaceKeyFromDB().then(() => {
    if (tab === 'settings' && !stack.length) render();
    decorateBadges();
    if (spaceKey.length >= 4) syncStickersFromCloud(true);
    let tries = 0;
    const kick = () => {
      if (syncing && tries++ < 20) return setTimeout(kick, 250);
      if (syncState === '同步失败') return syncCloud({ manual: false });
      if (syncState === '未同步' && tries++ < 8) return setTimeout(kick, 250);
      if (syncState === '未同步') syncCloud({ manual: false });
    };
    setTimeout(kick, 500);
  });
})();

;(() => {
  const url = 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev/api/public';
  const node = (t, v = '') => { const n = document.createElement(t); n.textContent = v; return n; };
  const plazaBtn = $('#plaza');
  if (plazaBtn) plazaBtn.dataset.tab = 'plaza';

  let busy = false, rows = [], loaded = false, draftVal = '', statusText = '所有人都能发帖、点赞、评论和回复';
  const pending = new Map();
  const replyTargets = new Map();
  const uid = () => {
    let id = localStorage.getItem('vv-plaza-device');
    if (!id) localStorage.setItem('vv-plaza-device', id = crypto.randomUUID());
    return id;
  };
  async function api(item) {
    const r = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      ...(item ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) } : {})
    });
    const d = await r.json();
    if (!r.ok || !d.ok || d.scope !== 'public') throw Error();
    if (item) return;
    if (!Array.isArray(d.items)) throw Error();
    return d.items.filter(x => x?.id && x.private === false);
  }

  const likes = (x) => new Set(Array.isArray(x.plazaLikes) ? x.plazaLikes : []);
  const helpers = () => window.__vvPlazaHelpers || {
    makeAvatarEl: (name) => { const d = node('div', [...String(name || '·')][0] || '·'); d.className = 'av'; return d; },
    appendRichText: (el, txt) => el.append(document.createTextNode(String(txt || ''))),
    openStickerPicker: () => {},
    stickerCount: () => 0
  };

  function drawFeed() {
    const feed = document.getElementById('vv-plaza-feed');
    const hint = document.getElementById('vv-plaza-hint');
    if (hint) hint.textContent = statusText;
    if (!feed) return;
    const h = helpers();
    feed.replaceChildren();
    if (!rows.length) {
      const emp = node('div', busy ? '正在加载…' : '还没有公开动态，来发第一条吧');
      emp.className = 'empty';
      feed.append(emp);
      return;
    }

    for (const x of rows) {
      const box = node('article');
      box.className = 'item';
      box.style.marginBottom = '12px';
      box.style.cursor = 'default';

      const head = node('div');
      head.className = 'vv-plaza-head';
      head.append(h.makeAvatarEl(x.author || '匿名', x.authorAvatar || ''));
      const info = node('div');
      info.className = 'grow';
      const who = node('div', x.author || '匿名');
      who.className = 'vv-plaza-who';
      const time = node('div', x.ts ? fmt(x.ts) : '');
      time.className = 'meta';
      info.append(who, time);
      head.append(info);
      box.append(head);

      if (x.title) {
        const ti = node('b', x.title);
        ti.style.display = 'block';
        ti.style.marginTop = '4px';
        box.append(ti);
      }
      const body = node('div');
      body.className = 'vv-plaza-body';
      h.appendRichText(body, x.content || '', 'vv-stk');
      box.append(body);

      const a = likes(x);
      const bar = node('div');
      bar.className = 'vv-plaza-bar';
      const like = node('button', (a.has(uid()) ? '♥ 已赞 ' : '♡ 点赞 ') + a.size);
      like.type = 'button';
      like.className = 'vv-plaza-act' + (a.has(uid()) ? ' liked' : '');
      like.onclick = () => change(x);

      const cs = Array.isArray(x.comments) ? x.comments.filter(Boolean) : [];
      const cCount = node('button', '评论 ' + cs.length);
      cCount.type = 'button';
      cCount.className = 'vv-plaza-act';
      bar.append(like, cCount);
      box.append(bar);

      if (cs.length) {
        const cl = node('div');
        cl.className = 'vv-cl';
        const byId = new Map(cs.filter(c => c.id).map(c => [String(c.id), c]));
        for (const c of cs) {
          const cid = String(c.id || '');
          const cAuthor = c.author || c.name || '匿名';
          const replyToId = c.replyTo ? String(c.replyTo) : '';
          const replyToName = c.replyToAuthor || (replyToId && byId.get(replyToId) ? (byId.get(replyToId).author || byId.get(replyToId).name || '匿名') : '');
          const row = node('div');
          row.className = 'vv-cmt' + ((replyToId || replyToName) ? ' is-reply' : '');
          row.append(h.makeAvatarEl(cAuthor, c.authorAvatar || ''));
          const main = node('div');
          main.className = 'vv-cmt-main';
          const b = node('b', cAuthor);
          main.append(b);
          if (replyToName) {
            const rt = node('span', ' 回复 ' + replyToName);
            rt.className = 'vv-reply-tag';
            main.append(rt);
          }
          main.append(document.createTextNode('：'));
          h.appendRichText(main, c.content || c.text || '', 'vv-stk-sm');
          const cmeta = node('div');
          cmeta.className = 'vv-cmt-meta';
          if (c.ts) cmeta.append(node('span', fmt(c.ts)));
          const rbtn = node('button', '回复');
          rbtn.type = 'button';
          rbtn.onclick = () => {
            replyTargets.set(x.id, { id: cid, author: cAuthor });
            drawFeed();
            const targetIn = document.querySelector(`[data-vv-in="${x.id}"]`);
            if (targetIn) targetIn.focus();
          };
          cmeta.append(rbtn);
          main.append(cmeta);
          row.append(main);
          cl.append(row);
        }
        box.append(cl);
      }

      const rtTarget = replyTargets.get(x.id);
      if (rtTarget) {
        const chip = node('div');
        chip.className = 'vv-reply-chip';
        chip.append(node('span', '回复 ' + rtTarget.author));
        const cancel = node('button', '×');
        cancel.type = 'button';
        cancel.onclick = () => {
          replyTargets.delete(x.id);
          drawFeed();
        };
        chip.append(cancel);
        box.append(chip);
      }

      const form = node('form');
      form.className = 'vv-plaza-form';
      const input = node('input');
      input.className = 'vv-plaza-in';
      input.dataset.vvIn = x.id;
      input.placeholder = rtTarget ? ('回复 ' + rtTarget.author + '…') : '写一条公开评论…';
      input.value = pending.get(x.id) || '';
      input.oninput = () => pending.set(x.id, input.value);
      const stkBtn = node('button', '表情');
      stkBtn.type = 'button';
      stkBtn.className = 'vv-stk-btn';
      stkBtn.onclick = () => h.openStickerPicker((md) => {
        const curText = pending.get(x.id) || '';
        const nextText = (curText ? curText + ' ' : '') + md;
        pending.set(x.id, nextText);
        const inp = document.querySelector(`[data-vv-in="${x.id}"]`);
        if (inp) { inp.value = nextText; inp.focus(); }
      });
      const sub = node('button', '发送');
      sub.type = 'submit';
      sub.className = 'vv-plaza-sub';
      cCount.onclick = () => input.focus();
      form.append(input, stkBtn, sub);
      form.onsubmit = (e) => {
        e.preventDefault();
        const txt = input.value.trim();
        if (txt) change(x, txt, replyTargets.get(x.id) || null);
      };
      box.append(form);
      feed.append(box);
    }
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    statusText = '处理中…';
    drawFeed();
    try { await fn(); }
    catch { statusText = '操作未确认，请刷新后核对'; }
    finally { busy = false; drawFeed(); }
  }

  const load = () => run(async () => {
    rows = await api();
    loaded = true;
    statusText = rows.length ? '所有人都能发帖、点赞、评论和回复' : '暂无动态';
  });

  function change(x, text, replyTo) {
    run(async () => {
      const fresh = (await api()).find(y => y.id === x.id);
      if (!fresh || JSON.stringify(fresh) !== JSON.stringify(x)) {
        statusText = '动态已变化，请刷新再试';
        return;
      }
      if (text) {
        const c = {
          id: crypto.randomUUID(),
          author: set.name,
          content: text,
          ts: Date.now()
        };
        if (replyTo && replyTo.author) {
          if (replyTo.id) c.replyTo = replyTo.id;
          c.replyToAuthor = replyTo.author;
        }
        fresh.comments = [...(fresh.comments || []), c];
      } else {
        const a = likes(fresh), id = uid();
        if (!a.delete(id)) a.add(id);
        fresh.plazaLikes = [...a];
      }
      await api(fresh);
      if (text && pending.get(x.id)?.trim() === text) {
        pending.delete(x.id);
        replyTargets.delete(x.id);
      }
      rows = rows.map(y => y.id === x.id ? fresh : y);
      statusText = text ? (replyTo ? '已回复 ' + replyTo.author : '已评论') : '已更新点赞';
    });
  }

  window.__vvRenderPlaza = () => {
    const m = $('#main');
    if (!m) return;
    const h = helpers();
    m.innerHTML = `
      <div class="row" style="padding:4px 20px 6px;justify-content:space-between">
        <div class="large" style="padding:0">广场</div>
        <button id="vv-plaza-refresh" class="meta" style="font-size:14px;padding:6px 10px">刷新</button>
      </div>
      <div class="pad">
        <textarea id="vv-plaza-draft" class="box" rows="3" placeholder="单独写一条动态，所有人可见（可点下方插入表情包）">${esc(draftVal)}</textarea>
        <div class="vv-compose-tools">
          <button id="vv-plaza-stk" type="button">插入表情包</button>
          <button id="vv-plaza-stklib" type="button">表情包库</button>
        </div>
        <button id="vv-plaza-send" class="primary">公开发布</button>
        <div id="vv-plaza-hint" class="hint" style="text-align:center">${esc(statusText)}</div>
        <div id="vv-plaza-feed"></div>
      </div>
    `;
    const draftEl = $('#vv-plaza-draft');
    draftEl.oninput = () => { draftVal = draftEl.value; };
    $('#vv-plaza-stk').onclick = () => h.openStickerPicker((md) => {
      draftVal = (draftVal ? draftVal + ' ' : '') + md;
      const el = $('#vv-plaza-draft');
      if (el) { el.value = draftVal; el.focus(); }
    });
    $('#vv-plaza-stklib').onclick = () => ACT.stickers && ACT.stickers();
    $('#vv-plaza-refresh').onclick = load;
    $('#vv-plaza-send').onclick = () => {
      const content = draftVal.trim();
      if (!content) return toast('先写点什么');
      if (!confirm('以 ' + set.name + ' 的昵称发到公共广场？')) return;
      run(async () => {
        const x = { id: 'post_' + crypto.randomUUID(), private: false, author: set.name, ts: Date.now(), content, comments: [] };
        await api(x);
        rows.unshift(x);
        draftVal = '';
        if ($('#vv-plaza-draft')) $('#vv-plaza-draft').value = '';
        statusText = '已发布';
      });
    };
    drawFeed();
    if (!loaded && !busy) load();
  };
})();
