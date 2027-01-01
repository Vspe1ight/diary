;(()=>{
 if(window.__vvProfile)return;window.__vvProfile=true;
 const hasSpaceKey=()=>{try{return String(localStorage.getItem('diary-space-key-v2')||'').trim().length>=4}catch{return false}};
 let p=null,busy=false;
 function image(url,style){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return;const i=new Image();i.referrerPolicy='no-referrer';i.alt='';i.style.cssText='object-fit:cover;'+style;i.onerror=()=>i.remove();i.src=u.href;return i}catch{}}
 function paint(){
 document.getElementById('vv-companion')?.remove();
 if(!hasSpaceKey())return;
 const curP=p||{name:'沈语难'};
 const group=document.querySelector('#main [data-act=profile]')?.closest('.group');
 if(group){const box=document.createElement('section');box.id='vv-companion';box.className='group';const cover=image(curP.bg,'width:100%;height:112px;display:block');if(cover)box.append(cover);const row=document.createElement('div');row.className='row';row.style.padding='14px 16px';const av=image(curP.avatar,'width:48px;height:48px;border-radius:50%');if(av)row.append(av);else{const a=document.createElement('span');a.className='av';a.textContent=Array.from(curP.name)[0];row.append(a)}const text=document.createElement('div');text.className='grow';text.style.overflowWrap='anywhere';const b=document.createElement('b');b.textContent=curP.name;const bio=document.createElement('div');bio.className='meta';bio.textContent=curP.bio||'日记伙伴';text.append(b,bio);row.append(text);box.append(row);group.after(box)}
 document.querySelectorAll('#below .comment').forEach((el,n)=>{const c=cur?.comments?.[n];if(!c||c.me||c.pid||!['沈语难',curP.name].includes(c.name))return;const a=el.querySelector('.av');if(!a)return;el.querySelector('b').textContent=curP.name;a.style.position='relative';a.textContent=Array.from(curP.name)[0];const i=image(curP.avatar,'position:absolute;inset:0;width:100%;height:100%;border-radius:50%');if(i)a.append(i)})
 }
 async function refresh(){if(busy||!hasSpaceKey())return;busy=true;try{const r=await fetch(new URL('/api/profile',CLOUD_URL),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});if(!r.ok)return;const {profile:q}=await r.json();if(typeof q?.name==='string'&&q.name&&(!p?.updatedAt||q.updatedAt>=p.updatedAt)){p=q;window.__vvProfileData=q;paint()}}catch{}finally{busy=false}}
 const old=render;window.render=render=function(...args){old(...args);paint()};
 new MutationObserver(paint).observe(document.getElementById('below'),{childList:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});document.addEventListener('click',e=>{if(e.target.closest('[data-act=sync],[data-tab=settings]'))refresh()});paint();refresh();
})();