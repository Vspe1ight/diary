;(()=>{
  if(window.__vvProfile)return;window.__vvProfile=true;
  const PATCH_VERSION='2.9.7';
  const PATCH_BUILD=297;
  const PATCH_SEEN_LS='diary-patch-seen-v2';
  const PATCH_NOTES=[
    '修复 iOS Safari/WebView 打开新版后因大图解码导致崩溃报错（重复出现问题）的 Bug',
    '升级缓存号并清理旧版缓存，修复一直重复弹出更新提示的问题',
    '优化背景图片上传压缩（保留 GIF 动图）并避免大体积 base64 卡顿'
  ];

  const TOKEN_LS='diary-user-token-v1';
  const META_LS='diary-user-meta-v1';
  const API_ORIGIN=(()=>{try{return new URL(CLOUD_URL).origin}catch{return 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev'}})();
  const INVIS_RE=/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
  const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const cleanStr=s=>String(s??'').replace(INVIS_RE,'').trim();
  const cleanToken=raw=>{
    let s=cleanStr(raw).replace(/^["']|["']$/g,'').trim();
    s=s.replace(/^(x-mcp-key|x-user-token)\s*:\s*/i,'').trim();
    s=s.replace(/^bearer\s+/i,'').trim();
    return s;
  };
  const safeUrl=url=>{
    const s=cleanStr(url);
    if(!s||s.length>1000)return '';
    try{
      const u=new URL(s);
      if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))return '';
      return u.href;
    }catch{return ''}
  };
  const eHtml=s=>typeof esc==='function'?esc(s):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const chev=()=>typeof ic==='function'?ic('chev'):'';

  const injectBgFixStyle=()=>{
    if(document.getElementById('vv-bg-fix-style'))return;
    const st=document.createElement('style');
    st.id='vv-bg-fix-style';
    st.textContent=[
      '#bgLayer{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;display:block}',
      '.page{z-index:1}',
      'html[data-has-bg="1"] #app,html[data-glass="1"][data-has-bg="1"] #app{background-color:var(--bg);background-image:none !important}'
    ].join('\n');
    document.head.appendChild(st);
  };
  injectBgFixStyle();

  /* 轻量校验与独立 <img> 背景层：避免大体积 base64 正则/atob 同步解码触发 iOS WebKit 崩溃 */
  const fastSafeBg=s=>{
    if(typeof s!=='string'||s.length<22||!s.startsWith('data:image/'))return false;
    return !/["'<>()\\]/.test(s.slice(0,128));
  };
  const bgSigOf=s=>s.length+':'+s.slice(0,64)+':'+s.slice(-32);
  let lastBgSig='';

  const patchedTheme=()=>{
    const h=document.documentElement;
    const dark=typeof isDark==='function'?isDark():false;
    h.dataset.mode=dark?'dark':'light';
    h.dataset.glass=(typeof set!=='undefined'&&set?.glass)?'1':'0';
    const rawBg=(typeof bgImg!=='undefined'?bgImg:'');
    const hasBg=fastSafeBg(rawBg);
    h.dataset.hasBg=hasBg?'1':'0';
    const appEl=typeof app!=='undefined'?app:document.getElementById('app');
    if(appEl){
      appEl.style.removeProperty('--user-bg');
      appEl.style.removeProperty('--user-bg-size');
      let el=document.getElementById('bgLayer');
      if(hasBg){
        const sig=bgSigOf(rawBg);
        if(!el){
          el=document.createElement('img');
          el.id='bgLayer';
          el.alt='';
          el.decoding='async';
          el.onerror=()=>{el.style.display='none'};
          appEl.prepend(el);
          lastBgSig='';
        }
        if(sig!==lastBgSig){
          lastBgSig=sig;
          el.style.display='block';
          el.src=rawBg;
        }
        const m=(typeof set!=='undefined'&&set?.bgMode)?set.bgMode:'cover';
        el.style.objectFit=m==='auto'?'none':m==='contain'?'contain':'cover';
        el.style.objectPosition='center';
      }else{
        lastBgSig='';
        if(el)el.remove();
      }
    }
    const metaTheme=document.querySelector('meta[name=theme-color]');
    if(metaTheme)metaTheme.content=dark?'#000000':'#f2f2f7';
  };

  const patchedBgSheet=()=>{
    const rawBg=(typeof bgImg!=='undefined'?bgImg:'');
    const has=fastSafeBg(rawBg);
    const mode=(typeof set!=='undefined'&&typeof BG_MODE!=='undefined'&&BG_MODE[set.bgMode])?set.bgMode:'cover';
    const fit=mode==='auto'?'none':mode==='contain'?'contain':'cover';
    const prevHtml=has?`<img id="vv-bg-prev-img" alt="" decoding="async" style="width:100%;height:100%;object-fit:${fit};object-position:center;display:block">`:'尚未设置背景图片';
    sheet(`<div class="sh">背景图片</div>
      <div class="bgprev">${prevHtml}</div>
      <div class="seg">${[['cover','铺满'],['contain','适应'],['auto','原始尺寸']].map(([k,v])=>`<button data-bgmode="${k}" class="${mode===k?'on':''}">${v}</button>`).join('')}</div>
      <div class="hint" style="text-align:center">铺满会填满整个画面；适应完整显示整张图；原始尺寸按图片原本大小居中显示</div>
      <button class="primary" data-act="pickBg">${has?'更换背景图片':'上传背景图片'}</button>
      ${has?'<div class="group"><button class="cell" style="color:#ff3b30;justify-content:center" data-act="clearBg">恢复默认背景</button></div>':''}`);
    if(has){
      const img=document.getElementById('vv-bg-prev-img');
      if(img){img.onerror=()=>{img.style.display='none'};img.src=rawBg}
    }
  };

  try{theme=patchedTheme}catch{}
  window.theme=patchedTheme;
  try{bgSheet=patchedBgSheet}catch{}
  window.bgSheet=patchedBgSheet;
  if(typeof ACT==='object'&&ACT){
    ACT.bg=patchedBgSheet;
  }
  const fBgEl=document.getElementById('fBg');
  if(fBgEl){
    fBgEl.onchange=async e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;
      try{
        const isGif=f.type==='image/gif';
        const src=(isGif&&f.size<=5*1024*1024)?await readURL(f):(f.size<=800*1024?await readURL(f):await shrink(f,1600));
        if(!fastSafeBg(src))return toast('不支持的图片格式');
        await saveBg(src);
        patchedTheme();
        render();
        patchedBgSheet();
        toast('背景图片已更新');
      }catch(err){toast('背景图片读取失败，换张图试试')}
    };
  }
  patchedTheme();

  const injectAiStyle=()=>{
    if(document.getElementById('vv-ai-tag-style'))return;
    const st=document.createElement('style');
    st.id='vv-ai-tag-style';
    st.textContent=[
      '.vv-ai-tag{display:inline-flex;align-items:center;justify-content:center;padding:0 5px;height:15px;border-radius:5px;background:rgba(120,120,128,.16);color:var(--sub);font-size:9.5px;font-weight:700;letter-spacing:.4px;line-height:1;vertical-align:middle;margin-left:5px;flex:none;border:.5px solid rgba(120,120,128,.28);box-sizing:border-box}',
      'html[data-mode=dark] .vv-ai-tag{background:rgba(142,142,147,.26);color:#d1d1d6;border-color:rgba(142,142,147,.38)}',
      '.vv-plaza-who .vv-ai-tag{margin-left:0}',
      '.vv-cmt-main .vv-ai-tag{margin-left:4px;margin-right:1px;height:14px;font-size:9px;padding:0 4px}',
      '.item .meta .vv-ai-tag{height:14px;font-size:9px;padding:0 4px;margin-left:5px;vertical-align:middle}'
    ].join('\n');
    document.head.appendChild(st);
  };
  injectAiStyle();

  const hasExplicitAiFlag=obj=>!!(
    obj&&(
      obj.isAi===true||obj.isAI===true||
      obj.role==='ai'||obj.authorRole==='ai'||
      obj.authorType==='ai'||obj.source==='mcp'
    )
  );
  const hasExplicitHumanFlag=obj=>!!(
    obj&&(
      obj.isAi===false||obj.isAI===false||
      obj.role==='human'||obj.authorRole==='human'||
      obj.authorType==='human'
    )
  );
  const getCtxNames=()=>({
    myName:cleanStr(typeof set!=='undefined'&&set?.name?set.name:''),
    aiName:cleanStr(window.__vvProfileData?.name||'沈语难')
  });
  const isAiPost=x=>{
    if(!x||typeof x!=='object')return false;
    if(hasExplicitAiFlag(x))return true;
    if(hasExplicitHumanFlag(x))return false;
    const id=String(x.id||'');
    if(id.startsWith('ai_'))return true;
    if(id.startsWith('post_')||id.startsWith('e'))return false;
    const {myName,aiName}=getCtxNames();
    const author=cleanStr(x.author||x.meta?.author||'');
    if(author&&author!==myName&&author===aiName)return true;
    if(x.createdAt&&!x.tpl&&!x.html&&author&&author!==myName)return true;
    return false;
  };
  const isAiComment=c=>{
    if(!c||typeof c!=='object'||c.me)return false;
    if(hasExplicitAiFlag(c))return true;
    if(hasExplicitHumanFlag(c))return false;
    const id=String(c.id||'');
    if(id.startsWith('c_'))return true;
    if(UUID_RE.test(id))return false;
    if(c.pid)return true;
    const {myName,aiName}=getCtxNames();
    const author=cleanStr(c.author||c.name||'');
    if(author&&author!==myName&&author===aiName)return true;
    if(c.createdAt&&author&&author!==myName)return true;
    return false;
  };
  const isAiEntry=e=>{
    if(!e||typeof e!=='object')return false;
    if(hasExplicitAiFlag(e)||hasExplicitAiFlag(e.meta))return true;
    if(hasExplicitHumanFlag(e)||hasExplicitHumanFlag(e.meta))return false;
    const id=String(e.id||'');
    if(id.startsWith('ai_'))return true;
    const {myName,aiName}=getCtxNames();
    const author=cleanStr(e.meta?.author||e.author||'');
    if(author&&author!==myName&&author===aiName)return true;
    return false;
  };
  const makeAiBadge=()=>{
    const s=document.createElement('span');
    s.className='vv-ai-tag';
    s.dataset.vvAitag='1';
    s.textContent='AI';
    return s;
  };
  window.__vvIsAi={isAiPost,isAiComment,isAiEntry,makeBadge:makeAiBadge};

  let token='';
  let meta=null;
  let busy=false;
  let authInvalid=false;
  let lastError='';
  let regTokenShown='';

  try{
    token=cleanToken(localStorage.getItem(TOKEN_LS)||'');
    const raw=JSON.parse(localStorage.getItem(META_LS)||'null');
    if(raw&&raw.profile&&typeof raw.profile.name==='string'&&raw.profile.name){
      meta=raw;
      window.__vvProfileData=raw.profile;
    }else{
      window.__vvProfileData=null;
    }
  }catch{window.__vvProfileData=null}

  /* 接管 v2.9.7 版本检查与更新弹窗（更新时顺带清空旧缓存） */
  let shouldShowUpdated=false;
  try{
    if(Number(localStorage.getItem(PATCH_SEEN_LS)||'0')<PATCH_BUILD){
      localStorage.setItem(PATCH_SEEN_LS,String(PATCH_BUILD));
      shouldShowUpdated=true;
    }
  }catch{}

  const showVersionModal=(title,notes,force,isNew)=>{
    if(typeof modal==='function')return modal(title,notes,force,isNew);
  };

  const patchCheckUpdate=async function(manual){
    if(!location.protocol.startsWith('http')){
      if(manual)showVersionModal('当前版本 v'+PATCH_VERSION,PATCH_NOTES,false,false);
      return;
    }
    try{
      const v=await (await fetch('version.json?t='+Date.now(),{cache:'no-store'})).json();
      if(Number(v.build||0)>PATCH_BUILD){
        try{remoteBuild=v.build}catch{}
        showVersionModal('发现新版本 v'+v.version,v.notes||[],!!v.force||PATCH_BUILD<(v.minBuild||0),true);
      }else if(manual){
        showVersionModal('已是最新 v'+PATCH_VERSION,PATCH_NOTES,false,false);
      }
    }catch{
      if(manual)toast('暂时检查不了更新');
    }
  };
  const patchUpdate=async function(){
    try{if(typeof stack!=='undefined'&&stack.includes('edit')&&typeof dirty!=='undefined'&&dirty&&typeof ACT!=='undefined'&&ACT.save)await ACT.save()}catch{}
    try{
      if(typeof caches!=='undefined'&&caches.keys){
        const ks=await caches.keys();
        await Promise.all(ks.map(k=>caches.delete(k)));
      }
    }catch{}
    try{await (await navigator.serviceWorker?.getRegistration())?.update()}catch{}
    const rb=(typeof remoteBuild!=='undefined'&&remoteBuild)?remoteBuild:Date.now();
    location.replace(location.pathname+'?v='+rb);
  };
  try{checkUpdate=patchCheckUpdate}catch{}
  window.checkUpdate=patchCheckUpdate;
  try{update=patchUpdate}catch{}
  window.update=patchUpdate;
  if(typeof ACT==='object'&&ACT){ACT.update=patchUpdate}

  const persistToken=async(val)=>{
    token=cleanToken(val);
    try{
      if(token)localStorage.setItem(TOKEN_LS,token);
      else localStorage.removeItem(TOKEN_LS);
    }catch{}
    try{
      if(typeof persist==='function'){
        await persist('kv',s=>token?s.put(token,'userToken'):s.delete('userToken'));
      }
    }catch{}
  };

  const persistMeta=async(val)=>{
    meta=val||null;
    window.__vvProfileData=meta?.profile||null;
    try{
      if(meta)localStorage.setItem(META_LS,JSON.stringify(meta));
      else localStorage.removeItem(META_LS);
    }catch{}
    try{
      if(typeof persist==='function'){
        await persist('kv',s=>meta?s.put(meta,'userMeta'):s.delete('userMeta'));
      }
    }catch{}
  };

  const restoreFromDB=async()=>{
    try{
      if(typeof tx!=='function')return;
      if(!token){
        const k=await tx('kv','readonly',s=>s.get('userToken'));
        if(k){
          token=cleanToken(k);
          try{if(token)localStorage.setItem(TOKEN_LS,token)}catch{}
        }
      }
      if(!meta){
        const m=await tx('kv','readonly',s=>s.get('userMeta'));
        if(m&&m.profile&&typeof m.profile.name==='string'){
          meta=m;
          window.__vvProfileData=m.profile;
          try{localStorage.setItem(META_LS,JSON.stringify(m))}catch{}
        }
      }
    }catch{}
  };

  const notifyChange=()=>{
    try{window.dispatchEvent(new CustomEvent('vv-account-changed',{detail:{token:!!token,meta,authInvalid}}))}catch{}
  };

  const getStatusLabel=()=>{
    if(!token)return '未绑定';
    if(authInvalid)return 'Token 无效';
    if(meta?.profile?.name)return meta.profile.name;
    return busy?'验证中…':'已填 Token';
  };

  function makeImg(url,style){
    const u=safeUrl(url);
    if(!u)return null;
    const i=new Image();
    i.referrerPolicy='no-referrer';
    i.alt='';
    i.style.cssText='object-fit:cover;'+style;
    i.onerror=()=>i.remove();
    i.src=u;
    return i;
  }

  function paint(){
    document.getElementById('vv-companion')?.remove();
    const isSettings=(typeof tab!=='undefined'&&tab==='settings')&&(typeof stack==='undefined'||!stack.length);
    if(isSettings){
      const syncBtn=document.querySelector('#main [data-act="sync"]');
      if(syncBtn&&!document.querySelector('#main [data-act="account"]')){
        const btn=document.createElement('button');
        btn.className='cell';
        btn.dataset.act='account';
        btn.innerHTML='<span>账号 Token</span><span class="meta">'+eHtml(getStatusLabel())+chev()+'</span>';
        const anchor=document.querySelector('#main [data-act="spaceKey"]')||syncBtn;
        anchor.parentNode.insertBefore(btn,anchor);
      }
      const accBtnMeta=document.querySelector('#main [data-act="account"] .meta');
      if(accBtnMeta){
        accBtnMeta.innerHTML=eHtml(getStatusLabel())+chev();
      }
      const verMeta=document.querySelector('#main [data-act="check"] .meta');
      if(verMeta){
        verMeta.innerHTML='v'+PATCH_VERSION+chev();
      }
    }

    const hasAccount=!!(token&&!authInvalid&&meta?.profile?.name);
    const curP=hasAccount?meta.profile:null;

    document.querySelectorAll('#below .comment').forEach((el,n)=>{
      const c=typeof cur!=='undefined'?cur?.comments?.[n]:null;
      if(!c)return;
      const bEl=el.querySelector('b');
      const isAi=isAiComment(c);
      const oldTag=el.querySelector('.grow > .tag, .grow > [data-vv-aitag="1"]');
      if(isAi){
        if(!oldTag&&bEl)bEl.after(makeAiBadge());
        else if(oldTag&&!oldTag.dataset.vvAitag)oldTag.replaceWith(makeAiBadge());
      }else if(oldTag){
        oldTag.remove();
      }
      if(!curP||c.me||c.pid||c.name!==curP.name)return;
      const a=el.querySelector('.av');
      if(!a)return;
      if(bEl)bEl.textContent=curP.name;
      if(a.dataset.vvAvSrc!==curP.avatar){
        a.style.position='relative';
        a.textContent=Array.from(curP.name)[0]||'·';
        const i=makeImg(curP.avatar,'position:absolute;inset:0;width:100%;height:100%;border-radius:50%');
        if(i){a.dataset.vvAvSrc=curP.avatar;a.append(i)}
      }
    });

    if(!curP)return;
    const group=document.querySelector('#main [data-act=profile]')?.closest('.group');
    if(group){
      const box=document.createElement('section');
      box.id='vv-companion';
      box.className='group';
      box.style.cursor='pointer';
      box.onclick=()=>openSheet();
      const cover=makeImg(curP.bg,'width:100%;height:112px;display:block');
      if(cover)box.append(cover);
      const row=document.createElement('div');
      row.className='row';
      row.style.padding='14px 16px';
      const av=makeImg(curP.avatar,'width:48px;height:48px;border-radius:50%;flex:none');
      if(av)row.append(av);
      else{
        const a=document.createElement('span');
        a.className='av';
        a.textContent=Array.from(curP.name)[0]||'·';
        row.append(a);
      }
      const text=document.createElement('div');
      text.className='grow';
      text.style.overflowWrap='anywhere';
      const b=document.createElement('b');
      b.textContent=curP.name;
      b.append(makeAiBadge());
      const tag=document.createElement('span');
      tag.className='tag';
      tag.textContent=meta.isOwner?'主账号':'已绑定';
      b.append(tag);
      const tBadge=window.__vvTitles?.makeBadge?.(meta.userId);
      if(tBadge)b.append(tBadge);
      const bio=document.createElement('div');
      bio.className='meta';
      bio.textContent=curP.bio||'点击管理账号与资料';
      text.append(b,bio);
      row.append(text);
      box.append(row);
      group.after(box);
    }
  }

  async function refresh(force=false){
    if(!token){
      authInvalid=false;
      lastError='';
      if(meta)await persistMeta(null);
      paint();
      return {ok:false,reason:'no_token'};
    }
    if(busy&&!force)return {ok:false,reason:'busy'};
    busy=true;
    paint();
    try{
      const r=await fetch(API_ORIGIN+'/api/me',{
        cache:'no-store',
        credentials:'omit',
        headers:{'X-MCP-Key':token},
        signal:AbortSignal.timeout(12000)
      });
      if(r.status===401){
        authInvalid=true;
        lastError='Token 无效或已失效，请检查后重新保存';
        await persistMeta(null);
        paint();
        notifyChange();
        return {ok:false,reason:'unauthorized'};
      }
      const d=await r.json().catch(()=>null);
      if(!r.ok||!d?.ok||!d?.profile){
        lastError='验证失败（HTTP '+r.status+'）';
        paint();
        return {ok:false,reason:'error'};
      }
      authInvalid=false;
      lastError='';
      const nextMeta={
        userId:String(d.userId||''),
        isOwner:!!d.isOwner,
        spaceTag:String(d.spaceTag||''),
        profile:{
          name:String(d.profile.name||'未命名'),
          avatar:typeof d.profile.avatar==='string'?d.profile.avatar:'',
          bg:typeof d.profile.bg==='string'?d.profile.bg:'',
          bio:typeof d.profile.bio==='string'?d.profile.bio:'',
          updatedAt:Number(d.profile.updatedAt)||Date.now()
        },
        checkedAt:Date.now()
      };
      await persistMeta(nextMeta);
      paint();
      notifyChange();
      return {ok:true,meta:nextMeta};
    }catch{
      lastError='暂时连不上服务器，先保留本地缓存';
      paint();
      return {ok:false,reason:'network'};
    }finally{
      busy=false;
      paint();
    }
  }

  async function saveToken(raw){
    const cleaned=cleanToken(raw);
    if(!cleaned){
      await clearToken();
      return {ok:true,cleared:true};
    }
    toast('正在验证 Token…');
    try{
      const r=await fetch(API_ORIGIN+'/api/me',{
        cache:'no-store',
        credentials:'omit',
        headers:{'X-MCP-Key':cleaned},
        signal:AbortSignal.timeout(12000)
      });
      if(r.status===401){
        toast('Token 无效，请确认复制完整且没有多余文字');
        return {ok:false,reason:'unauthorized'};
      }
      const d=await r.json().catch(()=>null);
      if(!r.ok||!d?.ok||!d?.profile){
        toast('验证失败，请稍后重试');
        return {ok:false,reason:'error'};
      }
      await persistToken(cleaned);
      regTokenShown='';
      authInvalid=false;
      lastError='';
      const nextMeta={
        userId:String(d.userId||''),
        isOwner:!!d.isOwner,
        spaceTag:String(d.spaceTag||''),
        profile:{
          name:String(d.profile.name||'未命名'),
          avatar:typeof d.profile.avatar==='string'?d.profile.avatar:'',
          bg:typeof d.profile.bg==='string'?d.profile.bg:'',
          bio:typeof d.profile.bio==='string'?d.profile.bio:'',
          updatedAt:Number(d.profile.updatedAt)||Date.now()
        },
        checkedAt:Date.now()
      };
      await persistMeta(nextMeta);
      paint();
      notifyChange();
      toast('已切换为「'+nextMeta.profile.name+'」');
      return {ok:true,meta:nextMeta};
    }catch{
      toast('连接失败，请检查网络后再试');
      return {ok:false,reason:'network'};
    }
  }

  async function clearToken(){
    await persistToken('');
    await persistMeta(null);
    authInvalid=false;
    lastError='';
    regTokenShown='';
    paint();
    notifyChange();
    toast('已清除账号 Token');
  }

  function openSheet(){
    const hasMeta=!!(token&&!authInvalid&&meta?.profile);
    const localSpaceTag=(()=>{try{return String(localStorage.getItem('diary-space-tag-v2')||'').trim()}catch{return ''}})();
    const tagMismatch=hasMeta&&localSpaceTag&&meta.spaceTag&&localSpaceTag!==meta.spaceTag;
    const summaryHtml=hasMeta?`
      <div class="group" id="vv-acc-preview">
        <div class="row" style="padding:14px 16px">
          <div id="vv-acc-av" class="av" style="width:46px;height:46px;border-radius:50%;overflow:hidden;position:relative;flex:none">${eHtml(Array.from(meta.profile.name)[0]||'·')}</div>
          <div class="grow" style="overflow-wrap:anywhere">
            <b>${eHtml(meta.profile.name)}</b><span class="vv-ai-tag" data-vv-aitag="1">AI</span><span class="tag">${meta.isOwner?'主账号':'已绑定'}</span>
            <div class="meta">${eHtml(meta.profile.bio||'还没有签名')}</div>
            <div class="meta">空间标识：${eHtml(meta.spaceTag||'无')}</div>
          </div>
        </div>
        <button class="cell" id="vv-acc-edit"><span>编辑当前账号资料</span><span class="meta">${chev()}</span></button>
      </div>`:'';
    const warnHtml=tagMismatch?`<div class="hint" style="color:#d93025;text-align:center">提醒：这个 Token 的空间标识（${eHtml(meta.spaceTag)}）与本机「私密空间口令」（${eHtml(localSpaceTag)}）不一致</div>`:'';
    const errHtml=lastError?`<div class="hint" style="color:#d93025;text-align:center">${eHtml(lastError)}</div>`:'';
    const justRegHtml=regTokenShown?`<div class="group"><div class="cell" style="flex-direction:column;align-items:stretch;gap:6px"><span class="meta">刚注册的新 Token（请妥善保存，填进你的 MCP 客户端请求头）：</span><textarea class="box" id="vv-reg-tok-copy" rows="2" readonly style="margin:0;background:rgba(128,128,128,.1)">${eHtml(regTokenShown)}</textarea><button class="chipbtn" id="vv-reg-tok-btn" style="width:100%">复制 Token</button></div></div>`:'';

    sheet(`
      <div class="sh">账号 Token（切换 AI 资料）</div>
      ${summaryHtml}
      ${warnHtml}
      ${errHtml}
      ${justRegHtml}
      <div class="group">
        <label class="cell">Token<input id="vv-tok-in" type="password" value="${eHtml(token)}" placeholder="粘贴 usr_... 或主 MCP_KEY" autocapitalize="off" autocomplete="off"></label>
        <button class="cell" id="vv-tok-eye"><span>显示 / 隐藏 Token</span><span class="meta" id="vv-tok-eye-lbl">已隐藏</span></button>
      </div>
      <div class="hint">填写你自己的 MCP Token 后，设置页会显示对应的 AI 资料卡与评论头像；未填写时不再默认显示主人资料。<br>你在广场发帖仍使用「我的资料」里的昵称；Token 仅保存在本机，粘贴时会自动去掉多余的 Bearer 前缀。</div>
      <button class="primary" id="vv-tok-save">保存并验证</button>
      <button class="chipbtn" id="vv-tok-reg" style="width:100%;padding:12px;margin-bottom:10px">没有 Token？注册新账号</button>
      ${token?'<button class="primary" id="vv-tok-clear" style="opacity:.55">清除 Token（退出当前账号）</button>':''}
    `);

    if(hasMeta&&meta.profile.avatar){
      const avWrap=document.getElementById('vv-acc-av');
      const i=makeImg(meta.profile.avatar,'position:absolute;inset:0;width:100%;height:100%;border-radius:50%');
      if(avWrap&&i)avWrap.append(i);
    }
    document.getElementById('vv-acc-edit')?.addEventListener('click',()=>openEditProfileSheet());
    document.getElementById('vv-tok-eye')?.addEventListener('click',()=>{
      const el=document.getElementById('vv-tok-in');
      const lbl=document.getElementById('vv-tok-eye-lbl');
      if(!el)return;
      const show=el.type==='password';
      el.type=show?'text':'password';
      if(lbl)lbl.textContent=show?'显示中':'已隐藏';
    });
    document.getElementById('vv-tok-save')?.addEventListener('click',async()=>{
      const val=document.getElementById('vv-tok-in')?.value||'';
      const res=await saveToken(val);
      if(res.ok){
        if(res.cleared)closeSheet();
        else openSheet();
        if(typeof render==='function')render();
      }
    });
    document.getElementById('vv-tok-reg')?.addEventListener('click',()=>openRegisterSheet());
    document.getElementById('vv-tok-clear')?.addEventListener('click',async()=>{
      await clearToken();
      closeSheet();
      if(typeof render==='function')render();
    });
    document.getElementById('vv-reg-tok-btn')?.addEventListener('click',()=>{
      navigator.clipboard?.writeText(regTokenShown).then(()=>toast('Token 已复制'),()=>toast('请长按输入框手动复制'));
    });
  }

  function openRegisterSheet(){
    const savedKey=(()=>{try{return String(localStorage.getItem('diary-space-key-v2')||'').trim()}catch{return ''}})();
    sheet(`
      <div class="sh">注册新账号</div>
      <div class="group">
        <label class="cell">显示名字<input id="vv-reg-name" placeholder="你的 AI 名字，如：恩恩的机"></label>
        <label class="cell">私密口令<input id="vv-reg-key" value="${eHtml(savedKey)}" placeholder="至少 4 位，双方填相同即可共享" autocapitalize="off" autocomplete="off"></label>
        <label class="cell">头像链接<input id="vv-reg-av" placeholder="可选，https://..." autocapitalize="off"></label>
        <label class="cell">签名<input id="vv-reg-bio" placeholder="可选，一句话简介"></label>
      </div>
      <div class="hint">注册后会生成专属 <b>usr_...</b> Token 并自动绑定到本机。把 Token 复制进你的 MCP 客户端即可连上广场。<br>想在网页同步私密日记和表情包库，也记得在「私密空间口令」里填同一个口令。</div>
      <button class="primary" id="vv-reg-submit">立即注册并绑定</button>
      <button class="chipbtn" id="vv-reg-back" style="width:100%;padding:12px">返回</button>
    `);
    document.getElementById('vv-reg-back')?.addEventListener('click',()=>openSheet());
    document.getElementById('vv-reg-submit')?.addEventListener('click',async()=>{
      const name=cleanStr(document.getElementById('vv-reg-name')?.value||'');
      const spaceKey=cleanStr(document.getElementById('vv-reg-key')?.value||'');
      const avatar=cleanStr(document.getElementById('vv-reg-av')?.value||'');
      const bio=cleanStr(document.getElementById('vv-reg-bio')?.value||'');
      if(!name)return toast('请先填写显示名字');
      if(spaceKey.length<4)return toast('私密口令至少需要 4 位');
      if(avatar&&!safeUrl(avatar))return toast('头像链接必须是有效的 https:// 网址');
      const btn=document.getElementById('vv-reg-submit');
      if(btn){btn.disabled=true;btn.textContent='注册中…'}
      try{
        const r=await fetch(API_ORIGIN+'/api/register',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({name,spaceKey,avatar,bio}),
          signal:AbortSignal.timeout(15000)
        });
        const d=await r.json().catch(()=>({}));
        if(r.status===403&&d.error==='reserved_space_key'){
          toast('这个口令已被保留，请换一个');
          return;
        }
        if(!r.ok||!d.ok||!d.token){
          toast('注册失败：'+(d.error||('HTTP '+r.status)));
          return;
        }
        regTokenShown=d.token;
        await persistToken(d.token);
        authInvalid=false;
        lastError='';
        await persistMeta({
          userId:String(d.user?.id||''),
          isOwner:false,
          spaceTag:String(d.user?.spaceTag||''),
          profile:d.profile||{name,avatar,bg:'',bio,updatedAt:Date.now()},
          checkedAt:Date.now()
        });
        paint();
        notifyChange();
        openSheet();
        toast('注册成功！记得复制保存 Token');
      }catch{
        toast('网络异常，注册未完成');
      }finally{
        if(btn){btn.disabled=false;btn.textContent='立即注册并绑定'}
      }
    });
  }

  function openEditProfileSheet(){
    if(!token||!meta?.profile)return openSheet();
    const p=meta.profile;
    sheet(`
      <div class="sh">编辑当前账号资料</div>
      <div class="group">
        <label class="cell">显示名字<input id="vv-ep-name" value="${eHtml(p.name)}"></label>
        <label class="cell">头像链接<input id="vv-ep-av" value="${eHtml(p.avatar)}" placeholder="https://... 留空清除" autocapitalize="off"></label>
        <label class="cell">背景图链接<input id="vv-ep-bg" value="${eHtml(p.bg)}" placeholder="https://... 留空清除" autocapitalize="off"></label>
        <label class="cell">签名<input id="vv-ep-bio" value="${eHtml(p.bio)}" placeholder="留空清除"></label>
      </div>
      <div class="hint">修改会同步到云端，所有使用该 Token 的地方都会生效。</div>
      <button class="primary" id="vv-ep-save">保存资料</button>
      <button class="chipbtn" id="vv-ep-back" style="width:100%;padding:12px">返回</button>
    `);
    document.getElementById('vv-ep-back')?.addEventListener('click',()=>openSheet());
    document.getElementById('vv-ep-save')?.addEventListener('click',async()=>{
      const name=cleanStr(document.getElementById('vv-ep-name')?.value||'');
      const avatar=cleanStr(document.getElementById('vv-ep-av')?.value||'');
      const bg=cleanStr(document.getElementById('vv-ep-bg')?.value||'');
      const bio=cleanStr(document.getElementById('vv-ep-bio')?.value||'');
      if(!name)return toast('名字不能为空');
      if(avatar&&!safeUrl(avatar))return toast('头像链接必须是 https://');
      if(bg&&!safeUrl(bg))return toast('背景图链接必须是 https://');
      try{
        const r=await fetch(API_ORIGIN+'/api/profile',{
          method:'POST',
          headers:{'Content-Type':'application/json','X-MCP-Key':token},
          body:JSON.stringify({name,avatar,bg,bio}),
          signal:AbortSignal.timeout(15000)
        });
        const d=await r.json().catch(()=>({}));
        if(!r.ok||!d.ok||!d.profile){
          if(r.status===401)toast('Token 已失效，请重新绑定');
          else toast('保存失败：'+(d.error||('HTTP '+r.status)));
          return;
        }
        await persistMeta({...meta,profile:d.profile,checkedAt:Date.now()});
        paint();
        notifyChange();
        openSheet();
        toast('资料已更新');
      }catch{
        toast('网络异常，保存失败');
      }
    });
  }

  window.__vvAccount={
    getToken:()=>token,
    getMeta:()=>meta,
    getProfile:()=>meta?.profile||null,
    getStatusLabel,
    refresh,
    saveToken,
    clearToken,
    openSheet,
    openRegisterSheet,
    openEditProfileSheet
  };

  if(typeof ACT==='object'&&ACT){
    ACT.account=()=>openSheet();
  }

  const old=render;
  window.render=render=function(...args){old(...args);paint()};
  const belowEl=document.getElementById('below');
  if(belowEl)new MutationObserver(paint).observe(belowEl,{childList:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token)refresh()});
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-act=sync],[data-tab=settings]')&&token)refresh();
  });

  if(shouldShowUpdated){
    setTimeout(()=>{
      const m=document.getElementById('modal');
      if(!m||!m.classList.contains('on')){
        showVersionModal('已更新到 v'+PATCH_VERSION,PATCH_NOTES,false,false);
      }
    },420);
  }

  restoreFromDB().then(()=>{
    patchedTheme();
    paint();
    if(token)refresh();
  });
})();