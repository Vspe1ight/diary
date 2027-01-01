/* 薇薇日记本 云端分空间同步补丁 v2.4.0 */
(() => {
  if (window.__VV_SYNC_V2__) return;
  window.__VV_SYNC_V2__ = true;

  const PATCH_VERSION = '2.4.0';
  const PATCH_BUILD = 240;
  const PATCH_SEEN_LS = 'diary-patch-seen-v2';
  const PATCH_NOTES = [
    '新增云端分空间同步：公共日记与私密空间分开存储，私密内容不再上传公共空间',
    '设置页新增「私密空间口令」：同口令的设备和 AI 才可互通私密日记与评论，留空则仅存本地',
    '设置页新增伙伴资料卡：同步展示伙伴的头像、昵称、简介与封面图',
    '评论区同步显示伙伴真实头像与昵称'
  ];

  const API_BASE = 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev';
  const PUBLIC_URL = API_BASE + '/api/public';
  const SPACE_URL = API_BASE + '/api/space';
  const SPACE_KEY_LS = 'diary-space-key-v2';
  const SPACE_TAG_LS = 'diary-space-tag-v2';

  let spaceKey = '';
  let spaceTag = '';
  let queuedOpt = null;

  try {
    spaceKey = String(localStorage.getItem(SPACE_KEY_LS) || '').trim();
    spaceTag = String(localStorage.getItem(SPACE_TAG_LS) || '').trim();
  } catch (e) {}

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
    const data = await r.json().catch(() => ({}));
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

  const mergeRemoteIntoLocal = async (remoteMap, isPrivateScope, opt, localMap) => {
    let changed = false;
    for (const [id, re] of remoteMap) {
      if (cloudDeleted.has(id)) continue;
      re.private = !!isPrivateScope;
      const le = localMap.get(id);
      if (!le) {
        entries.push(re);
        localMap.set(id, re);
        await saveEntry(re);
        changed = true;
      } else if (!!le.private === !!isPrivateScope && !opt.skipCommentMerge) {
        const m = mergeComments(le.comments, re.comments);
        if (m.added) {
          le.comments = m.list;
          await saveEntry(le);
          changed = true;
        }
      }
    }
    return changed;
  };

  const newSyncCloud = async (opt = {}) => {
    if (!location.protocol.startsWith('http')) return;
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
    const hasSpace = spaceKey.length >= 4;
    const spaceHeaders = hasSpace ? { 'X-Space-Key': spaceKey } : {};

    try {
      if (opt.deletedId) cloudDeleted.add(opt.deletedId);

      // 1) 公共空间
      const pubRes = await fetchBucket(PUBLIC_URL);
      const pubRemoteMap = new Map();
      for (const it of pubRes.items) {
        if (!it || !it.id) continue;
        const fx = fromCloud({ ...it, private: false });
        if (fx.id) pubRemoteMap.set(fx.id, fx);
      }

      // 2) 独立私密空间（仅在填写口令后同步）
      let privRemoteMap = null;
      if (hasSpace) {
        const privRes = await fetchBucket(SPACE_URL, spaceHeaders);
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

      const pubHadDeleted = !!(opt.deletedId && pubRemoteMap.has(opt.deletedId));
      const privHadDeleted = !!(opt.deletedId && privRemoteMap && privRemoteMap.has(opt.deletedId));
      if (pubHadDeleted) pubRemoteMap.delete(opt.deletedId);
      if (privHadDeleted) privRemoteMap.delete(opt.deletedId);

      const localMap = new Map(entries.map(e => [e.id, e]));
      let changed = false;

      if (await mergeRemoteIntoLocal(pubRemoteMap, false, opt, localMap)) changed = true;
      if (privRemoteMap && await mergeRemoteIntoLocal(privRemoteMap, true, opt, localMap)) changed = true;

      // 3) 按空间分开推送，私密日记绝不上传公共桶
      const pubOut = entries
        .filter(e => !e.private)
        .sort((a, b) => b.ts - a.ts)
        .map(e => ({ ...toCloud(e), private: false }));

      const pubHasDiff = pubOut.length !== pubRemoteMap.size || pubOut.some(x => !pubRemoteMap.has(x.id));
      const safePub = pubOut.length > 0 || pubRemoteMap.size === 0 || pubHadDeleted || opt.push;
      const needPubPush = safePub && !!(pubHadDeleted || opt.push || (opt.skipCommentMerge && (!cur || !cur.private)) || pubHasDiff);
      if (needPubPush) {
        await pushBucket(PUBLIC_URL, pubOut);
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
        : '公共已同步 ' + hm(new Date);

      if (changed) {
        render();
        if (stack.includes('detail') && cur) {
          const fresh = entries.find(x => x.id === cur.id);
          if (fresh) {
            cur = fresh;
            drawDetail();
          }
        }
      }

      if (opt.manual) {
        toast(hasSpace ? '公共与私密空间已同步' : '公共空间已同步（私密未设口令，仅存本地）');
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

  // 在设置页插入「私密空间口令」入口并同步版本号显示
  const origRender = render;
  const wrappedRender = function () {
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
  };
  render = wrappedRender;
  window.render = wrappedRender;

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
    await persistSpaceKey(val, val ? spaceTag : '');
    closeSheet();
    render();
    toast(val ? '口令已保存，正在同步…' : '已改为私密仅本地');
    syncCloud({ manual: true });
  };

  ACT.spaceKeyClear = async () => {
    await persistSpaceKey('', '');
    closeSheet();
    render();
    toast('已清除口令，私密日记仅保存在本机');
    syncCloud({ manual: false });
  };

  // 若旧版启动请求抢跑失败，等本地数据库读完后补触发一次新接口同步
  restoreSpaceKeyFromDB().then(() => {
    if (tab === 'settings' && !stack.length) render();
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
