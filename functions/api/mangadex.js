const UPSTREAM='https://api.mangadex.org';
export async function onRequest({request}) {
 const url=new URL(request.url);
 const path=url.searchParams.get('path');
 if(!path || !path.startsWith('/') || path.startsWith('//') || path.includes('..')) return new Response('Invalid API path',{status:400});
 const target=new URL(UPSTREAM+path);
 for(const [key,value] of url.searchParams.entries()) if(key!=='path') target.searchParams.append(key,value);
 const response=await fetch(target.toString(),{headers:{'Accept':'application/json','User-Agent':'MyReader/0.1 personal-reader'},cf:{cacheTtl:60,cacheEverything:true}});
 const headers=new Headers(response.headers); headers.set('Access-Control-Allow-Origin','*'); headers.set('Cache-Control','public, max-age=60');
 return new Response(response.body,{status:response.status,headers});
}
