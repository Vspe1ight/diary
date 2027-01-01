/* 薇薇日记本 云端分空间同步与评论角标补丁 v2.6.0 */
(() => {
  if (window.__VV_SYNC_V2__) return;
  window.__VV_SYNC_V2__ = true;

  const PATCH_VERSION = '2.6.0';
  const PATCH_BUILD = 260;
  const PATCH_SEEN_LS = 'diary-patch-seen-v2';
  const PATCH_NOTES=["普通日记仅保存在本机，历史记录保留，已公开的内容不会自动撤回","广场单独发布，支持评论和按设备点赞","私密空间沿用原口令同步文字和评论"];
  const API_BASE = 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev';
  const PUBLIC_URL = API_BASE + '/api/public';
  const SPACE_URL = API_BASE + '/api/space';
  const SPACE_KEY_LS = 'diary-space-key-v2';
  const SPACE_TAG_LS = 'diary-space-tag-v2';
  const SEEN_COMMENTS_LS = 'diary-seen-comments-v2';
  const SEEN_INIT_LS = 'diary-seen-init-v2';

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

  /* 注入角标与新评论提醒栏样式 */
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

    // 1) 底部 Tab 未读总数角标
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

    // 2) 当前列表顶部「新评论」提醒栏 + 卡片角标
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
    const data=await r.json();if(!data.ok||!Array.isArray(data.items)||data.scope!=='private')throw Error('空间读取失败');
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
    if(!window.diaryLoaded)return; if (syncing) {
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

      // 2) 独立私密空间（仅在填写口令后同步）
      let privRemoteMap = null;
      if (hasSpace) {
        const privRes = await fetchBucket(SPACE_URL, spaceHeaders);
        if(spaceHeaders['X-Space-Key']!==spaceKey)return;if(spaceTag&&spaceTag!==privRes.tag)throw Error('空间不匹配');if (privRes.tag && privRes.tag !== spaceTag) {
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

      // 首次建立基线时，不把历史旧评论误判为未读
      if (!hadBaseline) {
        seenInit = false;
        ensureSeenBaseline();
        if (!seenInit) {
          seenInit = true;
          saveSeen();
        }
        incoming.length = 0;
      }

      // 正在查看详情页的这篇日记，直接标为已读
      if (stack.includes('detail') && cur) {
        markEntryRead(entries.find(x => x.id === cur.id) || cur);
      }

      // 3) 按空间分开推送，私密日记绝不上传公共桶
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

  // 在设置页插入「私密空间口令」入口、同步版本号，并刷新角标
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
      const verMeta = $('#main [data-act="check"] .meta');
      if (verMeta) {
        verMeta.innerHTML = 'v' + PATCH_VERSION + ic('chev');
      }
    }
    decorateBadges();
  };
  render = wrappedRender;
  window.render = wrappedRender;

  // 搜索过滤重绘 #list 时也同步保留卡片角标
  const origList = list;
  const wrappedList = function () {
    origList();
    decorateBadges();
  };
  list = wrappedList;
  window.list = wrappedList;

  // 打开日记详情时自动标为已读并刷新角标
  const origOpenDetail = openDetail;
  const wrappedOpenDetail = function (e) {
    if (e) markEntryRead(e);
    const ret = origOpenDetail(e);
    decorateBadges();
    return ret;
  };
  openDetail = wrappedOpenDetail;
  window.openDetail = wrappedOpenDetail;

  // 点击提醒栏行直达日记 / 点击全部已读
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

  // 版本与更新弹窗补丁（保持与 version.json 同步，避免重复提示）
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

  ACT.spaceKey = () => {
    const tagHint = spaceTag ? `当前空间标识：${esc(spaceTag)}<br>` : '';
    sheet(`<div class="sh">私密空间口令</div>
      <div class="group">
        <label class="cell">口令<input id="skIn" type="password" value="${esc(spaceKey)}" placeholder="至少 4 位，留空则仅存本地" autocapitalize="off" autocomplete="off"></label>
        <button class="cell" data-act="spaceKeyToggle"><span>显示 / 隐藏口令</span><span class="meta" id="skEye">已隐藏</span></button>
      </div>
      <div class="hint">${tagHint}公共空间所有人共享，无需口令。<br>私密空间按口令哈希隔开，和「私密空间密码（4位界面锁）」不是同一个。<br>同一口令的设备和 AI 才能互相看见私密日记和评论；留空时私密日记只保存在本机。</div>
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
    if(syncing)return toast('同步中，请稍后');if(val!==spaceKey&&entries.some(e=>e.private)&&val&&!confirm('本机所有私密日记将同步至该口令对应的空间，确认共享？'))return;await persistSpaceKey(val,val===spaceKey?spaceTag:'');
    closeSheet();
    render();
    toast(val ? '口令已保存，正在同步…' : '已改为私密仅本地');
    syncCloud({ manual: true });
  };

  ACT.spaceKeyClear = async () => {
    if(syncing)return toast('同步中，请稍后');await persistSpaceKey('', '');
    closeSheet();
    render();
    toast('已清除口令，私密日记仅保存在本机');
    syncCloud({ manual: false });
  };

  // 若旧版启动请求抢跑失败，等本地数据库读完后补触发一次新接口同步
  restoreSpaceKeyFromDB().then(() => {
    if (tab === 'settings' && !stack.length) render();
    decorateBadges();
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

;(()=>{
const url='https://cold-base-3fd7-vv-diary.2776520369.workers.dev/api/public';
const node=(t,v='')=>{const n=document.createElement(t);n.textContent=v;return n};
const plazaBtn=$('#plaza');
if(plazaBtn)plazaBtn.dataset.tab='plaza';

let busy=false,rows=[],loaded=false,draftVal='',statusText='点赞和评论公开可见';
const pending=new Map();
const uid=()=>{let id=localStorage.getItem('vv-plaza-device');if(!id)localStorage.setItem('vv-plaza-device',id=crypto.randomUUID());return id};
async function api(item){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000),...(item?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)}:{})});const d=await r.json();if(!r.ok||!d.ok||d.scope!=='public')throw Error();if(item)return;if(!Array.isArray(d.items))throw Error();return d.items.filter(x=>x?.id&&x.private===false)}

const likes=x=>new Set(Array.isArray(x.plazaLikes)?x.plazaLikes:[]);

function drawFeed(){
  const feed=document.getElementById('vv-plaza-feed');
  const hint=document.getElementById('vv-plaza-hint');
  if(hint)hint.textContent=statusText;
  if(!feed)return;
  feed.replaceChildren();
  if(!rows.length){
    const emp=node('div',busy?'正在加载…':'还没有公开动态，来发第一条吧');
    emp.className='empty';
    feed.append(emp);
    return;
  }
  for(const x of rows){
    const box=node('article');
    box.className='item';
    box.style.marginBottom='12px';
    box.style.cursor='default';
    const meta=node('div',(x.author||'匿名')+(x.ts?' · '+fmt(x.ts):''));
    meta.className='meta';
    box.append(meta);
    if(x.title){const h=node('b',x.title);h.style.display='block';h.style.marginTop='4px';box.append(h)}
    const p=node('div',x.content||'');
    p.style.whiteSpace='pre-wrap';
    p.style.overflowWrap='anywhere';
    p.style.margin='6px 0 10px';
    box.append(p);

    const a=likes(x);
    const bar=node('div');
    bar.className='row';
    bar.style.marginBottom=Array.isArray(x.comments)&&x.comments.length?'10px':'6px';
    const like=node('button',(a.has(uid())?'♥ 已赞 ':'♡ 点赞 ')+a.size);
    like.className='meta';
    like.style.fontSize='13px';
    like.style.color=a.has(uid())?'#ff3b30':'var(--sub)';
    like.onclick=()=>change(x);
    bar.append(like);
    box.append(bar);

    const cs=Array.isArray(x.comments)?x.comments.filter(Boolean):[];
    if(cs.length){
      const cl=node('div');
      cl.style.borderTop='.5px solid var(--line)';
      cl.style.paddingTop='8px';
      cl.style.marginBottom='8px';
      for(const c of cs){
        const row=node('div');
        row.style.fontSize='13px';
        row.style.marginBottom='4px';
        const b=node('b',(c.author||c.name||'匿名')+'：');
        row.append(b,document.createTextNode(c.content||c.text||''));
        cl.append(row);
      }
      box.append(cl);
    }

    const form=node('form');
    form.className='row';
    form.style.marginTop='4px';
    const input=node('input');
    input.placeholder='写一条公开评论…';
    input.style.cssText='flex:1;min-width:0;background:rgba(128,128,128,.12);border-radius:10px;padding:7px 10px;font-size:13px';
    input.value=pending.get(x.id)||'';
    input.oninput=()=>pending.set(x.id,input.value);
    const sub=node('button','发送');
    sub.type='submit';
    sub.style.cssText='font-size:13px;font-weight:600;padding:6px 10px;color:var(--text)';
    form.append(input,sub);
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim())change(x,input.value.trim())};
    box.append(form);
    feed.append(box);
  }
}

async function run(fn){
  if(busy)return;
  busy=true;
  statusText='处理中…';
  drawFeed();
  try{await fn()}catch{statusText='操作未确认，请刷新后核对'}
  finally{busy=false;drawFeed()}
}

const load=()=>run(async()=>{
  rows=await api();
  loaded=true;
  statusText=rows.length?'点赞和评论公开可见':'暂无动态';
});

function change(x,text){
  run(async()=>{
    let fresh=(await api()).find(y=>y.id===x.id);
    if(!fresh||JSON.stringify(fresh)!==JSON.stringify(x)){statusText='动态已变化，请刷新再试';return}
    if(text){fresh.comments=[...(fresh.comments||[]),{id:crypto.randomUUID(),author:set.name,content:text,ts:Date.now()}]}
    else{const a=likes(fresh),id=uid();if(!a.delete(id))a.add(id);fresh.plazaLikes=[...a]}
    await api(fresh);
    if(text&&pending.get(x.id)?.trim()===text)pending.delete(x.id);
    rows=rows.map(y=>y.id===x.id?fresh:y);
    statusText='已提交';
  });
}

window.__vvRenderPlaza=()=>{
  const m=$('#main');
  if(!m)return;
  m.innerHTML=`
    <div class="row" style="padding:4px 20px 6px;justify-content:space-between">
      <div class="large" style="padding:0">广场</div>
      <button id="vv-plaza-refresh" class="meta" style="font-size:14px;padding:6px 10px">刷新</button>
    </div>
    <div class="pad">
      <textarea id="vv-plaza-draft" class="box" rows="3" placeholder="单独写一条动态，所有人可见">${esc(draftVal)}</textarea>
      <button id="vv-plaza-send" class="primary">公开发布</button>
      <div id="vv-plaza-hint" class="hint" style="text-align:center">${esc(statusText)}</div>
      <div id="vv-plaza-feed"></div>
    </div>
  `;
  const draftEl=$('#vv-plaza-draft');
  draftEl.oninput=()=>{draftVal=draftEl.value};
  $('#vv-plaza-refresh').onclick=load;
  $('#vv-plaza-send').onclick=()=>{
    const content=draftVal.trim();
    if(!content)return toast('先写点什么');
    if(!confirm('以 '+set.name+' 的昵称发到公共广场？'))return;
    run(async()=>{
      const x={id:'post_'+crypto.randomUUID(),private:false,author:set.name,ts:Date.now(),content,comments:[]};
      await api(x);
      rows.unshift(x);
      draftVal='';
      if($('#vv-plaza-draft'))$('#vv-plaza-draft').value='';
      statusText='已发布';
    });
  };
  drawFeed();
  if(!loaded&&!busy)load();
};
})();