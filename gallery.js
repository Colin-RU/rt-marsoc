(()=>{
 'use strict';
 const endpoint='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/gallery';
 const grid=document.getElementById('photographs'),next=document.getElementById('loadMore'),status=document.getElementById('galleryStatus');
 const featured=[['dusk','Шеврон рейдеров на закате'],['landing','Высадка в пальмовой роще'],['scene','Зона оцепления']].map(([key,title])=>({title,kind:'image',url:'assets/community/'+key+'.png'}));
 const modal=document.getElementById('media'),stage=document.getElementById('player');
 const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
 let cursor=0,version=0,items=[...featured],updated=0,showing=false,loaded=0;
 function view(n){
  cursor=(n+items.length)%items.length;
  const item=items[cursor],video=item.kind==='video';
  showing=true;
  const content=document.createElement(video?'video':'img');
  if(video){content.controls=true;content.playsInline=true;content.muted=true}
  else content.alt=item.title;
  content.src=item.url;
  content.onerror=()=>{if(content.isConnected){content.replaceWith(Object.assign(document.createElement('p'),{textContent:'Файл недоступен. Закройте окно и обновите галерею.'}));updated=0}};
  const line=document.createElement('div');line.className='line';
  line.innerHTML='<button class="square prev" aria-label="Предыдущий материал">'+icon('arrow')+'</button><span></span><button class="square next" aria-label="Следующий материал">'+icon('arrow')+'</button>';
  line.querySelector('span').textContent=item.title+'  ·  '+(cursor+1)+' / '+items.length;
  line.querySelector('.prev').onclick=()=>view(cursor-1);
  line.querySelector('.next').onclick=()=>view(cursor+1);
  stage.replaceChildren(content,line);
  if(!modal.open)modal.showModal()
 }
 modal.addEventListener('keydown',e=>{
  if(!showing||e.target.tagName==='VIDEO')return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();view(cursor+(e.key==='ArrowLeft'?-1:1))}
 });
 modal.addEventListener('close',()=>{if(showing&&Date.now()-updated>720000)load();showing=false});
 function render(){
  const nodes=items.map((item,index)=>{
   const article=document.createElement('div'),button=document.createElement('button'),video=item.kind==='video';
   article.className='shot';button.className='photo';button.type='button';
   button.innerHTML=icon(video?'play':'plus')+'<span></span>';
   button.setAttribute('aria-label',(video?'Посмотреть видео. ':'Увеличить фото. ')+item.title);
   button.querySelector('span').textContent=item.title;
   const picture=document.createElement(video?'video':'img');
   if(video){picture.playsInline=true;picture.muted=true;picture.preload='metadata'}
   else{picture.loading='lazy';picture.alt=item.title}
   picture.src=item.url+(video?'#t=0.1':'');button.prepend(picture);
   button.onclick=()=>view(index);article.append(button);
   if(item.id&&window.RTGallery?.isStaff()){
    const remove=document.createElement('button');remove.className='remove-public';remove.textContent='Удалить';remove.onclick=()=>window.RTGallery.moderate(item.id);article.append(remove)
   }
   return article
  });
  grid.replaceChildren(...nodes)
 }
 async function load(more=false){
  const turn=++version;
  const offset=more?loaded:0;
  next.disabled=true;status.textContent='';
  try{
   const response=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'public',offset}),signal:AbortSignal.timeout(16000)});
   const data=await response.json();
   if(turn!==version)return;
   if(!response.ok||!Array.isArray(data.items))throw Error();
   const fresh=data.items.filter(x=>x.status==='approved'&&typeof x.title==='string'&&typeof x.url==='string'&&x.url.startsWith('https://zksrecaqanxufvhmyvid.supabase.co/storage/v1/object/sign/rt-community/'));
   loaded=offset+data.items.length;
   if(!more)items=[...featured];
   for(const x of fresh)if(!items.some(y=>y.id===x.id))items.push(x);
   updated=Date.now();next.textContent='Показать ещё';next.hidden=data.items.length<12;
   render();
  }catch{
   if(turn===version){status.textContent='Не удалось обновить работы участников.';next.hidden=false;next.textContent='Попробовать снова'}
  }finally{if(turn===version)next.disabled=false}
 }
 next.onclick=()=>load(next.textContent==='Показать ещё');
 window.addEventListener('galleryrefresh',()=>load());
 const observe=()=>{if(!document.hidden&&Date.now()-updated>720000&&!showing)load()};
 document.addEventListener('visibilitychange',observe);
 render();
 if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{if(e.isIntersecting)observe()},{rootMargin:'400px'}).observe(grid);
 else load()
})();
