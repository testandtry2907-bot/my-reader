(()=>{'use strict';const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];let current=null,chapters=[],pageUrls=[],chapterAt=0,fit=true;let fav=JSON.parse(localStorage.getItem('mr-favorites')||'[]'),history=JSON.parse(localStorage.getItem('mr-history')||'[]');const API='/api/mangadex?path=',IMG='/api/md-image?url=';const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const name=m=>m.attributes.title?.en||Object.values(m.attributes.title||{})[0]||'Untitled';const cover=m=>{const x=m.relationships?.find(r=>r.type==='cover_art');return x?.attributes?.fileName?'https://uploads.mangadex.org/covers/'+m.id+'/'+x.attributes.fileName+'.256.jpg':''};function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;setTimeout(()=>$('#toast').hidden=true,2800)}async function get(path){const r=await fetch(API+encodeURIComponent(path));if(!r.ok)throw Error('MangaDex returned '+r.status);return r.json()}function card(m){const img=cover(m);return '<article class="card"><img src="'+img+'" alt="" loading="lazy"><div><b>'+esc(name(m))+'</b><p>'+esc(m.attributes.status||'')+'</p><button data-detail="'+m.id+'">Details</button><button data-fav="'+m.id+'">'+(fav.includes(m.id)?'♥':'♡')+'</button></div></article>'}function draw(list,target){$(target).innerHTML=list.map(card).join('')||'<p>No results found.</p>'}function tab(id){$$('main section').forEach(s=>s.hidden=s.id!==id);$$('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));if(id==='library')showFav();if(id==='history')showHistory();if(id==='ehentai'&&!ehLoaded)ehBrowse('/');if(id==='imhentai'&&!imLoaded)imBrowse('/home/')}$$('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));const EH='/api/ehentai?path=';
let ehLoaded=false;
async function ehBrowse(path='/'){
  $('#ehStatus').textContent='Loading public E-Hentai listings…';
  try{
    const response=await fetch(EH+encodeURIComponent(path),{headers:{Accept:'text/html'}});
    if(!response.ok)throw Error('E-Hentai returned HTTP '+response.status);
    const source=await response.text();
    if(!source.includes('itg')&&!source.includes('gtr'))throw Error('The public gallery listing was not available. The site may be temporarily unavailable or require a normal browser session.');
    const doc=new DOMParser().parseFromString(source,'text/html');
    const rows=[...doc.querySelectorAll('table.itg tr.gtr0, table.itg tr.gtr1, tr.gtr0, tr.gtr1')];
    const items=rows.map(row=>{
      const a=[...row.querySelectorAll('a[href]')].find(x=>/\/g\/\d+\/[a-z0-9]+/i.test(x.getAttribute('href')||''));
      if(!a)return null;
      const href=new URL(a.getAttribute('href'), 'https://e-hentai.org').href;
      const title=(a.textContent||'').trim()||'Untitled gallery';
      const image=row.querySelector('img');
      let thumb=image?.getAttribute('data-src')||image?.getAttribute('src')||'';
      if(!thumb){const el=row.querySelector('[style*="background"]');const m=(el?.getAttribute('style')||'').match(/url\\(["']?(.*?)["']?\\)/i);if(m)thumb=m[1];}
      if(thumb)thumb=new URL(thumb,'https://e-hentai.org').href;
      const meta=(row.innerText||'').replace(/\\s+/g,' ').trim();
      return {href,title,thumb,meta};
    }).filter(Boolean);
    $('#ehGrid').innerHTML=items.map(x=>'<article class="card">'+(x.thumb?'<img src="'+IMIMG+encodeURIComponent(x.thumb)+'" alt="" loading="lazy">':'<div class="eh-placeholder">E-Hentai gallery</div>')+'<div><b>'+esc(x.title)+'</b><p>'+esc(x.meta.slice(0,150))+'</p><a class="eh-open" href="'+esc(x.href)+'" target="_blank" rel="noopener noreferrer">Open gallery ↗</a></div></article>').join('')||'<p>No public galleries could be parsed from this page.</p>';
    $('#ehStatus').textContent=items.length+' public gallery entries found. Listing provided by E-Hentai.';
    ehLoaded=true;
  }catch(err){$('#ehStatus').textContent=err.message;}
}
$('#ehLatest').onclick=()=>ehBrowse('/');
$('#ehSearchForm').onsubmit=e=>{e.preventDefault();const q=$('#ehQuery').value.trim();if(q)ehBrowse('/?f_search='+encodeURIComponent(q));};
const IM='/api/imhentai?path=',IMIMG='/api/im-image?url=';
let imLoaded=false;
async function imBrowse(path='/'){
  $('#imStatus').textContent='Loading public IMHentai listings…';
  try{
    const response=await fetch(IM+encodeURIComponent(path),{headers:{Accept:'text/html'}});
    if(!response.ok)throw Error('IMHentai returned HTTP '+response.status);
    const source=await response.text();
    if(/temporarily banned|too many requests|captcha|verify you are human/i.test(source))throw Error('IMHentai is currently limiting or challenging this request. Try again later from the normal website.');
    const doc=new DOMParser().parseFromString(source,'text/html');
    const nodes=[...doc.querySelectorAll('h2.gallery_title a[href]')];
    const seen=new Set();
    const items=nodes.map(a=>{
      const href=new URL(a.getAttribute('href'), 'https://imhentai.xxx').href;
      if(!/^https:\/\/imhentai\.xxx\/gallery\/\d+\/?$/i.test(href)||seen.has(href))return null;
      seen.add(href);
      let card=a;
      for(let n=0;n<5&&card&&!card.querySelector('img');n++)card=card.parentElement;
      card=card||a.parentElement;
      const img=card?.querySelector('img');
      const imageLink=img?.closest('a[href*="/gallery/"]');
      const title=(a.getAttribute('title')||a.getAttribute('aria-label')||img?.getAttribute('alt')||imageLink?.getAttribute('title')||card?.querySelector('[title]')?.getAttribute('title')||card?.innerText||a.textContent||'Gallery').replace(/\s+/g,' ').trim().slice(0,220);
      let thumb=img?.getAttribute('data-src')||img?.getAttribute('data-lazy-src')||img?.getAttribute('data-original')||img?.getAttribute('src')||'';
      if(!thumb&&img?.getAttribute('srcset'))thumb=img.getAttribute('srcset').split(',')[0].trim().split(' ')[0];
      if(thumb){try{thumb=new URL(thumb,'https://imhentai.xxx').href;}catch{thumb='';}}
      return {href,title,thumb};
    }).filter(Boolean);
    $('#imGrid').innerHTML=items.map(x=>'<article class="card">'+(x.thumb?'<img src="'+IMIMG+encodeURIComponent(x.thumb)+'" data-fallback="'+esc(x.thumb)+'" alt="Gallery cover" loading="lazy" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.dataset.fallback=\'\';}">':'<div class="eh-placeholder">IMHentai gallery</div>')+'<div><b>'+esc(x.title)+'</b><button data-im-gallery="'+esc(x.href)+'">Read in My Reader</button></div></article>').join('')||'<p>No gallery links were detected in the returned page. Try the Latest galleries button once; if this repeats, the site may have changed its public page layout.</p>';
    $('#imStatus').textContent=items.length+' public gallery links detected.';
    imLoaded=true;
  }catch(err){$('#imStatus').textContent=err.message;}
}
async function imOpenGallery(url){
  $('#imStatus').textContent='Loading gallery details…';
  try{
    const galleryUrl=new URL(url,'https://imhentai.xxx');
    if(galleryUrl.origin!=='https://imhentai.xxx'||!/^\/gallery\/\d+\/?$/.test(galleryUrl.pathname))throw Error('Invalid gallery URL');
    const getPage=async path=>{
      const response=await fetch(IM+encodeURIComponent(path),{headers:{Accept:'text/html'}});
      if(!response.ok)throw Error('IMHentai returned HTTP '+response.status);
      const text=await response.text();
      if(/temporarily banned|too many requests|captcha|verify you are human/i.test(text))throw Error('IMHentai is rate-limiting this request. Please wait and try later.');
      return new DOMParser().parseFromString(text,'text/html');
    };
    const doc=await getPage(galleryUrl.pathname);
    const title=doc.querySelector('h1')?.textContent?.trim()||'IMHentai gallery';
    const subtitle=doc.querySelector('p.subtitle')?.textContent?.trim()||'';
    const input=id=>doc.querySelector('input#'+id)?.value||'';
    let loadDir=input('load_dir'),loadId=input('load_id'),galleryId=Number(input('gallery_id'));
    const readerUrl=doc.querySelector('div.gthumb a[href]')?.getAttribute('href');
    let readerDoc=doc;
    if(readerUrl){
      const u=new URL(readerUrl,galleryUrl.origin);
      if(u.origin!==galleryUrl.origin)throw Error('Reader host does not match the public gallery host.');
      readerDoc=await getPage(u.pathname+u.search);
      loadDir=readerDoc.querySelector('#image_dir')?.value||loadDir;
      loadId=readerDoc.querySelector('#load_id')?.value||readerDoc.querySelector('#gallery_id')?.value||loadId;
      galleryId=Number(readerDoc.querySelector('#u_id')?.value||galleryId);
    }
    const html=readerDoc.documentElement.innerHTML;
    const match=html.match(/g_th\s*=\s*\$\.parseJSON\('([\s\S]*?)'\)/);
    if(!match)throw Error('Gallery metadata loaded, but its public reader image manifest was not found.');
    let manifest;
    try{manifest=JSON.parse(match[1].replace(/\\'/g,"'").replace(/\\\\/g,"\\"));}
    catch{throw Error('The reader image manifest could not be parsed.');}
    if(!loadDir||!loadId||!Number.isFinite(galleryId))throw Error('The reader page did not provide the required public image path metadata.');
    const ranges=[[274825,'m1'],[403818,'m2'],[527143,'m3'],[632481,'m4'],[816010,'m5'],[970098,'m6'],[1121113,'m7'],[1259410,'m8'],[1439024,'m9'],[1663755,'m10']];
    const server=ranges.find(([max])=>galleryId<=max)?.[1]||'m11';
    const ext={j:'.jpg',p:'.png',b:'.bmp',g:'.gif',w:'.webp'};
    const pages=Object.entries(manifest).map(([key,value])=>{
      const type=String(value).split(',')[0];
      return 'https://'+server+'.imhentai.xxx/'+encodeURIComponent(loadDir)+'/'+encodeURIComponent(loadId)+'/'+encodeURIComponent(key+(ext[type]||'.jpg'));
    });
    if(!pages.length)throw Error('No page images were listed for this gallery.');
    $('#imReaderTitle').textContent=title;
    $('#imReaderStatus').textContent=[subtitle,pages.length+' pages'].filter(Boolean).join(' · ');
    $('#imReaderPages').innerHTML=pages.map((src,n)=>'<img src="'+IMIMG+encodeURIComponent(src)+'" loading="'+(n<2?'eager':'lazy')+'" alt="Page '+(n+1)+'" onerror="this.alt=\'Image unavailable\';this.classList.add(\'image-error\')">').join('');
    $('#imReader').hidden=false;
    $('#imStatus').textContent='Opened inside My Reader.';
  }catch(err){$('#imStatus').textContent=err.message;}
}
$('#imLatest').onclick=()=>imBrowse('/home/');
$('#imSearchForm').onsubmit=e=>{e.preventDefault();const q=$('#imQuery').value.trim();if(q)imBrowse('/search/?key='+encodeURIComponent(q));};
async function latest(){ $('#latestStatus').textContent='Loading MangaDex…';try{const d=await get('/manga?limit=24&order[latestUploadedChapter]=desc&contentRating[]=safe&contentRating[]=suggestive&includes[]=cover_art');draw(d.data||[],'#latestGrid');$('#latestStatus').textContent='Content provided by MangaDex.'}catch(e){$('#latestStatus').textContent=e.message+' — deploy the Cloudflare Pages functions to enable online access.'}}$('#latest').onclick=latest;$('#searchForm').onsubmit=async e=>{e.preventDefault();$('#searchStatus').textContent='Searching…';try{const q=new URLSearchParams({title:$('#query').value,limit:'24'});q.append('contentRating[]','safe');q.append('contentRating[]','suggestive');q.append('includes[]','cover_art');const d=await get('/manga?'+q.toString());draw(d.data||[],'#results');$('#searchStatus').textContent=(d.data||[]).length+' results from MangaDex'}catch(err){$('#searchStatus').textContent=err.message}};async function details(id){try{const d=await get('/manga/'+id+'?includes[]=cover_art');current=d.data;const f=await get('/manga/'+id+'/feed?limit=100&order[chapter]=desc&translatedLanguage[]=en&includes[]=scanlation_group');chapters=f.data||[];const desc=current.attributes.description?.en||'No description available.';$('#detailBody').innerHTML='<img class="detailCover" src="'+cover(current)+'"><h2>'+esc(name(current))+'</h2><p>'+esc(desc)+'</p><p class="muted">'+esc((current.attributes.tags||[]).map(t=>t.attributes.name.en).join(' · '))+'</p><h3>English chapters</h3>'+chapters.map((c,i)=>{const g=c.relationships?.find(r=>r.type==='scanlation_group')?.attributes?.name||'Group not listed';return '<div class="chapter"><span>Chapter '+esc(c.attributes.chapter||'?')+' '+esc(c.attributes.title||'')+'<small class="muted">Scanlation: '+esc(g)+'</small></span><button data-chapter="'+i+'">Read</button></div>'}).join('');$('#detail').hidden=false}catch(e){toast(e.message)}}document.addEventListener('click',e=>{const imAnchor=e.target.closest('#imGrid a[href*="/gallery/"]');if(imAnchor){e.preventDefault();imOpenGallery(imAnchor.href);}const ig=e.target.closest('[data-im-gallery]');if(ig)imOpenGallery(ig.dataset.imGallery);const d=e.target.closest('[data-detail]');if(d)details(d.dataset.detail);const f=e.target.closest('[data-fav]');if(f){fav=fav.includes(f.dataset.fav)?fav.filter(x=>x!==f.dataset.fav):fav.concat(f.dataset.fav);localStorage.setItem('mr-favorites',JSON.stringify(fav));showFav()}const c=e.target.closest('[data-chapter]');if(c)readChapter(+c.dataset.chapter)});$('#closeDetail').onclick=()=>$('#detail').hidden=true;$('#closeImReader').onclick=()=>$('#imReader').hidden=true;async function readChapter(i){chapterAt=i;const ch=chapters[i];try{const d=await get('/at-home/server/'+ch.id);const base=d.baseUrl+'/data/'+d.chapter.hash+'/';pageUrls=(d.chapter.data||[]).map(x=>base+x);const group=ch.relationships?.find(r=>r.type==='scanlation_group')?.attributes?.name||'Group not listed';$('#readerTitle').textContent='Chapter '+(ch.attributes.chapter||'?')+' · Scanlation: '+group;$('#pages').innerHTML=pageUrls.map((u,n)=>'<img src="'+u+'" loading="'+(n<3?'eager':'lazy')+'" alt="Page '+(n+1)+'">').join('');$('#pageCount').textContent=pageUrls.length+' pages';$('#detail').hidden=true;$('#reader').hidden=false;history=[{id:current.id,title:name(current),chapter:ch.attributes.chapter||'?',cover:cover(current),at:Date.now()},...history.filter(x=>x.id!==current.id||x.chapter!==ch.attributes.chapter)].slice(0,60);localStorage.setItem('mr-history',JSON.stringify(history))}catch(e){toast('Chapter loading failed: '+e.message)}}$('#closeReader').onclick=()=>$('#reader').hidden=true;$('#readerMode').onclick=()=>{fit=!fit;$('#pages').classList.toggle('fit',fit);$('#readerMode').textContent=fit?'Fit width':'Original'};$('#prev').onclick=()=>chapterAt>0&&readChapter(chapterAt-1);$('#next').onclick=()=>chapterAt+1<chapters.length&&readChapter(chapterAt+1);function showFav(){const ids=fav;$('#favorites').innerHTML='<p class="muted">Open a manga and tap its heart to save it here.</p>';if(!ids.length)return;get('/manga?ids[]='+ids.join('&ids[]=')+'&includes[]=cover_art').then(d=>draw(d.data||[],'#favorites')).catch(()=>{})}function showHistory(){$('#historyList').innerHTML=history.map(x=>'<div class="chapter"><span>'+esc(x.title)+' · Ch. '+esc(x.chapter)+'</span><img width="42" src="'+x.cover+'"></div>').join('')||'<p>No reading history yet.</p>'}latest()})();