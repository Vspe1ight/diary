// node preview/build.mjs; serve preview/ on a separate localhost port
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
function splice(s,a,b,t){const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return s.slice(0,i)+t+s.slice(j)}
let h=splice(read('../index.html'),'async function syncCloud','/* 外观','async function syncCloud(){}\n');
h=splice(h,'navigator.serviceWorker?.register','setInterval(tick','syncCloud()}\n  ');
h=splice(h,'<script src="sync-v2.js','</body>','<script src="preview.js"></script>');
h=h.replace('my-diary','vv-preview-db').replace('diary-set-v1','preview-set').replace('tick();checkUpdate();','tick();').replace('<button data-act="new"><i data-i="compose"></i>写</button>','<button id="plaza"><i data-i="grid"></i>广场</button>');
let s=read('../sync-v2.js').replaceAll("'diary-","'preview-diary-");
s=splice(s,'  const pushBucket','  const mergeRemoteIntoLocal','');
s=splice(s,'      // 1) 公共空间','      // 2)','');
s=splice(s,'      const pubHadDeleted','      const localMap','');
s=splice(s,'      if (await mergeRemoteIntoLocal(pub','      if (privRemoteMap && await','');
s=splice(s,'      // 3) 按空间','      if (changed)',"      syncState=hasSpace?'已读取私密空间 · 未上传':'仅本地 · 未上传';\n");
s=splice(s,'        toast(hasSpace ?', '    } catch (err)', '        toast(syncState);\n      }\n');
s=splice(s,'  // 版本与更新','  ACT.spaceKey =',`  checkUpdate=manual=>{if(manual)toast('预览版 · 不上传')};
  window.vvLoadPlaza=async()=> (await fetchBucket(PUBLIC_URL)).items.filter(x=>x?.id&&!x.private).map(fromCloud);
`);
s=s.replace('保存并同步','保存并读取（不上传）').replace('const data = await r.json().catch(() => ({}));','const data = await r.json(); if(!Array.isArray(data)&&!Array.isArray(data?.items)) throw Error("数据格式异常");');
s+='\n'+read('plaza.js');
if(/pushBucket|pubRemoteMap|pubHadDeleted|method: 'POST'/.test(s)||h.includes('fetch(CLOUD_URL'))throw Error('unexpected sync code');
new Function(s);new Function(h.split('<script>')[1].split('</script>')[0]);
writeFileSync(new URL('preview.js',import.meta.url),s);writeFileSync(new URL('index.html',import.meta.url),h);
