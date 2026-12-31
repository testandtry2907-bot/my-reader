(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const EH='/api/ehentai?path=',EHIMG='/api/eh-image?url=';
let page=0,query='',busy=false;
let favorites=JSON.parse(localStorage.getItem('mr-eh-favorites')||'[]');
let history=JSON.parse(localStorage.getItem('mr-eh-history')||'[]');
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(s){$('#ehStatus').textContent=s}
function tab(id){$$('main section').forEach(x=>x.hidden=x.id!==id);$$('nav button').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));if(id==='favorites')drawSaved();if(id==='history')drawHistory()}
$$('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function parseGalleryRows(doc){
 const rows=[...doc.querySelectorAll('table.itg tr.gtr0,table.itg tr.gtr1,tr.gtr0,tr.gtr1')];
 return rows.map(row=>{
  const a=[...row.querySelectorAll('a[href]')].find(x=>/\/g\/\d+\/[a-f0-9]+/i.test(x.getAttribute('href')||''));
  if(!a)return null;
  const href=new URL(a.getAttribute('href'),'https://e-hentai.org').href;
  const image=row.querySelector('.glthumb img,img');
  let thumb=image?.getAttribute('data-src')||image?.getAttribute('data-lazy-src')||image?.getAttribute('src')||'';
  if(thumb){try{thumb=new URL(thumb,'https://e-hentai.org').href}catch{thumb=''}}
  const title=(a.getAttribute('title')||a.textContent||row.querySelector('.glname')?.textContent||'Untitled gallery').replace(/\s+/g,' ').trim();
  const meta=(row.innerText||'').replace(/\s+/g,' ').trim();
  return {href,title,thumb,meta};
 }).filter(Boolean);
}
function render(items){
 $('#ehGrid').innerHTML=items.map((g,i)=>{
  const key=encodeURIComponent(g.href);
  return '<article class="card">'+(g.thumb?'<img src="'+EHIMG+encodeURIComponent(g.thumb)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'<div class="eh-placeholder">E-Hentai</div>')+'<div><b>'+esc(g.title)+'</b><p>'+esc(g.meta.slice(0,180))+'</p><button data-open="'+key+'">Details</button><button data-fav="'+key+'">'+(favorites.some(x=>x.href===g.href)?'♥':'♡')+'</button></div></article>'
 }).join('')||'<p>No galleries were found on this page.</p>';
}
async function browse(nextPage=0){
 if(busy)return;busy=true;page=Math.max(0,nextPage);status('Loading E-Hentai public listings…');
 $('#ehPrev').disabled=true;$('#ehNext').disabled=true;
 try{
  const path=(query?'/?f_search='+encodeURIComponent(query)+'&page='+page:'/?page='+page);
  const response=await fetch(EH+encodeURIComponent(path),{headers:{Accept:'text/html'}});
  const source=await response.text();
  if(response.status===429||/temporarily banned due to an excessive request rate|IP address has been temporarily banned/i.test(source))throw Error('E-Hentai has temporarily rate-limited the server connection. My Reader will not bypass that restriction. Please wait until E-Hentai restores access.');
  if(!response.ok)throw Error('E-Hentai returned HTTP '+response.status);
  const doc=new DOMParser().parseFromString(source,'text/html');
  const items=parseGalleryRows(doc);
  render(items);
  status(items.length+' public galleries found.');
  $('#ehPage').textContent='Page '+(page+1);
  $('#ehPrev').disabled=page===0;
  const hasNext=!!doc.querySelector('a[href*="page='+(page+1)+'"]')||items.length>=25;
  $('#ehNext').disabled=!hasNext;
 }catch(e){$('#ehGrid').innerHTML='';status(e.message)}
 finally{busy=false}
}
$('#ehLatest').onclick=()=>{query='';$('#ehQuery').value='';browse(0)};
$('#ehSearchForm').onsubmit=e=>{e.preventDefault();query=$('#ehQuery').value.trim();browse(0)};
$('#ehPrev').onclick=()=>browse(page-1);$('#ehNext').onclick=()=>browse(page+1);
function showDetail(g){
 $('#ehDetailTitle').textContent=g.title;$('#ehDetailMeta').textContent=g.meta;
 $('#ehDetailTags').innerHTML='';
 $('#ehDetailStatus').textContent='Gallery details and tags require a normally accessible gallery page.';
 $('#ehOriginal').href=g.href;$('#ehDetail').hidden=false;
 history=[{title:g.title,href:g.href,at:Date.now()},...history.filter(x=>x.href!==g.href)].slice(0,60);
 localStorage.setItem('mr-eh-history',JSON.stringify(history));
}
document.addEventListener('click',e=>{
 const open=e.target.closest('[data-open]');if(open){const href=decodeURIComponent(open.dataset.open);const card=open.closest('.card');const g={href,title:card.querySelector('b')?.textContent||'Gallery',meta:card.querySelector('p')?.textContent||''};showDetail(g)}
 const fav=e.target.closest('[data-fav]');if(fav){const href=decodeURIComponent(fav.dataset.fav);const card=fav.closest('.card');const item={href,title:card.querySelector('b')?.textContent||'Gallery',meta:card.querySelector('p')?.textContent||''};favorites=favorites.some(x=>x.href===href)?favorites.filter(x=>x.href!==href):[item,...favorites];localStorage.setItem('mr-eh-favorites',JSON.stringify(favorites));fav.textContent=favorites.some(x=>x.href===href)?'♥':'♡'}
});
$('#closeEhDetail').onclick=()=>$('#ehDetail').hidden=true;
function drawSaved(){$('#favoriteGrid').innerHTML=favorites.map(g=>'<article class="card"><div><b>'+esc(g.title)+'</b><p>'+esc(g.meta)+'</p><a class="eh-open" href="'+esc(g.href)+'" target="_blank" rel="noopener">Open gallery ↗</a></div></article>').join('')||'<p>No favorites saved.</p>'}
function drawHistory(){$('#historyList').innerHTML=history.map(g=>'<p><a class="eh-open" href="'+esc(g.href)+'" target="_blank" rel="noopener">'+esc(g.title)+'</a></p>').join('')||'<p>No reading history yet.</p>'}
browse(0);
})();