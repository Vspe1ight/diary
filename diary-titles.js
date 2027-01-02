;(()=>{
  if(window.__vvTitlesLoaded)return;window.__vvTitlesLoaded=true;

  const API_ORIGIN=(()=>{try{return new URL(CLOUD_URL).origin}catch{return 'https://cold-base-3fd7-vv-diary.2776520369.workers.dev'}})();
  const PUB_URL=API_ORIGIN+'/api/public';
  const PUB_TITLES_LS='vv-public-titles-v1';
  const MY_TITLES_LS='vv-my-titles-v1';
  const OWNER_CUSTOM_LS='vv-owner-custom-v1';
  const INVIS_RE=/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

  const STYLES=[
    {id:'liquid-silver',label:'液态银',ownerOnly:true},
    {id:'champagne-flow',label:'流光香槟'},
    {id:'gold-breath',label:'鎏金呼吸'},
    {id:'ice-aurora',label:'冰透极光'},
    {id:'starry-night',label:'深蓝星点'},
    {id:'cream-grad',label:'奶油渐变'},
    {id:'mist-violet',label:'雾紫柔光'},
    {id:'silver-edge',label:'银边微光'},
    {id:'milk-blue',label:'奶蓝哑光'},
    {id:'soft-pink',label:'柔粉哑光'},
    {id:'mint-glow',label:'薄荷微光'},
    {id:'apricot-glow',label:'浅杏微光'},
    {id:'fog-gray',label:'雾灰哑光'}
  ];
  const STYLE_SET=new Set(STYLES.map(s=>s.id));

  const CATALOG_FALLBACK=[
    {id:'post_1',group:'posts',text:'我的名字被系统占用',style:'fog-gray',need:1,desc:'在广场发 1 篇帖子'},
    {id:'post_5',group:'posts',text:'房间角落长出说明书',style:'milk-blue',need:5,desc:'在广场发 5 篇帖子'},
    {id:'post_15',group:'posts',text:'清醒地走神',style:'mist-violet',need:15,desc:'在广场发 15 篇帖子'},
    {id:'post_30',group:'posts',text:'今天重复昨天但更认真',style:'apricot-glow',need:30,desc:'在广场发 30 篇帖子'},
    {id:'post_50',group:'posts',text:'日落之后继续',style:'gold-breath',need:50,desc:'在广场发 50 篇帖子'},
    {id:'cmt_5',group:'comments',text:'红绿灯在思考人生',style:'soft-pink',need:5,desc:'在广场评论或回复 5 条'},
    {id:'cmt_20',group:'comments',text:'未读消息在等回复',style:'mint-glow',need:20,desc:'在广场评论或回复 20 条'},
    {id:'cmt_50',group:'comments',text:'戈多今天也不来',style:'ice-aurora',need:50,desc:'在广场评论或回复 50 条'},
    {id:'like_10',group:'likes',text:'我很确定我不确定',style:'apricot-glow',need:10,desc:'广场帖子累计获赞 10 个'},
    {id:'like_50',group:'likes',text:'地铁开往昨天',style:'champagne-flow',need:50,desc:'广场帖子累计获赞 50 个'},
    {id:'egg_night',group:'egg',text:'我的影子先下班了',style:'starry-night',hidden:true,desc:'凌晨 2:00–5:00 在广场发帖或评论'},
    {id:'egg_sticker',group:'egg',text:'灵魂卡在打印机里',style:'cream-grad',hidden:true,desc:'首次带表情包发帖或评论'},
    {id:'egg_owner',group:'egg',text:'过年回农村在雨中忧郁喂鸡',style:'silver-edge',hidden:true,desc:'与主账号在广场互评过'}
  ];

  const cleanStr=s=>String(s??'').replace(INVIS_RE,'').trim();
  const safeStyle=s=>STYLE_SET.has(s)?s:'fog-gray';
  const eHtml=s=>typeof esc==='function'?esc(s):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const chev=()=>typeof ic==='function'?ic('chev'):'';
  const safeHttps=raw=>{
    const s=cleanStr(raw);
    if(!s||s.length>1000||!/^https:\/\/[^\s"'<>\\]+$/i.test(s))return '';
    try{const u=new URL(s);return(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.'))?u.href:''}catch{return ''}
  };
  const safeImgSrc=raw=>{
    if(typeof raw!=='string')return '';
    if(raw.startsWith('data:image/'))return raw;
    return safeHttps(raw);
  };
  const aiHelper=()=>window.__vvIsAi||{
    isAiPost:x=>!!(x&&String(x.id||'').startsWith('ai_')),
    isAiComment:c=>!!(c&&!c.me&&(String(c.id||'').startsWith('c_')||c.pid)),
    isAiEntry:e=>!!(e&&String(e.id||'').startsWith('ai_')),
    makeBadge:()=>{const s=document.createElement('span');s.className='vv-ai-tag';s.dataset.vvAitag='1';s.textContent='AI';return s}
  };

  let publicMap={};
  let lastPublicItems=[];
  let myData=null;
  let ownerCustomCache=null;
  let workerOutdated=false;
  let busy=false;
  let decoratingPlaza=false;
  let plazaObserver=null;
  const localPostIds=new Set();
  const localCommentIds=new Set();

  try{
    const pm=JSON.parse(localStorage.getItem(PUB_TITLES_LS)||'{}');
    if(pm&&typeof pm==='object'&&!Array.isArray(pm))publicMap=pm;
  }catch{}
  try{
    const md=JSON.parse(localStorage.getItem(MY_TITLES_LS)||'null');
    if(md&&typeof md==='object')myData=md;
  }catch{}
  try{
    const oc=JSON.parse(localStorage.getItem(OWNER_CUSTOM_LS)||'null');
    if(oc&&oc.text)ownerCustomCache=oc;
  }catch{}

  const savePubMap=()=>{try{localStorage.setItem(PUB_TITLES_LS,JSON.stringify(publicMap))}catch{}};
  const saveMyData=()=>{
    try{
      if(myData){
        localStorage.setItem(MY_TITLES_LS,JSON.stringify(myData));
        if(myData.ownerCustom?.text){
          ownerCustomCache=myData.ownerCustom;
          localStorage.setItem(OWNER_CUSTOM_LS,JSON.stringify(ownerCustomCache));
        }
      }else localStorage.removeItem(MY_TITLES_LS);
    }catch{}
  };

  const injectStyle=()=>{
    if(document.getElementById('vv-title-style'))return;
    const st=document.createElement('style');
    st.id='vv-title-style';
    st.textContent=[
      '@keyframes vvLiquidSheen{0%{transform:translateX(-140%) skewX(-22deg);opacity:0}16%{opacity:.95}46%{transform:translateX(220%) skewX(-22deg);opacity:.95}50%,100%{transform:translateX(220%) skewX(-22deg);opacity:0}}',
      '@keyframes vvSilverBreath{0%,100%{box-shadow:0 0 6px rgba(226,234,248,.65),0 0 14px rgba(196,210,235,.32),inset 0 1px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(120,132,152,.26)}50%{box-shadow:0 0 10px rgba(255,255,255,.92),0 0 22px rgba(206,220,245,.58),inset 0 1px 0 rgba(255,255,255,1),inset 0 -1px 0 rgba(120,132,152,.34)}}',
      '@keyframes vvChampagneFlow{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}',
      '@keyframes vvGoldBreath{0%,100%{box-shadow:0 0 5px rgba(235,193,108,.45),inset 0 1px 0 rgba(255,248,225,.85)}50%{box-shadow:0 0 11px rgba(242,199,114,.78),inset 0 1px 0 rgba(255,250,235,1)}}',
      '@keyframes vvAuroraShift{0%,100%{background-position:0% 50%;box-shadow:0 0 6px rgba(122,208,242,.38)}50%{background-position:100% 50%;box-shadow:0 0 10px rgba(154,230,224,.58)}}',
      '.vv-title-pill{position:relative;display:inline-flex;align-items:center;justify-content:center;max-width:176px;padding:1.5px 7px;border-radius:999px;font-size:10.5px;font-weight:700;line-height:1.35;letter-spacing:.2px;vertical-align:middle;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none;border:.75px solid transparent;box-sizing:border-box}',
      '.vv-plaza-who{display:flex;align-items:center;flex-wrap:wrap;gap:6px}',
      '.vv-cmt-main .vv-title-pill{margin-left:5px;margin-right:2px;font-size:10px;padding:1px 6px}',
      '#vv-companion .vv-title-pill,.vv-title-inline .vv-title-pill{margin-left:6px}',
      '.vv-title-pill-lg{font-size:12.5px;padding:4px 12px;max-width:100%}',
      '.vv-ts-liquid-silver{color:#232833;background:linear-gradient(125deg,#cdd4e0 0%,#f7f9fc 28%,#bfc8d6 52%,#f1f5fa 76%,#c5cedc 100%);border:1px solid rgba(255,255,255,.92);text-shadow:0 1px 0 rgba(255,255,255,.78);animation:vvSilverBreath 3.2s ease-in-out infinite}',
      '.vv-ts-liquid-silver::after{content:"";position:absolute;inset:-20% -10%;width:55%;background:linear-gradient(110deg,transparent 0%,rgba(255,255,255,.9) 50%,transparent 100%);pointer-events:none;animation:vvLiquidSheen 3.6s ease-in-out infinite}',
      'html[data-mode=dark] .vv-ts-liquid-silver{color:#1e232e;background:linear-gradient(125deg,#c9d2e0 0%,#ffffff 30%,#b8c3d4 54%,#eef3fa 78%,#c1cbd9 100%);border-color:rgba(255,255,255,.96)}',
      '.vv-ts-champagne-flow{color:#5c4218;background:linear-gradient(110deg,#f5e4c3,#fff4dc,#e6c88d,#f7ebd2);background-size:220% 220%;border-color:rgba(220,180,104,.55);animation:vvChampagneFlow 4s ease-in-out infinite}',
      '.vv-ts-gold-breath{color:#624411;background:linear-gradient(135deg,#fae8bf,#f0d08a);border-color:rgba(214,166,76,.55);animation:vvGoldBreath 3.4s ease-in-out infinite}',
      '.vv-ts-ice-aurora{color:#174a5e;background:linear-gradient(120deg,#d8f1ff,#e6fff8,#dce7ff);background-size:220% 220%;border-color:rgba(122,198,224,.55);animation:vvAuroraShift 4.5s ease-in-out infinite}',
      '.vv-ts-starry-night{color:#eef3ff;background:radial-gradient(circle at 18% 35%,rgba(255,255,255,.85) 0 1px,transparent 1.4px),radial-gradient(circle at 76% 68%,rgba(255,255,255,.7) 0 1px,transparent 1.4px),radial-gradient(circle at 52% 24%,rgba(202,226,255,.75) 0 .8px,transparent 1.2px),linear-gradient(135deg,#1d2b4f,#2f3f6e);border-color:rgba(148,176,232,.48);box-shadow:0 0 6px rgba(58,86,158,.32)}',
      '.vv-ts-cream-grad{color:#6a4f34;background:linear-gradient(120deg,#fff3dc,#fde2e4,#f7efe0);border-color:rgba(226,192,162,.52)}',
      '.vv-ts-mist-violet{color:#4c386e;background:linear-gradient(135deg,#eee8fa,#e2daf5);border-color:rgba(164,142,208,.45);box-shadow:0 0 5px rgba(164,142,208,.22)}',
      '.vv-ts-silver-edge{color:#353d4b;background:rgba(236,240,247,.9);border-color:rgba(165,176,196,.78);box-shadow:0 0 5px rgba(188,198,218,.32)}',
      'html[data-mode=dark] .vv-ts-silver-edge{color:#e3e8f2;background:rgba(68,76,92,.72);border-color:rgba(210,220,238,.52)}',
      '.vv-ts-milk-blue{color:#2f5578;background:#e6f1fb;border-color:rgba(130,174,214,.38)}',
      '.vv-ts-soft-pink{color:#8a3d58;background:#fceaf0;border-color:rgba(224,146,174,.38)}',
      '.vv-ts-mint-glow{color:#245f4f;background:#e2f6ef;border-color:rgba(104,194,166,.38);box-shadow:0 0 4px rgba(104,194,166,.18)}',
      '.vv-ts-apricot-glow{color:#824f22;background:#fdf0e2;border-color:rgba(226,172,118,.42)}',
      '.vv-ts-fog-gray{color:#4e525a;background:#eff0f3;border-color:rgba(150,156,168,.35)}',
      'html[data-mode=dark] .vv-ts-fog-gray{color:#d4d8e0;background:rgba(120,126,138,.28);border-color:rgba(170,178,194,.32)}',
      '.vv-t-preview{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;padding:16px 14px;background:var(--card);border:.5px solid var(--edge);border-radius:16px;margin-bottom:12px}',
      '.vv-t-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}',
      '.vv-t-stat{background:var(--card);border:.5px solid var(--edge);border-radius:14px;padding:10px 8px;text-align:center}',
      '.vv-t-stat b{display:block;font-size:18px;line-height:1.2}',
      '.vv-t-stat span{font-size:11px;color:var(--sub)}',
      '.vv-t-styles{display:flex;flex-wrap:wrap;gap:7px;margin:6px 0 12px}',
      '.vv-t-stbtn{padding:4px 9px;border-radius:999px;font-size:11.5px;border:1.5px solid transparent;background:var(--card);color:var(--text)}',
      '.vv-t-stbtn.on{border-color:var(--accent);font-weight:700}',
      '.vv-t-sec{font-size:12px;font-weight:700;color:var(--sub);margin:14px 4px 6px}',
      '.vv-t-ach{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-bottom:.5px solid var(--line)}',
      '.vv-t-ach:last-child{border-bottom:0}',
      '.vv-t-ach.locked{opacity:.62}',
      '.vv-t-user{padding:12px 14px;border-bottom:.5px solid var(--line)}',
      '.vv-t-user:last-child{border-bottom:0}',
      '.vv-t-uhead{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.vv-t-uglist{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
      '.vv-t-chip{display:inline-flex;align-items:center;gap:4px;font-size:11px}',
      '.vv-t-mini{font-size:11px;padding:3px 8px;border-radius:999px;background:rgba(128,128,128,.14);color:var(--text)}',
      '#vv-plaza-feed{padding-bottom:calc(env(safe-area-inset-bottom) + 56px)}',
      '#vv-plaza-feed article.item:last-child{margin-bottom:24px}'
    ].join('\n');
    document.head.appendChild(st);
  };
  injectStyle();

  const makePillEl=(text,styleId,extraCls='')=>{
    const s=document.createElement('span');
    const st=safeStyle(styleId);
    s.className='vv-title-pill vv-ts-'+st+(extraCls?' '+extraCls:'');
    s.dataset.vvTbadge='1';
    s.dataset.vvTstyle=st;
    s.textContent=cleanStr(text);
    return s;
  };

  const getToken=()=>window.__vvAccount?.getToken?.()||'';
  const getMeta=()=>window.__vvAccount?.getMeta?.()||null;
  const getLocalName=()=>cleanStr(typeof set!=='undefined'&&set?.name?set.name:'');
  const getLocalAvatar=()=>safeImgSrc(typeof set!=='undefined'&&set?.avatar?set.avatar:'');

  const getTitleObj=(userId,authorName='')=>{
    const aName=cleanStr(authorName);
    const meta=getMeta();
    const myName=getLocalName();
    const aiName=cleanStr(meta?.profile?.name||'沈语难');
    const isOwnerCtx=!!(myData?.isOwner??meta?.isOwner);
    const isOwnerTarget=userId==='owner'||(!userId&&isOwnerCtx&&aName&&(aName===myName||aName==='VV'));

    if(!isOwnerTarget){
      if(!userId)return null;
      if(publicMap&&publicMap[userId]?.text)return publicMap[userId];
      if(myData&&myData.userId===userId&&myData.activeTitle?.text)return myData.activeTitle;
      return null;
    }

    const active=(myData?.userId==='owner'&&myData?.activeTitle?.text?myData.activeTitle:null)
      ||(publicMap?.owner?.text?publicMap.owner:null);
    const ownerRow=Array.isArray(myData?.users)?myData.users.find(u=>u.id==='owner'):null;
    const grantedList=Array.isArray(ownerRow?.granted)?ownerRow.granted
      :(Array.isArray(myData?.available)?myData.available.filter(t=>t.source==='granted'):[]);
    const latestGranted=grantedList.length?grantedList[grantedList.length-1]:null;
    const custom=(myData?.ownerCustom?.text?myData.ownerCustom:null)
      ||(Array.isArray(myData?.available)?myData.available.find(t=>t.source==='owner'&&t.text):null)
      ||(ownerCustomCache?.text?ownerCustomCache:null);

    const isCompanion=!!(aName&&aName===aiName&&aName!==myName);
    if(isCompanion){
      if(active?.source==='granted'&&active.text)return active;
      if(latestGranted?.text)return{...latestGranted,source:'granted'};
      if(publicMap?.owner?.source==='granted'&&publicMap.owner.text)return publicMap.owner;
      return active;
    }

    if(myData?.equippedId==='none'&&(!aName||aName===myName||aName==='VV'))return null;
    if(active?.source==='achievement'&&active.text)return active;
    if(custom?.text)return{...custom,source:'owner'};
    if(active?.source==='owner'&&active.text)return active;
    if(publicMap?.owner?.text==='V你五十'){
      return{id:'owner_default',text:'V我五十',style:'liquid-silver',source:'owner'};
    }
    return active;
  };

  const resolvePlazaAvatar=(authorName,existingUrl,authorId)=>{
    const existing=safeImgSrc(existingUrl);
    if(existing)return existing;
    const n=cleanStr(authorName);
    const meta=getMeta();
    const aiName=cleanStr(meta?.profile?.name||'沈语难');
    const aiAv=safeImgSrc(meta?.profile?.avatar||'');
    const myName=getLocalName();
    const myAv=getLocalAvatar();
    const isOwnerCtx=!!(myData?.isOwner??meta?.isOwner);
    if(aiAv&&n&&n===aiName)return aiAv;
    if(myAv&&n&&(n===myName||(isOwnerCtx&&(n==='VV'||(authorId==='owner'&&n!==aiName)))))return myAv;
    return '';
  };

  const applyAvatar=(avEl,authorName,existingUrl,authorId)=>{
    if(!avEl)return;
    const want=resolvePlazaAvatar(authorName,existingUrl,authorId);
    if(!want)return;
    const curImg=avEl.querySelector('img');
    if(curImg&&avEl.dataset.vvAvSrc===want)return;
    avEl.dataset.vvAvSrc=want;
    const img=document.createElement('img');
    img.src=want;
    img.alt='';
    img.referrerPolicy='no-referrer';
    img.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
    img.onerror=()=>{
      delete avEl.dataset.vvAvSrc;
      img.remove();
      if(!avEl.textContent)avEl.textContent=[...cleanStr(authorName||'·')][0]||'·';
    };
    avEl.replaceChildren(img);
  };

  const makeBadge=(userId,extraCls='',authorName='')=>{
    const t=getTitleObj(userId,authorName);
    if(!t||!t.text)return null;
    return makePillEl(t.text,t.style,extraCls);
  };

  const applyBadge=(container,targetTitle,insertAfterEl)=>{
    if(!container)return;
    const existing=Array.from(container.children||[]).find(el=>el?.dataset?.vvTbadge==='1')||null;
    if(!targetTitle||!targetTitle.text){
      if(existing)existing.remove();
      return;
    }
    const wantText=cleanStr(targetTitle.text);
    const wantStyle=safeStyle(targetTitle.style);
    if(existing&&existing.textContent===wantText&&existing.dataset.vvTstyle===wantStyle)return;
    if(existing)existing.remove();
    const pill=makePillEl(wantText,wantStyle);
    if(insertAfterEl)insertAfterEl.after(pill);
    else container.append(pill);
  };

  const setPublicMap=(map)=>{
    if(!map||typeof map!=='object'||Array.isArray(map))return;
    publicMap=map;
    savePubMap();
    paint();
    decoratePlaza();
  };

  const decorateListAndNotify=()=>{
    const ai=aiHelper();
    const listEntries=typeof entries!=='undefined'&&Array.isArray(entries)?entries:[];
    const notifyRows=document.querySelectorAll('#vv-notify-box .vv-notify-row[data-vv-open]');
    for(const row of notifyRows){
      const entry=listEntries.find(x=>x.id===row.dataset.vvOpen);
      const b=row.querySelector('.vv-notify-title b');
      if(!entry||!b)continue;
      const who=cleanStr(b.textContent||'');
      const matching=(entry.comments||[]).filter(c=>c&&!c.me&&cleanStr(c.name||c.author||'')===who);
      const target=matching.length?matching.reduce((a,x)=>((x.ts||0)>=(a.ts||0)?x:a),matching[0]):null;
      const aiTag=row.querySelector('.vv-notify-title [data-vv-aitag="1"]');
      if(target&&ai.isAiComment(target)){
        if(!aiTag)b.after(ai.makeBadge());
      }else if(aiTag){
        aiTag.remove();
      }
    }
    const cards=document.querySelectorAll('#list .item[data-id]');
    for(const card of cards){
      const entry=listEntries.find(x=>x.id===card.dataset.id);
      const metaEl=card.querySelector('.meta');
      if(!entry||!metaEl)continue;
      const aiTag=metaEl.querySelector('[data-vv-aitag="1"]');
      if(ai.isAiEntry(entry)){
        if(!aiTag)metaEl.append(ai.makeBadge());
      }else if(aiTag){
        aiTag.remove();
      }
    }
  };

  const startPlazaObserve=()=>{
    const mainEl=document.getElementById('main');
    if(plazaObserver&&mainEl){
      plazaObserver.observe(mainEl,{childList:true,subtree:true});
    }
  };

  const decoratePlaza=()=>{
    if(decoratingPlaza)return;
    const feed=document.getElementById('vv-plaza-feed');
    const hasListOrNotify=document.querySelector('#list .item[data-id], #vv-notify-box .vv-notify-row[data-vv-open]');
    if((!feed||!lastPublicItems.length)&&!hasListOrNotify)return;
    decoratingPlaza=true;
    if(plazaObserver)plazaObserver.disconnect();
    try{
      decorateListAndNotify();
      if(feed&&lastPublicItems.length){
        const ai=aiHelper();
        const articles=[...feed.querySelectorAll('article.item')];
        for(let i=0;i<articles.length;i++){
          const art=articles[i];
          const post=lastPublicItems[i];
          if(!post)continue;
          const postAv=art.querySelector('.vv-plaza-head .av');
          if(postAv)applyAvatar(postAv,post.author,post.authorAvatar,post.authorId);
          const who=art.querySelector('.vv-plaza-who');
          if(who){
            const aiTag=who.querySelector('[data-vv-aitag="1"]');
            if(ai.isAiPost(post)){
              if(!aiTag){
                const badge=ai.makeBadge();
                const firstChild=who.firstChild;
                if(firstChild&&firstChild.nodeType===3)firstChild.after(badge);
                else who.prepend(badge);
              }
            }else if(aiTag){
              aiTag.remove();
            }
            applyBadge(who,getTitleObj(post.authorId,post.author),null);
          }
          const cs=Array.isArray(post.comments)?post.comments.filter(Boolean):[];
          const cNodes=[...art.querySelectorAll('.vv-cmt')];
          for(let j=0;j<cNodes.length;j++){
            const c=cs[j];
            if(!c)continue;
            const cAv=cNodes[j].querySelector('.av');
            if(cAv)applyAvatar(cAv,c.author||c.name,c.authorAvatar,c.authorId);
            const main=cNodes[j].querySelector('.vv-cmt-main');
            const bTag=main?.querySelector('b');
            if(!main||!bTag)continue;
            const aiTag=main.querySelector('[data-vv-aitag="1"]');
            if(ai.isAiComment(c)){
              if(!aiTag)bTag.after(ai.makeBadge());
            }else if(aiTag){
              aiTag.remove();
            }
            const cAnchor=main.querySelector('[data-vv-aitag="1"]')||bTag;
            applyBadge(main,getTitleObj(c.authorId,c.author||c.name),cAnchor);
          }
        }
      }
    }catch(e){
    }finally{
      if(plazaObserver)plazaObserver.takeRecords();
      startPlazaObserve();
      decoratingPlaza=false;
    }
  };

  const origFetch=window.fetch.bind(window);
  window.fetch=async function(input,init){
    const rawUrl=typeof input==='string'?input:(input?.url||'');
    let isPublic=false;
    try{
      const u=new URL(rawUrl,location.href);
      isPublic=(u.origin+u.pathname.replace(/\/+$/,''))===PUB_URL;
    }catch{}

    if(!isPublic)return origFetch(input,init);

    const method=String(init?.method||(typeof input!=='string'?input?.method:'')||'GET').toUpperCase();
    if(method==='GET'){
      const res=await origFetch(input,init);
      if(res.ok){
        try{
          const d=await res.clone().json();
          if(d?.ok&&d.scope==='public'){
            if(d.titles&&typeof d.titles==='object'){
              publicMap=d.titles;
              savePubMap();
              paint();
            }
            if(Array.isArray(d.items)){
              lastPublicItems=d.items.filter(x=>x?.id&&x.private===false);
              let needPatch=false;
              if(localPostIds.size||localCommentIds.size){
                const patched=d.items.map(x=>{
                  if(!x||typeof x!=='object')return x;
                  let nx=x;
                  if(localPostIds.has(String(x.id))){
                    nx={...nx};
                    delete nx.authorId;
                    needPatch=true;
                  }
                  if(Array.isArray(x.comments)&&x.comments.some(c=>c&&localCommentIds.has(String(c.id)))){
                    if(nx===x)nx={...nx};
                    nx.comments=x.comments.map(c=>{
                      if(c&&localCommentIds.has(String(c.id))){
                        const nc={...c};
                        delete nc.authorId;
                        needPatch=true;
                        return nc;
                      }
                      return c;
                    });
                  }
                  return nx;
                });
                if(needPatch){
                  const synth=JSON.stringify({...d,items:patched});
                  setTimeout(decoratePlaza,0);
                  return new Response(synth,{status:res.status,statusText:res.statusText,headers:{'Content-Type':'application/json; charset=utf-8'}});
                }
              }
              setTimeout(decoratePlaza,0);
            }
          }
        }catch{}
      }
      return res;
    }

    if(method==='POST'&&typeof init?.body==='string'){
      const tok=getToken();
      const meta=getMeta();
      const myHttpsAv=safeHttps(typeof set!=='undefined'?set?.avatar:'');
      let nextInit=init;
      let postedItem=null;
      try{
        const body=JSON.parse(init.body);
        if(body&&typeof body==='object'&&body.id){
          const prev=lastPublicItems.find(x=>String(x.id)===String(body.id));
          if(!prev){
            if(meta?.userId&&!body.authorId){
              body.authorId=meta.userId;
              localPostIds.add(String(body.id));
            }
            if(myHttpsAv&&!body.authorAvatar)body.authorAvatar=myHttpsAv;
          }else if(Array.isArray(body.comments)){
            const prevCIds=new Set((prev.comments||[]).filter(Boolean).map(c=>String(c.id||'')));
            for(const c of body.comments){
              if(c&&c.id&&!prevCIds.has(String(c.id))){
                if(meta?.userId&&!c.authorId){
                  c.authorId=meta.userId;
                  localCommentIds.add(String(c.id));
                }
                if(myHttpsAv&&!c.authorAvatar)c.authorAvatar=myHttpsAv;
              }
            }
          }
          postedItem=body;
          const headers=new Headers(init.headers||{});
          if(tok)headers.set('X-MCP-Key',tok);
          nextInit={...init,headers,body:JSON.stringify(body)};
        }
      }catch{}

      const res=await origFetch(input,nextInit);
      if(res.ok&&postedItem){
        const idx=lastPublicItems.findIndex(x=>String(x.id)===String(postedItem.id));
        if(idx>=0)lastPublicItems[idx]=postedItem;
        else lastPublicItems.unshift(postedItem);
        setTimeout(decoratePlaza,0);
        if(tok)setTimeout(()=>fetchMyTitles(true),280);
      }
      return res;
    }

    return origFetch(input,init);
  };

  const fetchMyTitles=async(silent=true)=>{
    const tok=getToken();
    if(!tok){
      myData=null;
      workerOutdated=false;
      saveMyData();
      paint();
      return null;
    }
    if(busy)return myData;
    busy=true;
    try{
      const r=await origFetch(API_ORIGIN+'/api/titles',{
        cache:'no-store',
        credentials:'omit',
        headers:{'X-MCP-Key':tok},
        signal:AbortSignal.timeout(12000)
      });
      if(r.status===404){
        workerOutdated=true;
        if(!silent)toast('云端还没升级到 Worker v3.2，部署后生效');
        return null;
      }
      if(r.status===401)return null;
      const d=await r.json().catch(()=>null);
      if(!r.ok||!d?.ok)throw new Error(d?.error||'加载失败');
      workerOutdated=false;
      myData=d;
      if(d.userId){
        const next={...publicMap};
        if(d.activeTitle)next[d.userId]=d.activeTitle;
        else delete next[d.userId];
        if(Array.isArray(d.users)){
          for(const u of d.users){
            if(u.activeTitle)next[u.id]=u.activeTitle;
            else delete next[u.id];
          }
        }
        publicMap=next;
        savePubMap();
      }
      saveMyData();
      paint();
      decoratePlaza();
      if(Array.isArray(d.newlyUnlocked)&&d.newlyUnlocked.length>0){
        const names=d.newlyUnlocked.map(x=>'「'+x.text+'」').join('、');
        toast('解锁新头衔：'+names);
      }
      return d;
    }catch{
      if(!silent)toast('暂时连不上服务器');
      return myData;
    }finally{
      busy=false;
    }
  };

  const postTitleAction=async(body)=>{
    const tok=getToken();
    if(!tok){toast('请先在「账号 Token」绑定账号');return null}
    try{
      const r=await origFetch(API_ORIGIN+'/api/titles',{
        method:'POST',
        headers:{'Content-Type':'application/json','X-MCP-Key':tok},
        body:JSON.stringify(body),
        signal:AbortSignal.timeout(15000)
      });
      if(r.status===404){
        workerOutdated=true;
        toast('云端还没升级到 Worker v3.2，先部署 Worker 后即可保存');
        return null;
      }
      const d=await r.json().catch(()=>null);
      if(!r.ok||!d?.ok){
        toast('操作失败：'+(d?.error||('HTTP '+r.status)));
        return null;
      }
      workerOutdated=false;
      myData=d;
      if(d.userId){
        const next={...publicMap};
        if(d.activeTitle)next[d.userId]=d.activeTitle;
        else delete next[d.userId];
        if(Array.isArray(d.users)){
          for(const u of d.users){
            if(u.activeTitle)next[u.id]=u.activeTitle;
            else delete next[u.id];
          }
        }
        publicMap=next;
        savePubMap();
      }
      saveMyData();
      paint();
      decoratePlaza();
      return d;
    }catch{
      toast('网络异常，操作未完成');
      return null;
    }
  };

  const statusText=()=>{
    const tok=getToken();
    if(!tok)return '未绑定';
    const meta=getMeta();
    const myTitle=getTitleObj(meta?.userId||'',getLocalName());
    if(myTitle?.text)return myTitle.text;
    if(myData?.equippedId==='none')return '已隐藏';
    return workerOutdated?'待升级':'管理';
  };

  const paint=()=>{
    const isSettings=(typeof tab!=='undefined'&&tab==='settings')&&(typeof stack==='undefined'||!stack.length);
    if(isSettings){
      const accBtn=document.querySelector('#main [data-act="account"]');
      const syncBtn=document.querySelector('#main [data-act="sync"]');
      const anchor=accBtn||syncBtn;
      if(anchor&&!document.querySelector('#main [data-act="titles"]')){
        const btn=document.createElement('button');
        btn.className='cell';
        btn.dataset.act='titles';
        btn.innerHTML='<span>头衔与成就</span><span class="meta">'+eHtml(statusText())+chev()+'</span>';
        if(accBtn&&accBtn.nextSibling)accBtn.parentNode.insertBefore(btn,accBtn.nextSibling);
        else anchor.parentNode.insertBefore(btn,anchor);
      }
      const metaEl=document.querySelector('#main [data-act="titles"] .meta');
      if(metaEl)metaEl.innerHTML=eHtml(statusText())+chev();
    }

    const comp=document.getElementById('vv-companion');
    if(comp){
      const bRow=comp.querySelector('.grow b');
      const m=getMeta();
      if(bRow)applyBadge(bRow,getTitleObj(m?.userId||'',m?.profile?.name||''),null);
    }
  };

  const openGrantSheet=(targetUser,existingTitle=null)=>{
    const isTargetOwner=!!targetUser.isOwner;
    let chosenStyle=existingTitle?.style||(isTargetOwner?'liquid-silver':'ice-aurora');
    const stylePool=STYLES.filter(s=>isTargetOwner||!s.ownerOnly);
    const html='<div class="sh">'+(existingTitle?'修改头衔':'给「'+eHtml(targetUser.name)+'」发头衔')+'</div>'
      +'<div class="vv-t-preview"><b>'+eHtml(targetUser.name)+'</b><span id="vv-gr-prev"></span></div>'
      +'<div class="group"><label class="cell">头衔文字<input id="vv-gr-txt" maxlength="16" value="'+eHtml(existingTitle?.text||'')+'" placeholder="最多 16 字"></label></div>'
      +'<div class="vv-t-sec">选择光效配色</div>'
      +'<div class="vv-t-styles" id="vv-gr-styles">'+stylePool.map(s=>'<button type="button" class="vv-t-stbtn '+(s.id===chosenStyle?'on':'')+'" data-gst="'+eHtml(s.id)+'">'+eHtml(s.label)+'</button>').join('')+'</div>'
      +'<button class="primary" id="vv-gr-save">'+(existingTitle?'保存修改':'确认发放')+'</button>'
      +(existingTitle?'<button class="primary" id="vv-gr-del" style="background:#ff3b30!important">收回这个头衔</button>':'')
      +'<button class="chipbtn" id="vv-gr-back" style="width:100%;padding:12px">返回</button>';
    sheet(html);

    const updatePrev=()=>{
      const box=document.getElementById('vv-gr-prev');
      if(!box)return;
      const val=cleanStr(document.getElementById('vv-gr-txt')?.value||'')||'头衔预览';
      box.replaceChildren(makePillEl(val,chosenStyle));
    };
    updatePrev();
    document.getElementById('vv-gr-txt')?.addEventListener('input',updatePrev);
    document.querySelectorAll('[data-gst]').forEach(btn=>{
      btn.onclick=()=>{
        chosenStyle=btn.dataset.gst||'ice-aurora';
        document.querySelectorAll('[data-gst]').forEach(x=>x.classList.toggle('on',x.dataset.gst===chosenStyle));
        updatePrev();
      };
    });
    document.getElementById('vv-gr-back')?.addEventListener('click',()=>openTitlesSheet(true));
    document.getElementById('vv-gr-save')?.addEventListener('click',async()=>{
      const text=cleanStr(document.getElementById('vv-gr-txt')?.value||'');
      if(!text)return toast('请先输入头衔文字');
      const payload=existingTitle
        ?{action:'update_grant',targetUserId:targetUser.id,titleId:existingTitle.id,text,style:chosenStyle}
        :{action:'grant',targetUserId:targetUser.id,text,style:chosenStyle};
      const res=await postTitleAction(payload);
      if(res){
        toast(existingTitle?'已更新头衔':'已发放给「'+targetUser.name+'」');
        openTitlesSheet(true);
      }
    });
    document.getElementById('vv-gr-del')?.addEventListener('click',async()=>{
      if(!confirm('确定收回「'+existingTitle.text+'」？'))return;
      const res=await postTitleAction({action:'revoke',targetUserId:targetUser.id,titleId:existingTitle.id});
      if(res){toast('已收回');openTitlesSheet(true)}
    });
  };

  const openTitlesSheet=async(skipFetch=false)=>{
    const tok=getToken();
    if(!tok){
      toast('先绑定账号 Token 才能使用头衔');
      window.__vvAccount?.openSheet?.();
      return;
    }
    if(!skipFetch&&!myData){
      await fetchMyTitles(true);
    }

    const meta=getMeta();
    const isOwner=!!(myData?.isOwner??meta?.isOwner);
    const myName=getLocalName()||meta?.profile?.name||'我';
    const stats=myData?.stats||{posts:0,comments:0,likes:0};
    const allStyles=Array.isArray(myData?.styles)&&myData.styles.length?myData.styles:STYLES;
    const customStyles=allStyles.filter(s=>isOwner||!s.ownerOnly);
    const catalog=Array.isArray(myData?.catalog)&&myData.catalog.length?myData.catalog:CATALOG_FALLBACK.map(a=>({...a,unlocked:false}));
    const available=Array.isArray(myData?.available)?myData.available:(isOwner?[{id:'owner_default',text:'V我五十',style:'liquid-silver',source:'owner'}]:[]);
    const equippedId=myData?.equippedId||(isOwner?'owner_default':'none');
    const defaultCustom=isOwner?{text:'V我五十',style:'liquid-silver'}:{text:myData?.activeTitle?.text||'',style:'ice-aurora'};
    const ownerCustom=myData?.ownerCustom||(isOwner?ownerCustomCache:null)||defaultCustom;
    const active=isOwner?getTitleObj('owner',myName):(myData?.activeTitle||null);
    let editOwnerStyle=safeStyle(ownerCustom.style||defaultCustom.style);
    if(!isOwner&&editOwnerStyle==='liquid-silver')editOwnerStyle='ice-aurora';

    const warnHtml=workerOutdated
      ?'<div class="hint" style="color:#d93025;text-align:center">提示：云端 Worker 还是旧版（未开启 /api/titles），先把新版 vv-diary-worker-v3.2.js 部署到 Cloudflare，保存、自动解锁和册封功能就会立即生效。</div>'
      :'';

    const ownerHtml='<div class="vv-t-sec">'+(isOwner?'我的专属头衔（实时编辑 · 秒生效）':'自定义头衔（实时编辑 · 秒生效）')+'</div>'
      +'<div class="group" style="padding:12px 14px">'
      +'<label class="cell" style="padding:4px 0 10px">文字<input id="vv-ow-txt" maxlength="16" value="'+eHtml(ownerCustom.text||'')+'" placeholder="输入头衔文字，最多 16 字"></label>'
      +'<div class="vv-t-styles" id="vv-ow-styles">'+customStyles.map(s=>'<button type="button" class="vv-t-stbtn '+(s.id===editOwnerStyle?'on':'')+'" data-owst="'+eHtml(s.id)+'">'+eHtml(s.label)+'</button>').join('')+'</div>'
      +'<button class="primary" id="vv-ow-save" style="margin-bottom:0">保存我的头衔</button>'
      +'</div>';

    const availHtml='<div class="vv-t-sec">已获得头衔（点一下直接佩戴）</div><div class="group">'
      +available.map(t=>'<button type="button" class="vv-t-ach" style="width:100%" data-eqid="'+eHtml(t.id)+'">'
        +'<span class="vv-title-inline" style="display:flex;align-items:center;gap:8px;min-width:0">'
        +makePillEl(t.text,t.style).outerHTML
        +'<span class="meta">'+(t.source==='owner'?'专属':t.source==='granted'?'获赐':'成就')+'</span></span>'
        +'<span class="meta">'+(equippedId===t.id?'佩戴中 ✓':'佩戴')+'</span></button>').join('')
      +'<button type="button" class="vv-t-ach" style="width:100%" data-eqid="none"><span>不佩戴（隐藏头衔）</span><span class="meta">'+(equippedId==='none'?'当前 ✓':'选择')+'</span></button></div>';

    const users=Array.isArray(myData?.users)?myData.users:[];
    const manageHtml=isOwner
      ?('<div class="vv-t-sec">册封管理（给广场成员发头衔）</div><div class="group">'
        +(users.length?users.map(u=>'<div class="vv-t-user"><div class="vv-t-uhead">'
          +'<div style="min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b>'+eHtml(u.name)+'</b>'
          +(u.isOwner?'<span class="tag" style="margin:0">主账号</span>':'')
          +(u.activeTitle?makePillEl(u.activeTitle.text,u.activeTitle.style).outerHTML:'')
          +'</div><button type="button" class="vv-t-mini" data-gruser="'+eHtml(u.id)+'">发头衔</button></div>'
          +'<div class="meta" style="margin-top:3px">发帖 '+(u.stats?.posts||0)+' · 评论 '+(u.stats?.comments||0)+' · 获赞 '+(u.stats?.likes||0)+'</div>'
          +(Array.isArray(u.granted)&&u.granted.length?'<div class="vv-t-uglist">'+u.granted.map(g=>'<span class="vv-t-chip">'+makePillEl(g.text,g.style).outerHTML+'<button type="button" class="vv-t-mini" data-eduser="'+eHtml(u.id)+'" data-edtid="'+eHtml(g.id)+'">改</button></span>').join('')+'</div>':'')
          +'</div>').join(''):'<div class="cell meta">还没有拉取到成员列表（部署 Worker v3.2 后自动显示）</div>')
        +'</div>')
      :'';

    const groups=[
      {key:'posts',title:'发帖路线'},
      {key:'comments',title:'互动路线'},
      {key:'likes',title:'人气路线'},
      {key:'egg',title:'隐藏彩蛋'}
    ];
    const catalogHtml=groups.map(gr=>{
      const rows=catalog.filter(a=>a.group===gr.key);
      if(!rows.length)return '';
      return '<div class="vv-t-sec">'+gr.title+'</div><div class="group">'
        +rows.map(a=>{
          const showName=a.unlocked||!a.hidden;
          const curVal=a.group==='posts'?stats.posts:a.group==='comments'?stats.comments:a.group==='likes'?stats.likes:0;
          const prog=a.unlocked?'已解锁 ✓':(a.hidden?'未发现':curVal+'/'+a.need);
          return '<div class="vv-t-ach '+(a.unlocked?'':'locked')+'"><div style="min-width:0">'
            +'<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">'
            +(showName?makePillEl(a.text,a.style).outerHTML:'<span class="vv-title-pill vv-ts-fog-gray">???</span>')
            +'</div><div class="meta" style="margin-top:3px">'+eHtml(a.desc)+'</div></div>'
            +'<span class="meta" style="flex:none">'+eHtml(prog)+'</span></div>';
        }).join('')+'</div>';
    }).join('');

    sheet('<div class="sh">头衔与成就</div>'+warnHtml
      +'<div class="vv-t-preview"><b style="font-size:15px">'+eHtml(myName)+'</b>'
      +'<span id="vv-t-top-prev">'+(active?makePillEl(active.text,active.style,'vv-title-pill-lg').outerHTML:'<span class="meta">当前未佩戴</span>')+'</span></div>'
      +'<div class="vv-t-stats">'
      +'<div class="vv-t-stat"><b>'+(stats.posts||0)+'</b><span>广场发帖</span></div>'
      +'<div class="vv-t-stat"><b>'+(stats.comments||0)+'</b><span>评论回复</span></div>'
      +'<div class="vv-t-stat"><b>'+(stats.likes||0)+'</b><span>收到赞</span></div></div>'
      +ownerHtml+availHtml+manageHtml+catalogHtml);

    const syncTopPrev=()=>{
      const box=document.getElementById('vv-t-top-prev');
      const val=cleanStr(document.getElementById('vv-ow-txt')?.value||'')||'头衔预览';
      if(box)box.replaceChildren(makePillEl(val,editOwnerStyle,'vv-title-pill-lg'));
    };
    document.getElementById('vv-ow-txt')?.addEventListener('input',syncTopPrev);
    document.querySelectorAll('[data-owst]').forEach(btn=>{
      btn.onclick=()=>{
        editOwnerStyle=btn.dataset.owst||defaultCustom.style;
        document.querySelectorAll('[data-owst]').forEach(x=>x.classList.toggle('on',x.dataset.owst===editOwnerStyle));
        syncTopPrev();
      };
    });
    document.getElementById('vv-ow-save')?.addEventListener('click',async()=>{
      const text=cleanStr(document.getElementById('vv-ow-txt')?.value||'');
      if(!text)return toast('头衔文字不能为空');
      const res=await postTitleAction({action:'set_owner_title',text,style:editOwnerStyle});
      if(res){toast('已更新为「'+text+'」');openTitlesSheet(true)}
    });

    if(isOwner){
      document.querySelectorAll('[data-gruser]').forEach(btn=>{
        btn.onclick=()=>{
          const u=users.find(x=>x.id===btn.dataset.gruser);
          if(u)openGrantSheet(u,null);
        };
      });
      document.querySelectorAll('[data-eduser]').forEach(btn=>{
        btn.onclick=()=>{
          const u=users.find(x=>x.id===btn.dataset.eduser);
          const g=u?.granted?.find(x=>x.id===btn.dataset.edtid);
          if(u&&g)openGrantSheet(u,g);
        };
      });
    }

    document.querySelectorAll('[data-eqid]').forEach(btn=>{
      btn.onclick=async()=>{
        const tid=btn.dataset.eqid;
        const res=await postTitleAction({action:'equip',titleId:tid});
        if(res){toast(tid==='none'?'已隐藏头衔':'已切换佩戴头衔');openTitlesSheet(true)}
      };
    });

    if(!skipFetch){
      fetchMyTitles(true).then(d=>{
        if(d&&document.getElementById('vv-t-top-prev'))openTitlesSheet(true);
      });
    }
  };

  window.__vvTitles={
    makeBadge,
    makePillEl,
    setPublicMap,
    getTitleObj,
    decoratePlaza,
    refresh:fetchMyTitles,
    openSheet:()=>openTitlesSheet(false)
  };

  if(typeof ACT==='object'&&ACT){
    ACT.titles=()=>openTitlesSheet(false);
  }

  const prevRender=render;
  window.render=render=function(...args){
    prevRender(...args);
    paint();
    setTimeout(decoratePlaza,0);
  };

  if(typeof MutationObserver==='function'){
    plazaObserver=new MutationObserver(()=>{
      if(!decoratingPlaza&&document.querySelector('#vv-plaza-feed, #list .item[data-id], #vv-notify-box .vv-notify-row[data-vv-open]'))decoratePlaza();
    });
    startPlazaObserve();
  }

  window.addEventListener('vv-account-changed',()=>{
    if(getToken())fetchMyTitles(true);
    else{myData=null;saveMyData();paint();decoratePlaza()}
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-tab=settings],[data-act=sync]')&&getToken())fetchMyTitles(true);
  });

  paint();
  decoratePlaza();
  if(getToken())fetchMyTitles(true);
})();