(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const EH='/api/ehentai?path=',EHIMG='/api/eh-image?url=',IM='/api/imhentai?path=',IMIMG='/api/im-image?url=';
let page=0,query='',busy=false,ehTags='',ehCategory='',ehLanguage='',imPage=0,imQuery='',imBusy=false,imCategory='',imLanguage='',imBrowsePath='',imItems=[],imReaderItems=[],imReaderIndex=0,imAutoTimer=null,imSavedScrollY=0,imReaderOpen=false;
let favorites=JSON.parse(localStorage.getItem('mr-eh-favorites')||'[]');
let history=JSON.parse(localStorage.getItem('mr-eh-history')||'[]');
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(s){$('#ehStatus').textContent=s}
function tab(id){$$('main section').forEach(x=>x.hidden=x.id!==id);$$('nav button').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));if(id==='favorites')drawSaved();if(id==='history')drawHistory();if(id==='imhentai'&&!$('#imGrid').dataset.loaded)imBrowse(0)}
$$('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function parseGalleryRows(doc){
 const links=[...doc.querySelectorAll('a[href]')].filter(a=>/\/g\/\d+\/[a-z0-9]+\/?/i.test(a.getAttribute('href')||''));
 const seen=new Set(),items=[];
 for(const a of links){
  let href;try{href=new URL(a.getAttribute('href'),'https://e-hentai.org').href}catch{continue}
  if(seen.has(href))continue;seen.add(href);
  let row=a.closest('tr')||a.closest('.gl1t,.gl2t,.gl3t,.gallery')||a.parentElement;
  if(!row)continue;
  const imgs=[...row.querySelectorAll('img')];
  const image=imgs.find(img=>/glthumb|thumb|cover/i.test((img.className||'')+' '+(img.parentElement?.className||'')))||imgs[0];
  let thumb=image?.getAttribute('data-src')||image?.getAttribute('data-lazy-src')||image?.getAttribute('data-original')||image?.getAttribute('src')||'';
  if(thumb){try{thumb=new URL(thumb,'https://e-hentai.org').href}catch{thumb=''}}
  const title=(a.getAttribute('title')||a.textContent||row.querySelector('.glname,.glink')?.textContent||'Untitled gallery').replace(/\s+/g,' ').trim();
  const meta=(row.innerText||row.textContent||'').replace(/\s+/g,' ').trim();
  const tags=[...row.querySelectorAll('.gt a,.gtl a,a[href*="f_search="]')].map(x=>x.textContent.trim()).filter(Boolean);
  items.push({href,title,thumb,meta,tags});
 }
 return items;
}
function render(items){
 $('#ehGrid').innerHTML=items.map((g,i)=>{
  const key=encodeURIComponent(g.href);
  return '<article class="card">'+(g.thumb?'<img src="'+EHIMG+encodeURIComponent(g.thumb)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'<div class="eh-placeholder">E-Hentai</div>')+'<div><b>'+esc(g.title)+'</b><p>'+esc(g.meta.slice(0,180))+'</p><button data-open="'+key+'">Details</button><button data-fav="'+key+'">'+(favorites.some(x=>x.href===g.href)?'♥':'♡')+'</button></div></article>'
 }).join('')||'<p>No galleries were found on this page.</p>';
}
async function browse(nextPage=0){
 if(busy)return;
 const blockedUntil=Number(localStorage.getItem('mr-eh-blocked-until')||0);
 if(blockedUntil>Date.now()){
  const mins=Math.ceil((blockedUntil-Date.now())/60000);
  status('E-Hentai has asked this connection to pause. My Reader will retry after about '+Math.floor(mins/60)+'h '+(mins%60)+'m. No request was sent.');
  $('#ehGrid').innerHTML='';
  return;
 }
 busy=true;page=Math.max(0,nextPage);status('Loading E-Hentai public listings…');
 $('#ehPrev').disabled=true;$('#ehNext').disabled=true;
 try{
  const terms=[query,ehTags,ehLanguage?'language:'+ehLanguage:''].filter(Boolean).join(' ').trim();const excluded=ehCategory?([1,2,4,8,16,32,64,128,256,512].filter(x=>x!==Number(ehCategory)).reduce((a,b)=>a+b,0)):0;const params=new URLSearchParams();if(ehCategory)params.set('f_cats',String(excluded));if(page>0)params.set('page',String(page));if(terms)params.set('f_search',terms);const path=params.toString()?'/?'+params.toString():'/';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),9000);
  let response,source;
  try{
   response=await fetch(EH+encodeURIComponent(path),{headers:{Accept:'text/html'},signal:controller.signal,cache:'no-store'});
   source=await response.text();
  }finally{clearTimeout(timeout)}
  if(response.status===429||/temporarily banned due to an excessive request rate|IP address has been temporarily banned/i.test(source)){
   const match=source.match(/ban expires in (\d+) hours? and (\d+) minutes?/i);
   const waitMs=match?(Number(match[1])*60+Number(match[2]))*60000:24*60*60000;
   localStorage.setItem('mr-eh-blocked-until',String(Date.now()+waitMs));
   throw Error('E-Hentai has rate-limited this connection. My Reader has paused further requests until the stated ban expires, to avoid extending it.');
  }
  if(!response.ok)throw Error('E-Hentai returned HTTP '+response.status);
  const doc=new DOMParser().parseFromString(source,'text/html');
  const items=parseGalleryRows(doc);
  render(items);
  status(items.length+' public galleries found.'+(items.length===0?' The page loaded, but no gallery links were recognized.':''));
  $('#ehPage').textContent='Page '+(page+1);
  $('#ehPrev').disabled=page===0;
  const hasNext=!!doc.querySelector('a[href*="page='+(page+1)+'"]')||items.length>=25;
  $('#ehNext').disabled=!hasNext;
 }catch(e){
  $('#ehGrid').innerHTML='';
  const msg=e.name==='AbortError'?'The E-Hentai server did not respond through My Reader within 9 seconds. Open E-Hentai directly in Safari while the Worker connection is unavailable.':e.message;
  status(msg);
  if(/rate-limit|temporarily banned|did not respond|HTTP 5/i.test(msg)){
   const link=document.createElement('a');link.className='eh-open';link.href='https://e-hentai.org/';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open E-Hentai directly in Safari ↗';
   $('#ehStatus').append(document.createTextNode(' '));$('#ehStatus').append(link);
  }
 }
 finally{busy=false}
}
$('#ehLatest').onclick=()=>{query='';$('#ehQuery').value='';browse(0)};
$('#ehSearchForm').onsubmit=e=>{e.preventDefault();query=$('#ehQuery').value.trim();browse(0)};
$('#ehApplyFilters').onclick=()=>{ehTags=$('#ehTags').value.trim();ehCategory=$('#ehCategory').value;ehLanguage=$('#ehLanguage').value.trim();browse(0)};
$('#ehClearFilters').onclick=()=>{query='';ehTags='';ehCategory='';ehLanguage='';$('#ehQuery').value='';$('#ehTags').value='';$('#ehCategory').value='';$('#ehLanguage').value='';browse(0)};
let apiLibrary=JSON.parse(localStorage.getItem('mr-eh-api-library')||'[]');
function drawApiLibrary(){
 const host=$('#ehApiLibrary');if(!host)return;
 host.innerHTML=apiLibrary.map((g,i)=>'<article class="card">'+(g.thumb?'<img src="'+EHIMG+encodeURIComponent(g.thumb)+'" alt="" loading="lazy">':'<div class="eh-placeholder">E-Hentai</div>')+'<div><b>'+esc(g.title||'Untitled gallery')+'</b><p>'+esc(g.category||'')+' · '+esc(g.filecount||'?')+' pages · '+esc(g.uploader||'')+'</p><div class="tag-pills">'+(g.tags||[]).slice(0,30).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div><a class="eh-open" href="https://e-hentai.org/g/'+encodeURIComponent(g.gid)+'/'+encodeURIComponent(g.token)+'/" target="_blank" rel="noopener noreferrer">Open gallery ↗</a> <button type="button" data-api-remove="'+i+'" class="secondary">Remove</button></div></article>').join('')||'<p>No API-loaded galleries yet. Add a public gallery URL above.</p>';
}
$('#ehApiLibrary').addEventListener('click',e=>{const b=e.target.closest('[data-api-remove]');if(!b)return;apiLibrary.splice(Number(b.dataset.apiRemove),1);localStorage.setItem('mr-eh-api-library',JSON.stringify(apiLibrary));drawApiLibrary()});
drawApiLibrary();
$('#ehApiForm').onsubmit=async e=>{
 e.preventDefault();const out=$('#ehApiStatus'),box=$('#ehApiResult');const log=[];const step=m=>{log.push(new Date().toLocaleTimeString()+'  '+m);out.textContent=log.join('\n')};step('1/5 Form submitted');box.innerHTML='';
 try{
  const u=new URL($('#ehApiUrl').value.trim());step('2/5 Gallery URL parsed');
  if(u.hostname!=='e-hentai.org'||!/^\/g\/\d+\/[a-f0-9]+\/?$/i.test(u.pathname))throw Error('Paste a normal E-Hentai gallery URL in the format https://e-hentai.org/g/ID/TOKEN/');
  const parts=u.pathname.split('/').filter(Boolean);const gid=Number(parts[1]),token=parts[2];step('3/5 Sending gdata request to My Reader Worker…');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
  let response,data;
  try{
   response=await fetch('/api/eh-api',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({method:'gdata',gidlist:[[gid,token]],namespace:1}),signal:controller.signal,cache:'no-store'});
   step('4/5 Worker responded with HTTP '+response.status+'; reading response…');const body=await response.text();try{data=JSON.parse(body)}catch{throw Error('Worker returned non-JSON response: '+body.slice(0,160))}
   if(!response.ok)throw Error(data.error||('API proxy returned HTTP '+response.status));
  }finally{clearTimeout(timer)}
  step('5/5 API JSON received; checking gallery metadata…');const g=data.gmetadata?.[0];if(!g||g.error)throw Error(g?.error||'No gallery metadata returned.');
  step('SUCCESS: gallery metadata received.');
  const saved={gid:g.gid,token:g.token,title:g.title,title_jpn:g.title_jpn||'',category:g.category,filecount:g.filecount,uploader:g.uploader,thumb:g.thumb||'',tags:g.tags||[]};
  apiLibrary=[saved,...apiLibrary.filter(x=>!(Number(x.gid)===Number(saved.gid)&&x.token===saved.token))].slice(0,100);
  localStorage.setItem('mr-eh-api-library',JSON.stringify(apiLibrary));drawApiLibrary();
  box.innerHTML='<h3>'+esc(g.title||'Untitled gallery')+'</h3><p>'+esc(g.category||'')+' · '+esc(g.filecount||'?')+' pages · '+esc(g.uploader||'')+'</p>'+(g.thumb?'<img class="api-thumb" src="'+EHIMG+encodeURIComponent(g.thumb)+'" alt="Gallery cover">':'')+'<div class="tag-pills">'+(g.tags||[]).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>';
 }catch(err){step('FAILED: '+(err.name==='AbortError'?'Timed out after 12 seconds.':err.message))}
};
$('#ehPrev').onclick=()=>browse(page-1);$('#ehNext').onclick=()=>browse(page+1);
function showDetail(g){
 $('#ehDetailTitle').textContent=g.title;$('#ehDetailMeta').textContent=g.meta;
 $('#ehDetailTags').innerHTML='';
 $('#ehDetailStatus').textContent='Gallery details and tags require a normally accessible gallery page.';
 $('#ehOriginal').href=g.href;$('#ehDetail').hidden=false;
 history=[{title:g.title,href:g.href,at:Date.now()},...history.filter(x=>x.href!==g.href)].slice(0,60);
 localStorage.setItem('mr-eh-history',JSON.stringify(history));
}
document.addEventListener('click',e=>{const im=e.target.closest('[data-im-open]');if(im)imOpen(decodeURIComponent(im.dataset.imOpen));
 const open=e.target.closest('[data-open]');if(open){const href=decodeURIComponent(open.dataset.open);const card=open.closest('.card');const g={href,title:card.querySelector('b')?.textContent||'Gallery',meta:card.querySelector('p')?.textContent||''};showDetail(g)}
 const fav=e.target.closest('[data-fav]');if(fav){const href=decodeURIComponent(fav.dataset.fav);const card=fav.closest('.card');const item={href,title:card.querySelector('b')?.textContent||'Gallery',meta:card.querySelector('p')?.textContent||''};favorites=favorites.some(x=>x.href===href)?favorites.filter(x=>x.href!==href):[item,...favorites];localStorage.setItem('mr-eh-favorites',JSON.stringify(favorites));fav.textContent=favorites.some(x=>x.href===href)?'♥':'♡'}
});
$('#closeEhDetail').onclick=()=>$('#ehDetail').hidden=true;

function imStatus(s){$('#imStatus').textContent=s}
function parseImRows(doc){
 const anchors=[...doc.querySelectorAll('h2.gallery_title a[href],a[href*="/gallery/"]')];
 const seen=new Set();
 return anchors.map(a=>{
  let u;try{u=new URL(a.getAttribute('href'),'https://imhentai.xxx')}catch{return null}
  if(u.hostname!=='imhentai.xxx'||!/^\/gallery\/\d+\/?$/.test(u.pathname)||seen.has(u.href))return null;
  seen.add(u.href);
  let box=a.closest('article,.gallery,.gallery_item,.thumb,.ov_item,[class*="gallery"]')||a.parentElement;
  if(!box||!box.querySelector('img')){
   let p=a.parentElement;
   for(let n=0;n<4&&p;n++,p=p.parentElement){if(p.querySelector('img')){box=p;break}}
  }
  const candidates=[...(box?.querySelectorAll('img')||[])].map(img=>{
   const raw=img.getAttribute('data-src')||img.getAttribute('data-lazy-src')||img.getAttribute('data-original')||img.getAttribute('data-thumb')||img.getAttribute('src')||(img.getAttribute('srcset')||'').split(',')[0].trim().split(/\s+/)[0]||'';
   let url='';try{url=new URL(raw,'https://imhentai.xxx').href}catch{}
   const hint=((img.className||'')+' '+(img.id||'')+' '+raw+' '+(img.alt||'')).toLowerCase();
   const w=Number(img.getAttribute('width')||img.naturalWidth||0),h=Number(img.getAttribute('height')||img.naturalHeight||0);
   let score=0;
   if(url)score+=4;
   if(/thumb|cover|gallery|preview/.test(hint))score+=12;
   if(w>=100||h>=100)score+=5;
   if(/flag|language|country|icon|logo|avatar|emoji|category|badge|sprite/.test(hint))score-=30;
   if(/\.(svg|gif)([?#]|$)/i.test(url))score-=8;
   if(/data:image|placeholder|blank\./i.test(url))score-=20;
   return {url,score};
  }).filter(x=>x.url).sort((x,y)=>y.score-x.score);
  let thumb=candidates[0]?.score>0?candidates[0].url:'';
  if(!thumb){
   const styled=[...(box?.querySelectorAll('[style*="background"]')||[])].map(el=>(el.getAttribute('style')||'').match(/url\(['"]?(.*?)['"]?\)/i)?.[1]).filter(Boolean);
   for(const raw of styled){try{const candidate=new URL(raw,'https://imhentai.xxx');if(!/flag|icon|logo|sprite/i.test(candidate.href)){thumb=candidate.href;break}}catch{}}
  }
  const title=(a.getAttribute('title')||a.textContent||box?.querySelector('h2,h3,.title')?.textContent||'Gallery').replace(/\s+/g,' ').trim();
  const tags=[...box?.querySelectorAll('.tags a,.tag a,.gallery_tags a')||[]].map(x=>x.textContent.trim()).filter(Boolean);
  return {href:u.href,title,thumb,tags};
 }).filter(Boolean)
}
function renderIm(items,append=false){
 imItems=append?imItems.concat(items):items;
 $('#imGrid').innerHTML=imItems.map(g=>'<article class="card">'+(g.thumb&&!/flag|language|logo|icon|category/i.test(g.thumb)?'<img src="'+IMIMG+encodeURIComponent(g.thumb)+'" alt="Cover: '+esc(g.title)+'" loading="lazy">':'<div class="im-cover-placeholder"><span>IMHENTAI</span><b>'+esc(g.title)+'</b></div>')+'<div><b>'+esc(g.title)+'</b>'+(g.tags?.length?'<div class="tag-pills">'+g.tags.slice(0,10).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+'<button data-im-open="'+encodeURIComponent(g.href)+'">Read in My Reader</button></div></article>').join('')||'<p>No public galleries were found on this page.</p>';
 $('#imGrid').querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.replaceWith(Object.assign(document.createElement('div'),{className:'im-cover-placeholder',textContent:'Cover unavailable'}))},{once:true}));
}

$('#imApplyFilters').onclick=()=>{imQuery=$('#imTags').value.trim();imCategory=$('#imCategory').value;imLanguage=$('#imLanguage').value;imBrowsePath='';$('#imQuery').value=imQuery;imBrowse(0)};
$('#imClearFilters').onclick=()=>{imQuery='';imCategory='';imLanguage='';imBrowsePath='';$('#imTags').value='';$('#imQuery').value='';$('#imCategory').value='';$('#imLanguage').value='';imBrowse(0)};
function renderImTagLinks(doc){
  const links=[...doc.querySelectorAll('a[href]')].filter(a=>/\/(tag|category|artist|parody|character|language)\//i.test(a.getAttribute('href')||''));
 const seen=new Set();const items=links.filter(a=>{const href=new URL(a.getAttribute('href'),'https://imhentai.xxx').href;if(seen.has(href))return false;seen.add(href);return true}).slice(0,36);
 $('#imTagLinks').innerHTML=items.map(a=>'<a href="#" data-im-filter="'+encodeURIComponent(a.href)+'">'+esc(a.textContent.trim())+'</a>').join('');
}
document.addEventListener('click',e=>{const t=e.target.closest('[data-im-filter]');if(t){e.preventDefault();const u=new URL(decodeURIComponent(t.dataset.imFilter));if(u.origin==='https://imhentai.xxx'){imQuery='';$('#imTags').value='';$('#imQuery').value='';imCategory='';imLanguage='';imBrowsePath=u.pathname+u.search;imBrowse(0)}}});

async function imBrowse(next=0,append=false){
 if(imBusy)return;imBusy=true;imPage=Math.max(0,next);imStatus('Loading IMHentai public listings…');$('#imPrev').disabled=true;$('#imNext').disabled=true;$('#imLoadMore').disabled=true;
 try{
  const params=new URLSearchParams();if(imQuery)params.set('key',imQuery.split(',').map(x=>x.trim()).filter(Boolean).join(','));if(imCategory)params.set(imCategory,'1');if(imLanguage)params.set(imLanguage,'1');params.set('page',String(imPage));const path=imBrowsePath?imBrowsePath+(imBrowsePath.includes('?')?'&':'?')+'page='+imPage:'/search/?'+params.toString();
  const r=await fetch(IM+encodeURIComponent(path),{headers:{Accept:'text/html'}});
  const source=await r.text();
  if(!r.ok)throw Error('IMHentai returned HTTP '+r.status);
  if(/temporarily banned|too many requests|captcha|verify you are human/i.test(source))throw Error('IMHentai is temporarily limiting this request.');
  const doc=new DOMParser().parseFromString(source,'text/html');
  const items=parseImRows(doc);renderIm(items,append);renderImTagLinks(doc);$('#imGrid').dataset.loaded='1';imStatus(imItems.length+' public galleries loaded ('+items.length+' on this page).');
  $('#imPage').textContent='Page '+(imPage+1);$('#imPrev').disabled=imPage===0;
  const nextLink=[...doc.querySelectorAll('a[href]')].find(a=>/next|»|›/i.test(a.textContent.trim())||a.classList.contains('next'));
  $('#imNext').disabled=!nextLink&&!items.length;$('#imLoadMore').disabled=!items.length;$('#imLoadMore').hidden=!items.length;
 }catch(e){if(!append)$('#imGrid').innerHTML='';imStatus(e.message);$('#imLoadMore').disabled=true}
 finally{imBusy=false}
}
$('#imLatest').onclick=()=>{imQuery='';imBrowsePath='';$('#imTags').value='';$('#imQuery').value='';imBrowse(0)};
$('#imSearchForm').onsubmit=e=>{e.preventDefault();imQuery=$('#imQuery').value.trim();imBrowsePath='';$('#imTags').value=imQuery;imBrowse(0)};
$('#imPrev').onclick=()=>{imItems=[];imBrowse(imPage-1)};$('#imNext').onclick=()=>{imItems=[];imBrowse(imPage+1)};$('#imLoadMore').onclick=()=>imBrowse(imPage+1,true);
async function imOpen(url){
 try{
  const u=new URL(url);if(u.origin!=='https://imhentai.xxx'||!/^\x2fgallery\x2f\d+\x2f?$/.test(u.pathname))throw Error('Invalid gallery URL');
  const fetchDoc=async path=>{const r=await fetch(IM+encodeURIComponent(path),{headers:{Accept:'text/html'}});const t=await r.text();if(!r.ok)throw Error('IMHentai returned HTTP '+r.status);return new DOMParser().parseFromString(t,'text/html')};
  const doc=await fetchDoc(u.pathname);const title=doc.querySelector('h1')?.textContent?.trim()||'IMHentai gallery';
  let reader=doc;const readHref=doc.querySelector('div.gthumb a[href]')?.getAttribute('href');
  if(readHref){const ru=new URL(readHref,u.origin);if(ru.origin!==u.origin)throw Error('Unexpected reader host');reader=await fetchDoc(ru.pathname+ru.search)}
  const raw=reader.documentElement.innerHTML;
  const match=raw.match(/g_th\s*=\s*\$\.parseJSON\('([\s\S]*?)'\)/);
  if(!match)throw Error('Public reader image manifest was not found. This gallery may use a changed reader format.');
  const manifest=JSON.parse(match[1].replace(/\\\\'/g,"'").replace(/\\\\\\\\/g,"\\\\"));
  const val=id=>reader.querySelector('#'+id)?.value||doc.querySelector('#'+id)?.value||'';
  const dir=val('image_dir')||val('load_dir'),gid=val('load_id')||val('gallery_id'),galleryId=Number(val('u_id')||val('gallery_id'));
  if(!dir||!gid||!Number.isFinite(galleryId))throw Error('Reader path metadata is missing.');
  const ranges=[[274825,'m1'],[403818,'m2'],[527143,'m3'],[632481,'m4'],[816010,'m5'],[970098,'m6'],[1121113,'m7'],[1259410,'m8'],[1439024,'m9'],[1663755,'m10']];
  const server=ranges.find(([max])=>galleryId<=max)?.[1]||'m11',ext={j:'.jpg',p:'.png',b:'.bmp',g:'.gif',w:'.webp'};
  const pages=Object.entries(manifest).map(([k,v])=>'https://'+server+'.imhentai.xxx/'+String(dir).split('/').map(encodeURIComponent).join('/')+'/'+String(gid).split('/').map(encodeURIComponent).join('/')+'/'+encodeURIComponent(k+(ext[String(v).split(',')[0]]||'.jpg')));
  if(!pages.length)throw Error('No pages found.');
  imReaderItems=pages;imReaderIndex=0;$('#imReaderTitle').textContent=title;imEnterReader();imShowPage();
 }catch(e){imStatus(e.message)}
}
function imShowPage(){
 const src=imReaderItems[imReaderIndex];if(!src)return;
 const box=$('#imReaderPages');box.innerHTML='<div class="im-page-loading">Loading page '+(imReaderIndex+1)+'…</div><img data-original="'+esc(src)+'" src="'+IMIMG+encodeURIComponent(src)+'" alt="Page '+(imReaderIndex+1)+' of '+imReaderItems.length+'" style="display:none">';
 const img=box.querySelector('img');let directTried=false;
 img.onload=()=>{img.style.display='block';box.querySelector('.im-page-loading')?.remove()};
 img.onerror=()=>{if(!directTried){directTried=true;img.src=src;return}box.querySelector('.im-page-loading')?.remove();const err=document.createElement('div');err.className='im-page-error';err.textContent='This page could not be loaded from IMHentai. Try again or move to the next page.';box.appendChild(err)};
 $('#imReaderCounter').textContent=(imReaderIndex+1)+' / '+imReaderItems.length;
 $('#imReaderPrev').disabled=imReaderIndex===0;$('#imReaderNext').disabled=imReaderIndex>=imReaderItems.length-1;
}
function imStopAuto(){if(imAutoTimer){clearInterval(imAutoTimer);imAutoTimer=null}$('#imAuto').textContent='Auto play'}
function imStep(delta){const next=imReaderIndex+delta;if(next<0||next>=imReaderItems.length){if(next>=imReaderItems.length)imStopAuto();return}imReaderIndex=next;imShowPage()}
$('#imReaderPrev').onclick=()=>imStep(-1);$('#imReaderNext').onclick=()=>imStep(1);
$('#imAuto').onclick=()=>{if(imAutoTimer){imStopAuto();return}const seconds=Math.max(1,Number($('#imAutoSeconds').value)||5);$('#imAuto').textContent='Stop auto';imAutoTimer=setInterval(()=>imStep(1),seconds*1000)};
$('#imReaderPages').addEventListener('touchstart',e=>{window.__imTouchX=e.changedTouches[0].screenX},{passive:true});
$('#imReaderPages').addEventListener('touchend',e=>{const dx=e.changedTouches[0].screenX-(window.__imTouchX||0);if(Math.abs(dx)>45)imStep(dx<0?1:-1)},{passive:true});
function imEnterReader(){
 if(imReaderOpen)return;
 imSavedScrollY=window.scrollY||window.pageYOffset||0;
 imReaderOpen=true;
 document.body.classList.add('im-reading');
 document.body.style.position='fixed';
 document.body.style.top=(-imSavedScrollY)+'px';
 document.body.style.left='0';
 document.body.style.right='0';
 document.body.style.width='100%';
 $('#imReader').hidden=false;
}
function imExitReader(){
 if(!imReaderOpen){$('#imReader').hidden=true;return}
 imStopAuto();
 imReaderOpen=false;
 $('#imReader').hidden=true;
 document.body.classList.remove('im-reading');
 document.body.style.position='';
 document.body.style.top='';
 document.body.style.left='';
 document.body.style.right='';
 document.body.style.width='';
 window.scrollTo(0,imSavedScrollY);
}
document.addEventListener('keydown',e=>{if(!imReaderOpen)return;if(e.key==='ArrowRight'||e.key===' ')imStep(1);if(e.key==='ArrowLeft')imStep(-1);if(e.key==='Escape')imExitReader()});
$('#closeImReader').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();imExitReader()});

function drawSaved(){$('#favoriteGrid').innerHTML=favorites.map(g=>'<article class="card"><div><b>'+esc(g.title)+'</b><p>'+esc(g.meta)+'</p><a class="eh-open" href="'+esc(g.href)+'" target="_blank" rel="noopener">Open gallery ↗</a></div></article>').join('')||'<p>No favorites saved.</p>'}
function drawHistory(){$('#historyList').innerHTML=history.map(g=>'<p><a class="eh-open" href="'+esc(g.href)+'" target="_blank" rel="noopener">'+esc(g.title)+'</a></p>').join('')||'<p>No reading history yet.</p>'}
status('Tap Latest galleries to load E-Hentai. This avoids sending a request every time My Reader opens.');
})();