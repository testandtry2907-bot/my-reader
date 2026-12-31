export async function onRequest({request}) {
 const url=new URL(request.url); const raw=url.searchParams.get('url');
 if(!raw) return new Response('Missing image URL',{status:400});
 let target; try{target=new URL(raw)}catch{return new Response('Invalid URL',{status:400})}
 if(target.protocol!=='https:' || !['uploads.mangadex.org','mangadex.org'].includes(target.hostname)) return new Response('Host not allowed',{status:403});
 const upstream=await fetch(target.toString(),{headers:{'Referer':'https://mangadex.org/'},cf:{cacheTtl:86400,cacheEverything:true}});
 const headers=new Headers(upstream.headers); headers.set('Access-Control-Allow-Origin','*'); headers.set('Cache-Control','public, max-age=86400');
 return new Response(upstream.body,{status:upstream.status,headers});
}
