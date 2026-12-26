'use strict';
// Non-critical styles must never hold up the first paint. Inline handlers
// are disabled by the content security policy, so activate them here.
for(const sheet of document.querySelectorAll('link[rel="stylesheet"][media="print"]')){
 const apply=()=>{sheet.media='all'};
 sheet.addEventListener('load',apply,{once:true});
 if(sheet.sheet)apply()
}
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let guide=[];
let slide=0;
const captions={hero:'Ночные учения морской пехоты США',coast:'Морские пехотинцы на побережье',team:'Учения Raven, Нэшвилл',hangar:'Совместные занятия в ангаре',training:'Учения в Южной Корее',climb:'Marine Raiders на морских учениях',dive:'Учения Caribbean Coastal Warrior',jump:'Учения в Филиппинском море',swim:'Центр подготовки Marine Raiders',course:'Занятия на базе Кэмп-Хансен'};
const scenes=['hero','coast','team','jump'];
const menu=$('#menuToggle'), media=$('#media'), join=$('#join'), player=$('#player');
const unitNav=$('#unitNav'), unitToggle=$('#unitToggle');
function setUnitMenu(open){unitToggle.setAttribute('aria-expanded',String(open))}
function setMenu(open){
 menu.setAttribute('aria-expanded',String(open));
 $('#navigation').classList.toggle('open',open);
 if(!open)setUnitMenu(false)
}
menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true');
unitToggle.onclick=()=>setUnitMenu(unitToggle.getAttribute('aria-expanded')!=='true');
unitNav.addEventListener('focusout',e=>{if(!unitNav.contains(e.relatedTarget))setUnitMenu(false)});
document.addEventListener('click',e=>{if(!menu.contains(e.target)&&!unitToggle.contains(e.target))setMenu(false)});
const film=$('#heroFilm'),motion=$('#motion');
const connection=navigator.connection;
const lowBandwidth=()=>connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType);
let stopped=reduce.matches||lowBandwidth(),autoReady=false;
let inFrame=!('IntersectionObserver' in window),blocked=false,filmTimer,manualFilm=false;
function canPlayFilm(){
 return slide===0&&!stopped&&inFrame&&!document.hidden&&!$('#homeView').hidden&&!document.querySelector('dialog[open]')&&
  !restrictedPage()&&(manualFilm||(!checkingSession&&!window.RTGallery?.recovering()))
}
function motionLabel(){
 const running=slide===0&&!film.paused;
 const label=running?'Приостановить фоновое видео':'Включить фоновое видео';
 motion.setAttribute('aria-label',label);
 motion.title=label;
 motion.querySelector('use').setAttribute('href',running?'#pause':'#play');
}
function syncFilm(immediate=false){
 clearTimeout(filmTimer);
 if(!canPlayFilm()){
  film.pause();
  if(slide!==0)film.classList.remove('ready');
 }else if(!blocked&&film.paused){
  if(immediate!==true&&!film.hasAttribute('src')){
   if(!autoReady){motionLabel();return}
   filmTimer=setTimeout(()=>syncFilm(true),900);
   motionLabel();
   return
  }
  film.muted=true;
  if(!film.hasAttribute('src'))film.src=film.dataset.src;
  film.play().catch(err=>{
   if(err.name!=='AbortError'&&film.paused){blocked=true;film.classList.remove('ready')}
   motionLabel();
  });
 }
 motionLabel();
}
film.addEventListener('playing',()=>{
 if(!canPlayFilm()){film.pause();return}
 film.classList.add('ready');motionLabel()
});
film.addEventListener('pause',motionLabel);
film.addEventListener('error',()=>{film.classList.remove('ready');motion.hidden=true});
motion.hidden=false;
// Wait for the first screen before starting the background transfer.
// The play button is available even when automatic playback is skipped.
function enableAutoplay(){
 autoReady=performance.now()<3000&&!lowBandwidth();
 syncFilm()
}
if(document.readyState==='complete')queueMicrotask(enableAutoplay);
else window.addEventListener('load',enableAutoplay,{once:true});
// Native lazy loading can request images several screens down on a slow link.
// Wait until each section approaches the viewport before starting its transfer.
function showArtwork(element){
 element.classList.add('in-view');
 for(const image of element.querySelectorAll('img[data-preview]')){
  image.src=image.dataset.preview;
  delete image.dataset.preview
 }
}
const artwork=$$('.enlist, .about-image, .tile');
if('IntersectionObserver' in window){
 const nearby=new IntersectionObserver((entries,observer)=>{
  for(const entry of entries)if(entry.isIntersecting){
   showArtwork(entry.target);observer.unobserve(entry.target)
  }
 },{rootMargin:'64px'});
 artwork.forEach(element=>nearby.observe(element))
}else artwork.forEach(showArtwork);
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>{
  inFrame=entry.isIntersecting&&entry.intersectionRatio>=0.3;syncFilm()
 },{threshold:[0,0.3]}).observe($('.hero'))
}
const dialogObserver=new MutationObserver(syncFilm);
[media,join].forEach(el=>dialogObserver.observe(el,{attributes:true,attributeFilter:['open']}));
reduce.addEventListener('change',()=>{stopped=reduce.matches||lowBandwidth();syncFilm()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)blocked=false;syncFilm()});
window.addEventListener('pageshow',syncFilm);
function selectScene(index){
 slide=(index+scenes.length)%scenes.length;
 const next=scenes[slide],img=$('#scene');
 img.classList.remove('changed');img.alt=captions[next];
 img.onload=()=>img.classList.add('changed');
 const small=img.parentElement.querySelector('source');
 if(small)small.media=next==='hero'?'(max-width: 700px)':'not all';
 img.src=next==='jump'?'assets/jump.jpg':'assets/home/'+next+'.webp';
 $('#num').textContent=pad(slide+1);
 $('#position').style.width=(slide+1)*25+'%';
 syncFilm();
}
$$('[data-step]').forEach(b=>b.onclick=()=>selectScene(slide+Number(b.dataset.step)));
motion.onclick=()=>{
 stopped=slide===0&&!film.paused;
 manualFilm=!stopped;
 blocked=false;
 if(slide!==0)selectScene(0);
 syncFilm(true)
};
function showVideo(full=false){
 player.innerHTML='<video controls playsinline autoplay muted poster="assets/'+(full?'swim':'team')+'.jpg" src="assets/'+(full?'film.mp4':'marsoc.mp4?v=3')+'"></video>'+
 '<div class="line"><span>'+(full?'Marine Raiders · Подводная подготовка, 01:14':'MARSOC · Фрагменты без звука, 00:25')+'</span><button class="textlink" id="switchVideo">'+(full?'Короткий ролик':'Полное видео')+icon('play')+'</button></div>';
 $('#switchVideo').onclick=()=>showVideo(!full);
 if(!media.open)media.showModal();
 const v=$('#player video');
 v.play().catch(()=>{});
 v.onerror=()=>{v.outerHTML='<p style="padding:64px 32px"><a rel="noopener" target="_blank" href="https://www.dvidshub.net/video/'+(full?'939864/b-roll-marine-raiders-conduct-dive-training':'916194/marsoc-command-video')+'">Открыть видео на DVIDS ↗</a></p>'}
}
$$('[data-film]').forEach(b=>b.onclick=()=>showVideo(true));
media.onclose=()=>{player.replaceChildren()};
$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
[media,join].forEach(box=>box.addEventListener('click',e=>{
 const r=box.getBoundingClientRect();
 if(e.target===box&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))box.close()
}));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(unitToggle.getAttribute('aria-expanded')==='true')unitToggle.focus();
  else if(menu.getAttribute('aria-expanded')==='true')menu.focus();
  setMenu(false)
 }
});
const form=$('#candidate'), feedback=$('#feedback'), send=form.querySelector('button[type="submit"]');
const memberCode=$('#memberCode'), joinTitle=$('#joinTitle');
const fields=$('#fields'), discordCheck=$('#confirm');
let applicantId='',busy=false,unseenReceipt=false,application=null;
function syncJoinFields(){
 fields.hidden=!!application;
 fields.disabled=busy||!!application;
 discordCheck.hidden=!application;
 discordCheck.disabled=busy||!application;
 send.disabled=busy;
 send.querySelector('span').textContent=application?'Отправить заявку':'Получить код в Discord'
}
function showReceipt(ref='',notified=true){
 application=null;
 form.elements.code.value='';
 syncJoinFields();
 form.hidden=!!ref;
 unseenReceipt=!!ref&&!join.open;
 $('#done').hidden=!ref;
 $('#receipt').textContent=ref;
 $('#delivery').textContent=!ref?'':notified
  ?'передана на рассмотрение RT Team. Бот опубликовал уведомление в канале «запрос-роли».'
  :'сохранена. Уведомление для RT Team в очереди. Сохраните номер заявки. Повторно отправлять анкету не нужно.';
 joinTitle.textContent=!ref?'Заявка на вступление':notified?'Заявка отправлена':'Заявка в очереди';
 join.scrollTop=0;
 if(join.open)joinTitle.focus({preventScroll:true})
}
function setJoinError(message='',member=false){
 feedback.textContent=message;
 memberCode.hidden=!member;
 send.hidden=member
}
$$('[data-join]').forEach(b=>b.onclick=()=>{
 if(join.open||window.RTGallery?.active())return;
 window.RTGallery?.chooseGuest?.();
 if(form.hidden&&!unseenReceipt){
  showReceipt();
  form.elements.uid.value=applicantId
 }
 join.showModal();
 unseenReceipt=false;
 join.scrollTop=0;
 if(application&&!busy)form.elements.code.focus({preventScroll:true})
});
$('.backToForm').onclick=()=>{
 if(busy)return;
 setJoinError();
 showReceipt()
};
form.elements.uid.addEventListener('input',()=>setJoinError());
$$('[data-enter-code]').forEach(b=>b.onclick=()=>{
 if(busy)return;
 if(!window.RTGallery?.openCode){
  showReceipt();
  setJoinError('Не удалось открыть вход. Обновите страницу.');
  feedback.scrollIntoView({block:'nearest'});
  return
 }
 const uid=form.hidden?applicantId:form.elements.uid.value.trim();
 join.close();
 window.RTGallery.openCode(/^[1-9][0-9]{16,19}$/.test(uid)?uid:'')
});
const messages={
 invalid:'Проверьте заполнение полей. Используйте обычный текст без ссылок и массовых упоминаний.',
 membership:'Проверьте свой Discord ID. Вступите в Discord RT и примите правила сервера перед отправкой заявки.',
 dm:'Разрешите личные сообщения от участников сервера RT и повторите отправку через 65 секунд.',
 member:'У вас уже есть доступ. Введите код из Discord или запросите новый. Повторно заполнять анкету не нужно.',
 existing:'Вы уже отправили анкету. Проверьте личные сообщения Discord. Новую заявку можно подать после рассмотрения предыдущей и не раньше чем через 12 часов после отправки.',
 code:'Проверьте шесть цифр из последнего сообщения о проверке Discord ID. Код действует 10 минут, доступно пять попыток. Вернитесь к анкете, чтобы получить новый код.',
 rate:'Слишком много попыток. Между запросами кода нужно подождать 65 секунд. Если лимит исчерпан, попробуйте позже.',
 discord:'Не удалось связаться с Discord. Проверьте личные сообщения и повторите позже.',
 origin:'Откройте форму на сайте RT MARSOC и повторите попытку.',
 service:'Сервис временно недоступен. Ответы остались в форме. Попробуйте ещё раз или обратитесь в Discord к RT Team.'
};
form.onsubmit=async e=>{
 e.preventDefault(); if(busy||form.hidden||send.hidden)return;
 const data=Object.fromEntries(new FormData(form)),checking=!application;
 if(checking){
  if(data.website||data.consent!=='on'||!data.experience||!/^[1-9][0-9]{16,19}$/.test(data.uid)||BigInt(data.uid)>=18446744073709551616n){
   setJoinError(messages.invalid);return
  }
  for(const k of ['nick','schedule','about']){
   data[k]=data[k].trim();
   if(data[k].length<(k==='about'?10:2)||/(https?:|discord\.gg|www\.|@everyone|@here)/i.test(data[k])){
    setJoinError(messages.invalid); return
   }
  }
 }else if(!/^[0-9]{6}$/.test(data.code)){
  setJoinError(messages.code);return
 }
 // Bind the form to the Discord ID that requested this challenge. No answers leave the browser until submission.
 const body=checking?{action:'code',uid:data.uid,website:''}:{...application,action:'submit',code:data.code};
 busy=true;syncJoinFields();setJoinError();
 send.querySelector('span').textContent=checking?'Запрашиваем код…':'Отправляем…';
 try{
  const res=await fetch('https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/recruit',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  const payload=await res.json();
  if(window.RTGallery?.active())return;
  if(!res.ok||!payload.ok)throw Error(payload.error||'service');
  if(checking&&payload.session){
   application={...data,consent:true,session:payload.session};
   joinTitle.textContent='Подтвердите Discord ID';
   join.scrollTop=0
  }else if(!checking&&payload.ref){
   applicantId=body.uid;
   form.reset();
   showReceipt(payload.ref,payload.notified!==false)
  }else throw Error('service')
 }catch(err){
  if(window.RTGallery?.active())return;
  if(err.message==='code')form.elements.code.value='';
  if(application&&['member','existing','invalid','membership'].includes(err.message))showReceipt();
  setJoinError(Object.hasOwn(messages,err.message)?messages[err.message]:messages.service,err.message==='member');
  if(join.open){
   if(!memberCode.hidden)memberCode.focus();
   feedback.scrollIntoView({block:'nearest'})
  }
 }finally{
  busy=false;syncJoinFields();
  if(application&&join.open)form.elements.code.focus({preventScroll:true})
 }
};
const reading=$('#reading');
const get=k=>{try{return localStorage.getItem('rt-v1-'+k)}catch{return null}};
const put=(k,v)=>{try{localStorage.setItem('rt-v1-'+k,v)}catch{}};
function partId(s,i){return s.part||i+1}
const courseBlocks=[
 {title:'Общая информация',ids:['unit-info','lore']},
 {title:'Курс боевой подготовки',ids:['reports','movement','cqb','transport','acre']},
 {title:'Подготовка экипажей',ids:['aabn','aviation','jtac']}
];
const oldChapters={'force-recon':'unit-info',marsoc:'unit-info',team:'unit-info',tasks:'lore',comms:'reports',
 'entry-course':'movement','advanced-course':'movement',formations:'movement'};
const courseTitle=id=>courseBlocks.find(block=>block.ids.includes(id))?.title||'Материалы RT';
function sectionTest(obj,section){
 if(!section.testId)return '';
 const part=examGroups.find(item=>item.id===obj.id)?.parts.find(item=>item.id===section.testId);
 return part?'<div class="sectionTest"><span class="label">Подтест</span>'+examRow(part)+'</div>':''
}
function lessonBlocks(section){
 return Array.isArray(section.blocks)?section.blocks.filter(block=>block&&typeof block.title==='string'):[]
}
function lessonTables(block){
 return Array.isArray(block.tables)?block.tables.filter(t=>
  t&&typeof t.caption==='string'&&Array.isArray(t.headers)&&t.headers.length>1&&
  Array.isArray(t.rows)&&t.rows.every(row=>Array.isArray(row)&&row.length===t.headers.length)
 ):[]
}
function renderTables(block){
 return lessonTables(block).map(({caption,headers,rows,tones,stacked})=>{
  const head=headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('');
  const body=rows.map((row,i)=>{
   const tone=tones?.[i];
   const flag=['green','yellow','red','black'].includes(tone)?'<i aria-hidden="true" class="tone-'+tone+'"></i>':'';
   const cells=row.slice(1).map((value,j)=>'<td><span aria-hidden="true">'+esc(headers[j+1])+'</span>'+esc(value||'—')+'</td>').join('');
   return '<tr><th scope="row">'+flag+esc(row[0])+'</th>'+cells+'</tr>'
  }).join('');
  return '<div class="guideTable'+(headers.length>3||stacked?' wideTable':'')+'"><table><caption>'+esc(caption)+'</caption><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'
 }).join('')
}
function normalizeStudy(value){
 return value.toLowerCase().replaceAll('ё','е').replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ').trim()
}
function chartText(c){
 if(!Array.isArray(c?.roles))return [];
 return [c.lead,c.note,...c.roles.flatMap(r=>[r.title,r.description,r.report])]
}
function lessonFigure(fig){
 if(!Array.isArray(fig?.layers)||!Array.isArray(fig.keys))return '';
 const classes=['ink','stone','paper','shadow','accent','rule','line','trace','leader','tint'];
 const art=fig.layers.map(([style,d])=>classes.includes(style)&&typeof d==='string'&&/^[MLHVQCSTAZmlhvqcstaz0-9., +\-]+$/.test(d)?
  '<path class="drawing-'+style+'" d="'+d+'"/>':'').join('');
 const marks=fig.keys.map(([x,y],i)=>'<g transform="translate('+Number(x)+' '+Number(y)+')"><circle r="19"/><text y="7">'+(i+1)+'</text></g>').join('');
 const legend=fig.keys.map(([, ,name,desc],i)=>'<li><b aria-hidden="true">'+(i+1)+'</b><span><strong>'+esc(name)+'</strong>'+esc(desc)+'</span></li>').join('');
 return '<figure class="lessonFigure"><div class="drawingHead"><span>'+esc(fig.ref)+'</span>'+esc(fig.caption)+'</div>'+
  '<svg viewBox="0 0 640 244" role="img" aria-label="'+esc(fig.alt)+'" focusable="false">'+art+marks+'</svg>'+
  '<figcaption><ol>'+legend+'</ol></figcaption></figure>'
}
function roleChart(chart){
 if(!Array.isArray(chart?.roles)||chart.roles.length!==3)return '';
 const signs={
  triangle:'M24 5 41 33H7Z',
  group:'M5 32V13H19V7H29V13H43V32Z',
  fork:'M8 34Q8 14 29 9M24 5 30 9 27 15M40 34Q40 14 19 9M24 5 18 9 21 15'
 };
 const buttons=chart.roles.map(({symbol,title},i)=>
  '<button type="button" aria-pressed="'+(i===0)+'"><svg aria-hidden="true" viewBox="0 0 48 40"><path d="'+
  (Object.hasOwn(signs,symbol)?signs[symbol]:signs.group)+'"/></svg><span>'+esc(title)+'</span></button>').join('');
 const panels=chart.roles.map(({title,description,report},i)=>
  '<div class="roleDetail"'+(i?' hidden':'')+'><strong>'+esc(title)+'</strong><p>'+esc(description)+'</p>'+
  (report?'<blockquote>'+esc(report)+'</blockquote>':'')+'</div>').join('');
 return '<figure class="roleChart"><figcaption>'+esc(chart.note)+'</figcaption><div class="roleTree">'+
  '<div class="roleLead">'+esc(chart.lead)+'</div><div class="roleNodes" role="group" aria-label="Роли на схеме">'+buttons+
  '</div></div><div aria-live="polite" aria-atomic="true">'+panels+'</div></figure>'
}
function setupRoleCharts(){
 for(const chart of reading.querySelectorAll('.roleChart')){
  const buttons=chart.querySelectorAll('.roleNodes button'),panels=chart.querySelectorAll('.roleDetail');
  buttons.forEach(button=>button.onclick=()=>{
   buttons.forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(b===button));
    panels[i].hidden=b!==button
   })
  })
 }
}
function sectionText(s){
 const content=[s,...lessonBlocks(s)].flatMap(b=>[b.title,b.text,...(b.items||[]),b.example,...chartText(b.chart),
  b.figure?.caption,...(b.figure?.keys||[]).flatMap(k=>k.slice(2)),...lessonTables(b).flatMap(t=>[t.caption,...t.headers,...t.rows.flat()])]);
 return normalizeStudy([s.quickLink,s.navTitle,s.category?.title,s.category?.summary,...content,...(s.plates||[]).map(p=>p.caption)].join(' '))
}
function chapterText(ch,sections=ch.sections.map(sectionText)){
 return normalizeStudy([courseTitle(ch.id),ch.title,ch.source,ch.lead,...sections].join(' '))
}
function studyLink(ch,s,label){
 const part=s?'/'+encodeURIComponent(partId(s,ch.sections.indexOf(s))):'';
 return '<a href="#guide/'+encodeURIComponent(ch.id)+part+'">'+esc(label||s?.title||ch.title)+'</a>'
}
function studyShortcuts(ch){
 const links=ch.sections.filter(s=>s.quickLink).map(s=>studyLink(ch,s,s.quickLink));
 return links.length?'<div role="navigation" class="studyShortcuts" aria-label="Быстрые ссылки по главе">'+links.join('')+'</div>':''
}
function chapterSources(sources){
 if(!Array.isArray(sources))return '';
 const links=sources.map(source=>{
  if(typeof source?.title!=='string'||!source.title.trim()||typeof source.url!=='string')return '';
  let url;
  try{url=new URL(source.url)}catch{return ''}
  if(url.protocol!=='https:'||!['community.bistudio.com','zakon-grif.ru','ace3.acemod.org'].includes(url.host)||url.username||url.password)return '';
  return '<li><a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+' '+icon('out')+'</a></li>'
 }).join('');
 return links?'<div class="chapterSources"><h3>Первоисточники</h3><ul>'+links+'</ul></div>':''
}
function lesson(obj,single=false,showEnd=true){
 // Keep source emphasis as ranges in plain text. All content is escaped.
 const para=(t='',bold=[])=>{
  if(!t)return '';
  let html='',cursor=0;
  for(const [a,b] of bold){
   if(!Number.isInteger(a)||!Number.isInteger(b)||a<cursor||b<=a||b>t.length)continue;
   html+=esc(t.slice(cursor,a))+'<strong>'+esc(t.slice(a,b))+'</strong>';
   cursor=b
  }
  return (html+esc(t.slice(cursor))).split(/\n\n+/).filter(Boolean).map(v=>'<p>'+v+'</p>').join('')
 };
 const rows=(s)=>{
  if(!s.items?.length)return '';
  if(obj.id==='team'||['Позывные','Термины'].includes(s.title)){
   return '<dl class="rankrows">'+s.items.map(item=>{
    const [key,...v]=item.split(' — ');
    return '<div><dt>'+esc(key)+'</dt><dd>'+esc(v.join(' — '))+'</dd></div>'
   }).join('')+'</dl>'
  }
  const status=['Потери','Оборудование','Боеприпасы'].includes(s.title);
  if(status){
   const palette={'Зеленый':'green','Желтый':'yellow','Красный':'red','Черный':'black'};
   return '<dl class="flags">'+s.items.map(item=>{
    const [key,...v]=item.split(' — ');
    return '<div><dt class="flag-'+(palette[key]||'')+'">'+esc(key)+'</dt><dd>'+esc(v.join(' — '))+'</dd></div>'
   }).join('')+'</dl>'
  }
  const lines=obj.id==='comms'&&s.title.includes('Alpha');
  return '<ul class="'+(lines?'dialogue':'')+'">'+s.items.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>'
 };
 const blocks=s=>lessonBlocks(s).map(b=>'<div class="lessonBlock"><h4>'+esc(b.title)+'</h4>'+lessonFigure(b.figure)+para(b.text,b.bold)+
  (b.items?.length?'<ul>'+b.items.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>':'')+
  roleChart(b.chart)+renderTables(b)+(b.example?'<div class="lessonExample"><strong>Пример в игре</strong>'+para(b.example)+'</div>':'')+'</div>').join('');
 const body=obj.sections.map((s,i)=>{
  const heading=s.category&&!single?'<div class="courseHeading"><h3>'+esc(s.category.title)+'</h3><p>'+esc(s.category.summary)+'</p></div>':'';
  const name=obj.track&&!single?studyLink(obj,s)+icon('arrow'):esc(s.title);
  return heading+'<section class="lesson" tabindex="-1" id="part-'+partId(s,i)+'">'+
   (s.ranger?'<div class="rangerNote">Ranger · стр. '+esc(s.ranger)+' PDF <span>Пример для Arma 3</span></div>':'')+
   '<h3>'+name+'</h3>'+para(s.text,s.bold)+rows(s)+renderTables(s)+blocks(s)+chapterSources(s.sources)+sectionTest(obj,s)+'</section>'
 }).join('');
 if(!showEnd)return body;
 return body+chapterSources(obj.sources)+
  '<label class="check finished"><input type="checkbox" data-mark="read-'+obj.id+'" '+(get('read-'+obj.id)==='1'?'checked':'')+'>'+(obj.track?'Глава прочитана':'Раздел прочитан')+'</label>'+testLink(obj)
}
const readingTabs=[['guide','Методичка'],['tests','Тесты']];
function drawTabs(mode){
 return '<div class="readtabs" aria-label="Разделы подготовки">'+readingTabs.map(([k,label])=>'<a href="#'+k+'" '+(mode===k?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</div>'
}
function chapterLinks(obj){
 if(obj.sections.length<4)return '';
 return '<details class="chapterLinks"><summary>В этой главе</summary><ol>'+obj.sections.map((s,i)=>
  '<li><a href="#guide/'+obj.id+'/'+partId(s,i)+'">'+esc(s.title)+'</a></li>'
 ).join('')+'</ol></details>'
}
function indexEntry(v,i,list,n){
 const title=courseTitle(v.id);
 const heading=!i||title!==courseTitle(list[i-1].id)?'<div class="bookSource">'+title+'</div>':'';
 return heading+'<a class="'+(n===i?'active':'')+'" '+(n===i?'aria-current="page"':'')+' href="#guide/'+v.id+'"><span>'+pad(i+1)+'</span>'+esc(v.title)+'<span class="complete" hidden>'+icon('tick')+'</span></a>'
}
function trackNavigation(list,obj){
 const tracks=list.filter(ch=>ch.track);
 if(!tracks.length)return '';
 const entry=(id,label,active)=>'<a href="#guide/'+encodeURIComponent(id)+'"'+(active?' aria-current="true"':'')+'>'+esc(label)+'</a>';
 return '<div class="tracks" role="navigation" aria-label="Программа подготовки">'+
  entry(list[0].id,'MARSOC',!obj.track)+tracks.map(t=>entry(t.id,t.track,t===obj)).join('')+'</div>'
}
function trackIndex(ch,selected){
 const heading=t=>'<div class="bookSource">'+esc(t)+'</div>';
 const link=(part,i,label)=>'<a href="#guide/'+encodeURIComponent(ch.id)+part+'"'+
  (i===selected?' class="active" aria-current="page"':'')+'><span>'+(i<0?icon('arrow'):pad(i+1))+'</span>'+esc(label)+'</a>';
 return '<div id="trackIndex">'+heading('Общая информация')+link('',-1,'Вся глава · '+ch.track)+
  ch.sections.map((s,i)=>(s.category?heading(s.category.title):'')+link('/'+partId(s,i),i,s.navTitle||s.title)).join('')+'</div>'
}
function topicFooter(ch,i,next){
 const link=j=>'#guide/'+encodeURIComponent(ch.id)+'/'+partId(ch.sections[j],j);
 const last=i+1===ch.sections.length;
 const following=last?(next?'#guide/'+next.id:examsPaused?'#guide':'#tests'):link(i+1);
 const label=last?(next?'Следующая глава':examsPaused?'К началу методички':'Все тесты'):'Следующая тема';
 return '<div class="line"><a class="textlink" href="'+(i?link(i-1):'#guide/'+ch.id)+'">'+icon('arrow','reverse')+
  (i?' Назад':' Ко всей главе')+'</a><a class="btn red" href="'+following+'">'+label+icon('arrow')+'</a></div>'
}
function book(id,part){
 const list=guide,n=Math.max(list.findIndex(v=>v.id===id),0),obj=list[n],next=list[n+1];
 const selected=obj.track?obj.sections.findIndex((s,i)=>String(partId(s,i))===part):-1;
 const topic=obj.sections[selected];
 const category=topic&&obj.sections.slice(0,selected+1).reverse().find(s=>s.category)?.category;
 const view=topic?{...obj,sections:[{...topic,part:partId(topic,selected)}]}:obj;
 const tracks=trackNavigation(list,obj);
 document.title=(topic?topic.title+' · '+obj.track:obj.title)+' | RT MARSOC';
 const jump=courseBlocks.map(block=>list.find(item=>item.id===block.ids[0])).filter(Boolean)
  .map(first=>'<a href="#guide/'+first.id+'">'+courseTitle(first.id)+icon('arrow')+'</a>').join('');
 reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+
  ' На главную</a><h1>Методичка</h1><p>'+(examsPaused?'Все главы доступны для чтения. Приём зачётов временно приостановлен.':'Выберите главу и изучите материал. Ссылки на подтесты находятся под соответствующими темами, а основной тест — в конце главы.')+'</p>'+drawTabs('guide')+'</div></div>'+
  '<div class="study block'+(tracks?' withTracks':'')+'">'+tracks+'<aside class="catalog"><div class="line"><strong class="label">Содержание</strong><small id="score"></small></div>'+
  '<progress id="progress" max="'+list.length+'" aria-label="Прочитано глав"></progress>'+
  (tracks?'':'<div class="courseJump">'+jump+'</div>')+
  '<label>'+icon('search')+'<input type="search" aria-label="Поиск по главам" id="searchBox" placeholder="Поиск по главам"></label>'+
  '<div id="indexLinks">'+list.map((v,i)=>indexEntry(v,i,list,n)).join('')+'</div>'+(obj.track?trackIndex(obj,selected):'')+'<p id="notfound" hidden>Ничего не найдено. Попробуйте другое слово.</p>'+
  '<button class="toggleIndex" aria-expanded="false">'+icon('plus')+' Все разделы</button>'+(examsPaused?'':'<a href="#tests">Все тесты'+icon('arrow')+'</a>')+'</aside>'+
  '<article tabindex="-1"'+(obj.track?' class="crewChapter'+(topic?' singleTopic':'')+'"':'')+'>'+
  (topic?'<div class="kicker">'+studyLink(obj,null,obj.track)+' <b></b> Тема '+pad(selected+1)+' из '+obj.sections.length+'</div>'+
   '<h2>'+esc(category?.title||obj.title)+'</h2><div class="summary" aria-hidden="true"></div>':
   '<div class="kicker">'+courseTitle(obj.id)+' <b></b> Глава '+pad(n+1)+'</div><h2>'+esc(obj.title)+'</h2>'+
   studyShortcuts(obj)+(obj.track?'<div class="summary"><h3 class="crewIntro">Общая информация</h3><p>'+esc(obj.lead)+'</p></div>':
   chapterLinks(obj)+(obj.lead?'<p class="summary">'+esc(obj.lead)+'</p>':'<div class="summary" aria-hidden="true"></div>')))+
  examLimits([obj])+lesson(view,!!topic,!topic||selected===obj.sections.length-1)+
  (obj.id==='lore'?loreLink():'')+
  (topic?topicFooter(obj,selected,next):'<div class="line">'+(n?'<a class="textlink" href="#guide/'+list[n-1].id+'">'+icon('arrow','reverse')+' Назад</a>':'<a class="textlink" href="#home">На главную</a>')+
  '<a class="btn red" href="#'+(next?'guide/'+next.id:examsPaused?'guide':'tests')+'">'+(next?'Следующая глава':examsPaused?'К началу методички':'Все тесты')+icon('arrow')+'</a></div>')+'</article></div>';
 setupRoleCharts();
 window.renderLessonImages(view);
 const links=$$('#indexLinks a'),search=$('#searchBox'),exp=$('.toggleIndex');
 let sections,searchText;
 const isDone=v=>get('read-'+v.id)==='1';
 function score(){
  const done=list.filter(isDone).length;
  $('#progress').value=done;$('#score').textContent='Глав прочитано '+done+' из '+list.length;
  links.forEach((a,i)=>a.querySelector('.complete').hidden=!isDone(list[i]))
 }
 score();
 function expand(on){
  exp.setAttribute('aria-expanded',String(on));exp.innerHTML=icon('plus')+(on?' Свернуть':' Все разделы');
  $('#indexLinks').classList.toggle('expanded',on)
 }
 exp.onclick=()=>{if(search.value){search.value='';filter()}else expand(exp.getAttribute('aria-expanded')!=='true')};
 function filter(){
  const q=normalizeStudy(search.value);
  if(q&&!searchText){
   sections=list.map(ch=>ch.sections.map(sectionText));
   searchText=list.map((ch,i)=>chapterText(ch,sections[i]))
  }
  expand(Boolean(q));
  $$('#indexLinks .sectionHits').forEach(el=>el.remove());
  links.forEach((a,i)=>{
   a.hidden=q ? !searchText[i].includes(q) : !!(obj.track||list[i].track);
   if(!q||a.hidden)return;
   const ch=list[i],hits=ch.sections.filter((s,j)=>sections[i][j].includes(q));
   hits.sort((x,y)=>Number(normalizeStudy(y.title).includes(q))-Number(normalizeStudy(x.title).includes(q)));
   if(hits.length)a.insertAdjacentHTML('afterend','<div class="sectionHits">'+hits.map(s=>studyLink(ch,s)).join('')+'</div>')
  });
  $$('#indexLinks .bookSource').forEach(label=>{
   let a=label.nextElementSibling;
   while(a?.matches('a[hidden]'))a=a.nextElementSibling;
   label.hidden=!a?.matches('a')
  });
  if(obj.track)$('#trackIndex').hidden=!!q;
  $('#notfound').hidden=!q||links.some(a=>!a.hidden)
 }
 search.oninput=filter;
 filter();
 $$('.check input').forEach(el=>el.onchange=()=>{put(el.dataset.mark,el.checked?'1':'0');score()});
 if(matchMedia('(min-width:731px)').matches)requestAnimationFrame(()=>{
  const listEl=$('.catalog'),a=$('#trackIndex a.active')||links[n];if(listEl&&a.isConnected&&a.offsetTop+a.offsetHeight>listEl.clientHeight)listEl.scrollTop=a.offsetTop-listEl.clientHeight*.55
 })
}
let examRounds={};
function waitText(id){
 const retry=examRounds[id]?.retryAt;
 if(!retry)return '';
 return 'Пересдача с '+new Date(retry).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Moscow'})+' МСК'
}
function waitPanel(id){
 return '<div class="examPause"><strong>'+waitText(id)+'</strong><p>Пауза действует только для этого теста. Остальные темы доступны.</p><a class="textlink" href="#tests">Выбрать другой тест</a></div>'
}
let examGroups=[],examProgress={},examRevision=0,examsPaused=false,guideOnly=false;
const quizSessions=new Map();
const examPassed=exam=>examProgress[exam.id]?.passed===true;
const examOpen=exam=>(exam.parts||[]).every(examPassed)&&
 exam.total>0&&(guideOnly?!examRounds[exam.id]?.retryAt:
 Array.isArray(window.RT_TESTS[exam.id])&&window.RT_TESTS[exam.id].length===exam.total);
const examURL=exam=>'#tests/'+encodeURIComponent(exam.id);
const examNeed=exam=>'Минимум '+Math.ceil(exam.total*4/5)+' из '+exam.total;
const examSources=exam=>exam.guideIds||[];
function guideExams(id){
 return examGroups.flatMap(group=>{
  const parts=group.parts.filter(part=>examSources(part).includes(id));
  return parts.length?parts:examSources(group).includes(id)?[group]:[]
 })
}
function testLink(obj){
 if(examsPaused)return '';
 const direct=examGroups.find(item=>item.id===obj.id);
 const matches=direct?[direct]:guideExams(obj.id);
 if(!matches.length)return '<a class="textlink" href="#tests">Все тесты '+icon('arrow')+'</a>';
 return '<div class="testLink"><strong>'+(direct?'Основной тест':'Тесты по материалу главы')+'</strong>'+
  matches.map(exam=>'<a class="examChapter" href="'+examURL(exam)+'"><span>'+esc(exam.title)+
   '<small>'+(waitText(exam.id)||(examOpen(exam)?examNeed(exam):'Сначала пройдите подтесты'))+(examPassed(exam)?' · Сдано':'')+'</small></span>'+icon('arrow')+'</a>').join('')+'</div>'
}
function loreLink(){
 return '<a class="textlink loreLink" href="https://discord.com/channels/1247656799423824016/1535554193681817621/1581718502954242068" target="_blank" rel="noopener noreferrer">Лор кампании в Discord ↗</a>'
}
function examReading(exam,group=exam){
 const ids=examSources(exam).length?examSources(exam):examSources(group);
 const links=ids.map(id=>guide.find(ch=>ch.id===id)).filter(Boolean).flatMap(ch=>{
  const section=ch.sections.find(s=>s.testId===exam.id);
  const related=ch.sections.filter(s=>s!==section&&s.quickLink&&(!section||s.alsoFor?.includes(exam.id)));
  return [studyLink(ch,section),...related.map(s=>studyLink(ch,s,s.quickLink))]
 });
 return links.length?'<div class="examReading"><strong>Материалы</strong>'+links.join('')+'</div>':''
}
function examBlocks(groups){
 return courseBlocks.map(block=>{
  const list=groups.filter(group=>block.ids.includes(group.id));
  if(!list.length)return '';
  return '<section class="examBlock"><h2>'+block.title+'<small>Сдано '+list.filter(examPassed).length+' из '+list.length+'</small></h2>'+
   list.map(examCard).join('')+'</section>'
 }).join('')
}
function examIntro(exam){
 return exam.intro?'<details class="examIntro"><summary>Перед тестом</summary><p>'+esc(exam.intro)+'</p></details>':''
}
function roleStatus(group,result){
 if(!group.roleName||!result?.passed)return '';
 const name='«'+esc(group.roleName)+'»';
 return result.role==='issued'?'Роль '+name+' выдана в Discord.':
  result.role==='pending'?'Ожидается выдача роли '+name+' в Discord.':
  result.role==='none'?'Роли в Discord сейчас нет. Лучший балл сохранён. Для повторной выдачи сдайте основной тест на 80% или выше.':''
}
function examLimits(chapters){
 const notes=chapters.filter(c=>c.examLimit).map(c=>esc(c.examLimit));
 return !examsPaused&&notes.length?'<div class="examLimits">'+notes.join('<br>')+'</div>':''
}
function examRow(exam,main=false){
 const result=examProgress[exam.id],open=examOpen(exam),passed=examPassed(exam);
 const missing=(exam.parts||[]).filter(part=>!examPassed(part));
 const title=main?'Основной тест':esc(exam.title);
 const note=waitText(exam.id)?waitText(exam.id):missing.length?'Осталось сдать '+missing.length+' из '+exam.parts.length+' подтестов':
  !open?'Обновите страницу для загрузки вопросов':result?'Лучший балл '+result.score+' из '+result.total:'';
 const retake=main&&passed&&open&&result?.role==='none'&&exam.roleName;
 const state=waitText(exam.id)?'Пауза':retake?'Пересдать':passed?'Сдано':!open?'Закрыт':result?'Повторить':'Начать';
 const body='<span><strong>'+title+'</strong><small>'+examNeed(exam)+(note?' · '+note:'')+'</small></span>'+
  '<span class="examAction">'+(passed?icon('tick'):'')+state+(open?icon('arrow'):'')+'</span>';
 const classes='examRow'+(main?' examMain':'')+(passed?' passed':'');
 return open?'<a class="'+classes+'" href="'+examURL(exam)+'" aria-label="'+state+' · '+esc(exam.title)+'">'+body+'</a>':
  '<div class="'+classes+' closed">'+body+'</div>'
}
function examCard(group){
 const parts=group.parts,completed=parts.filter(examPassed).length,role=roleStatus(group,examProgress[group.id]);
 const categories=new Map(guide.find(c=>c.id===group.id)?.sections.filter(s=>s.category).map(s=>[s.testId,s.category.title]));
 const label=parts.length?'Подтесты · сдано '+completed+' из '+parts.length:'Можно сразу пройти основной тест';
 const number=guide.findIndex(ch=>ch.id===group.id);
 return '<article class="examGroup"><div class="examAbout"><span class="label">Тема '+pad((number<0?examGroups.indexOf(group):number)+1)+'</span>'+
  '<h3>'+esc(group.title)+'</h3>'+examIntro(group)+examReading(group)+'</div>'+
  '<div class="examList"><div class="examLabel">'+label+'</div>'+
  parts.map(part=>(categories.has(part.id)?'<h4 class="examCategory">'+esc(categories.get(part.id))+'</h4>':'')+examRow(part)).join('')+examRow(group,true)+
  (group.roleName?'<p class="examRole">'+(role||'За сдачу основного теста — роль «'+esc(group.roleName)+'» в Discord.')+'</p>':'')+
  '</div></article>'
}
function testCatalogue(keepScroll=false){
 document.title='Тесты | RT MARSOC';
 if(examsPaused){
  reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+
   ' На главную</a><h1>Тесты</h1>'+drawTabs('tests')+'</div></div>'+
   '<div class="block examIndex" id="examIndex"><h2>Приём зачётов временно приостановлен</h2>'+
   '<p class="examNotice">Вы можете продолжать изучать методичку. Результаты прежних попыток сохранены.</p>'+
   '<a class="btn red" href="#guide">Открыть методичку'+icon('arrow')+'</a></div>';
  if(!keepScroll)window.scrollTo({top:0,behavior:'instant'});
  return
 }
 const parts=examGroups.flatMap(group=>group.parts);
 const summary=(name,list)=>'<div><strong>'+name+'</strong><span>'+list.filter(examPassed).length+' из '+list.length+'</span>'+
  '<progress aria-label="'+name+'" value="'+list.filter(examPassed).length+'" max="'+list.length+'"></progress></div>';
 reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+
  ' На главную</a><h1>Тесты</h1><p>Для зачёта нужно не менее 80% верных ответов. Если в теме есть подтесты, сдайте каждый из них, чтобы открыть основной тест.</p>'+drawTabs('tests')+'</div></div>'+
  '<div class="block examIndex" id="examIndex">'+(examGroups.length?
  '<div class="examTotals">'+summary('Основные тесты',examGroups)+summary('Подтесты',parts)+'</div>'+
  '<p class="examNotice">За основной зачёт вы получаете роль в Discord. Допуск подтверждает командир. После неудачной попытки этот тест откроется через 30 минут с другим набором вопросов.</p>'+
  examLimits(guide)+examBlocks(examGroups):
  '<p>Тесты обновляются. Методичка доступна. Обновите страницу через несколько минут.</p>')+'</div>';
 if(!keepScroll)window.scrollTo({top:0,behavior:'instant'})
}
async function submitQuiz(exam,attempt){
 try{
  attempt.attemptId??=crypto.randomUUID();
  const result=await window.RTGallery.unitRequest('tests','submit',{
   chapterId:exam.id,answers:attempt.answers,attemptId:attempt.attemptId,roundToken:attempt.roundToken
  });
  const {ok,score,total,passed,rounds,progress,tests}=result;
  if(!ok||total!==attempt.answers.length||!Number.isInteger(score)||score<0||score>total||
     typeof passed!=='boolean'||!tests||!progress||quizSessions.get(exam.id)!==attempt)return null;
  examRounds=rounds||{};examProgress=progress;window.RT_TESTS=tests;examRevision++;
  if($('#examIndex'))testCatalogue(true);
  else if($('#examClosed'))testPage(location.hash.split('/')[1]);
  return result
 }catch(e){
  if(e?.message==='exams_paused'&&quizSessions.get(exam.id)===attempt){
   pauseExams();
   if(currentSection()==='tests')testCatalogue();
   return null
  }
  if(['cooldown','stale','exam_profile'].includes(e?.message)){
   quizSessions.delete(exam.id);
   await recheckLibrary(true);
   if(currentSection()==='tests'&&location.hash==='#tests/'+exam.id)testPage(exam.id)
  }
  return null
 }
}
function testPage(id){
 // Published exam IDs take precedence over old links that used chapter IDs.
 const direct=examGroups.flatMap(group=>[group,...group.parts]).find(item=>item.id===id);
 const matches=direct?[direct]:guideExams(id);
 if(!matches.length){testCatalogue();return}
 const exam=matches[0],group=examGroups.find(item=>item===exam||item.parts.includes(exam));
 const home='<a class="textlink" href="#tests">'+icon('arrow','reverse')+' Все тесты</a>';
 if(matches.length===1&&waitText(exam.id)){
  document.title=exam.title+' | RT MARSOC';
  reading.innerHTML='<div class="block examIndex" id="examClosed">'+home+'<h1>'+esc(exam.title)+'</h1>'+waitPanel(exam.id)+examReading(exam,group)+'</div>';
  return
 }
 if(matches.length>1||!examOpen(exam)){
  const title=matches.length>1?'Тесты по главе':group.title;
  document.title=title+' | RT MARSOC';
  const related=examGroups.filter(g=>matches.some(e=>g===e||g.parts.includes(e)));
  reading.innerHTML='<div class="block examIndex" id="examClosed">'+home+'<h1>'+esc(title)+'</h1><p>'+
   (matches.length>1?'Выберите подходящий тест.':'Чтобы открыть основной тест, сдайте каждый подтест минимум на 80%.')+
   '</p>'+examBlocks(related)+'</div>';
  window.scrollTo({top:0,behavior:'instant'});return
 }
 id=exam.id;
 const main=exam===group,count=exam.total;
 document.title='Тест · '+exam.title+' | RT MARSOC';
 reading.innerHTML='<div class="testpage block">'+home+
  '<div class="examLabel">'+(main?'Основной тест':'Подтест · '+esc(group.title))+' · '+examNeed(exam)+'</div>'+
  '<h1>'+esc(exam.title)+'</h1>'+examIntro(exam)+examReading(exam,group)+
  '<p class="examNotice">Командование увидит баллы, дату и число попыток. Вы увидите общий балл без разбора ответов. После неудачной попытки пересдача доступна через 30 минут.</p>'+
  '<div class="line"><strong class="label" id="stepTest"></strong><button class="textlink" id="resetTest">Начать заново</button></div>'+
  '<progress id="testProgress" max="'+count+'" aria-label="Пройдено вопросов"></progress>'+
  '<section class="exercise quiz" id="testBody" aria-live="polite"></section>'+
  '<div class="line testnav"><button type="button" class="textlink" id="prevTest">Назад</button><button type="button" class="btn red" id="nextTest"></button></div></div>';
 const box=$('#testBody'),next=$('#nextTest'),prev=$('#prevTest'),step=$('#stepTest'),progress=$('#testProgress'),reset=$('#resetTest');
 let state=quizSessions.get(id);
 function begin(){
  state={i:0,answers:[],roundToken:examRounds[id]?.token,questions:window.RT_TESTS[id]};quizSessions.set(id,state);show()
 }
 async function save(attempt){
  const status=$('#testSave'),retry=$('#retryTest');
  retry.hidden=true;
  status.textContent='Проверяем ответы…';
  const result=await (attempt.submission??=submitQuiz(exam,attempt));
  if(!status.isConnected||quizSessions.get(id)!==attempt)return;
  if(!result){
   status.textContent='Не удалось получить результат. Повторите отправку, пока эта страница открыта.';
   retry.hidden=false;
   retry.onclick=()=>{
    if(retry.hidden||quizSessions.get(id)!==attempt)return;
    attempt.submission=null;save(attempt)
   };
   return
  }
  const {score,passed}=result;quizSessions.delete(id);
  const again=group.parts.find(part=>!examPassed(part));
  const onward=!main&&examPassed(exam)?again||(!examPassed(group)&&examOpen(group)?group:null):null;
  const role=main&&passed?roleStatus(group,result):'';
  const note=passed?'Результат сохранён.':examNeed(exam)+' для зачёта.';
  box.innerHTML='<h2 tabindex="-1">'+(passed?'Сдано':'Не сдано')+' · '+score+' из '+count+'</h2><p>'+note+'</p>'+
   (role?'<p>'+role+'</p>':'')+(onward?'<a class="textlink" href="'+examURL(onward)+'">'+
   (again?'Следующий подтест':'Основной тест')+' · '+esc(onward.title)+icon('arrow')+'</a>':'<a class="textlink" href="#tests">Все тесты '+icon('arrow')+'</a>')+(waitText(id)?waitPanel(id):'');
  next.hidden=!!waitText(id);next.disabled=false;next.textContent='Пройти ещё раз';next.onclick=()=>testPage(id)
 }
 function show(){
  const {i,answers,questions}=state;
  progress.value=answers.length;
  reset.hidden=i===count;prev.hidden=!i||i===count;
  next.hidden=i===count;
  if(i===count){
   step.textContent='Тест завершён';
   box.innerHTML='<h2 tabindex="-1" id="testSave"></h2><button hidden type="button" class="textlink" id="retryTest">Повторить отправку</button>';
   save(state)
  }else{
   const [q,options,visuals]=questions[i];
   step.textContent='Вопрос '+(i+1)+' из '+count;
   next.disabled=answers[i]===undefined;
   next.textContent=i===count-1?'Завершить тест':'Следующий вопрос';
   prev.onclick=()=>{state.i--;show()};
   next.onclick=()=>{if(answers[i]!==undefined){state.i++;show()}};
   box.innerHTML='<h2 tabindex="-1">'+esc(q)+'</h2>'+options.map((t,j)=>'<button type="button" class="answer" aria-pressed="'+(answers[i]===j)+'"><i>'+pad(j+1)+'</i><span>'+esc(t)+'</span></button>').join('');
   const buttons=[...box.querySelectorAll('.answer')];
   if(visuals?.length){
    const pictures=document.createElement('div');
    pictures.className='quizPictures';
    box.querySelector('h2').after(pictures);
    for(const ref of visuals){
     if(ref.startsWith('figure:')){
      const source=guide.find(c=>c.id===group.id)?.sections.find(s=>s.testId===id);
      const drawing=source?.blocks?.find(b=>b.figure?.ref===ref.slice(7))?.figure;
      if(drawing){
       const template=document.createElement('template');
       template.innerHTML=lessonFigure({...drawing,layers:drawing.layers.filter(([, ,purpose])=>purpose!=='legend')});
       const svg=template.content.querySelector('svg');
       svg.setAttribute('aria-label','Иллюстрация к вопросу');
       svg.querySelectorAll('g').forEach(el=>el.remove());
       window.addQuizDiagram(pictures,svg)
      }
     }else{
      const [key,number]=ref.split(':');
      window.addQuizPicture(pictures,key,number)
     }
    }
   }
   buttons.forEach((b,j)=>b.onclick=()=>{
    answers[i]=j;
    buttons.forEach((option,k)=>option.setAttribute('aria-pressed',String(j===k)));
    progress.value=answers.length;
    next.disabled=false
   })
  }
  box.querySelector('h2').focus({preventScroll:true});
  if(i)box.scrollIntoView({block:'start',behavior:'instant'});
  else window.scrollTo({top:0,behavior:'instant'})
 }
 reset.onclick=begin;
 if(state&&state.roundToken===examRounds[id]?.token&&state.questions.length===count)show();else begin()
}
let lastValidated=0;
function pauseExams(){
 examsPaused=true;window.RT_TESTS={};examGroups=[];examProgress={};examRounds={};
 quizSessions.clear();examRevision++
}
function showLibrary(data){
 if(!data||!Array.isArray(data.guide)||!data.guide.length||!data.guide.every(g=>g&&Array.isArray(g.sections))||
    !data.tests||!data.images||(!data.examsPaused&&(!Array.isArray(data.examGroups)||!data.examGroups.every(e=>e&&Array.isArray(e.parts)))))return false;
 guide=data.guide;window.RT_IMAGES=data.images;
 guideOnly=data.guideOnly===true;
 if(data.examsPaused)pauseExams();
 else{
  examsPaused=false;window.RT_TESTS=data.tests;
  examGroups=Array.isArray(data.examGroups)?data.examGroups:[];
  examProgress=data.progress||{};examRounds=data.rounds||{};
  for(const id of quizSessions.keys())if(!Object.hasOwn(examRounds,id))quizSessions.delete(id);
 }
 lastValidated=Date.now();
 return true
}
const unitSections=['roster','awards','reports'];
const studySections=['guide','tests'];
const currentSection=()=>location.hash.slice(1).split('/')[0];
function restrictedPage(){return unitSections.includes(currentSection())||studySections.includes(currentSection())}
function setMemberLinks(enabled){
 for(const element of $$('[data-members]'))element.hidden=!enabled;
 for(const element of $$('[data-guest]'))element.hidden=enabled;
}
let checkingSession=true;
const accessNotice=$('#accessNotice');
const retryStudy=$('#retryStudy');
const needsStudy=()=>!guide.length||(guideOnly&&currentSection()==='tests');
let studyWarning;
function memberNotice(waiting){
 clearTimeout(studyWarning);
 const tests=currentSection()==='tests';
 accessNotice.hidden=false;retryStudy.hidden=waiting;
 accessNotice.toggleAttribute('data-pending',waiting);
 accessNotice.querySelector('a').hidden=waiting;
 const label=accessNotice.querySelector('span');
 label.textContent=waiting?(tests?'Загружаем вопросы и результаты…':'Открываем методичку…'):
  (tests?'Не удалось загрузить тесты.':'Не удалось загрузить методичку.')+' Повторите попытку без нового входа.';
 if(waiting)studyWarning=setTimeout(()=>{
  if(accessNotice.hidden||!needsStudy()||!studySections.includes(currentSection()))return;
  label.textContent='Вход подтверждён. Ждём материалы до 25 секунд.';
  accessNotice.querySelector('a').hidden=false
 },4500)
}
async function recheckLibrary(force=false){
 if(!window.RTGallery||(!force&&(!lastValidated||Date.now()-lastValidated<120000)))return;
 const revision=examRevision;
 const compact=currentSection()==='guide'&&(!guide.length||guideOnly);
 const result=await window.RTGallery.loadLibrary(compact).catch(()=>null);
 if(revision!==examRevision)return;
 if(result&&Array.isArray(result.guide)&&(result.examsPaused||Array.isArray(result.examGroups))){
  const first=needsStudy(),changedAccess=examsPaused!==Boolean(result.examsPaused)||
   examGroups.map(g=>g.id).join('|')!==(result.examGroups||[]).map(g=>g?.id).join('|');
  const update=JSON.stringify(examRounds)!==JSON.stringify(result.rounds||{})||JSON.stringify(examProgress)!==JSON.stringify(result.progress||{})||!examGroups.length;
  if(showLibrary(result)){
   clearTimeout(studyWarning);
   accessNotice.hidden=true;
   if((first||changedAccess)&&studySections.includes(currentSection()))route();
   else if(update&&$('#examIndex'))testCatalogue(true);
   else if(update&&$('#examClosed'))testPage(location.hash.split('/')[1]);
   return
  }
 }
 if(needsStudy()&&window.RTGallery.active()&&studySections.includes(currentSection()))memberNotice(false)
}
window.refreshLessonAssets=()=>recheckLibrary(true);
window.addEventListener('online',()=>{
 if(needsStudy()&&window.RTGallery?.active()&&studySections.includes(currentSection())){memberNotice(true);recheckLibrary(true)}
});
retryStudy.onclick=()=>{memberNotice(true);recheckLibrary(true)};
window.RTStudy=Object.freeze({
 restrictedPage,
 signedIn(restoring){
  if(join.open)join.close();
  applicantId='';form.reset();setJoinError();showReceipt();
  setMemberLinks(true);
  accessNotice.hidden=true;
  if(!checkingSession)syncFilm();
  if(restrictedPage()){
   if(!checkingSession)route()
  }else if(!restoring&&!location.hash.startsWith('#gallery'))location.hash='#guide'
 },
 lock(reason=''){
  window.RTUnit?.close();setMenu(false);
  for(const viewer of $$('dialog.lesson-viewer')){if(viewer.open)viewer.close();viewer.remove()}
  lastValidated=0;guide=[];guideOnly=false;window.RT_TESTS={};window.RT_IMAGES={};
  clearTimeout(studyWarning);accessNotice.removeAttribute('data-pending');accessNotice.querySelector('a').hidden=true;
  quizSessions.clear();examGroups=[];examProgress={};examRounds={};examRevision++;examsPaused=false;
  reading.replaceChildren();accessNotice.hidden=true;
  setMemberLinks(false);
  if(!checkingSession&&restrictedPage()){history.replaceState(null,'','#about');route()}
  if(reason){
   retryStudy.hidden=true;
   accessNotice.querySelector('span').textContent=reason;
   accessNotice.hidden=false
  }
 }
});
function refreshVisibleStudy(){
 if(!document.hidden&&studySections.includes(currentSection()))recheckLibrary()
}
document.addEventListener('visibilitychange',refreshVisibleStudy);
setInterval(refreshVisibleStudy,120000);
let lastRoundCheck=0;
setInterval(async()=>{
 if(document.hidden||Date.now()-lastRoundCheck<15000||!studySections.includes(currentSection()))return;
 const due=Object.keys(examRounds).filter(id=>Date.parse(examRounds[id]?.retryAt)<=Date.now());
 if(!due.length)return;
 lastRoundCheck=Date.now();
 await recheckLibrary(true);
 const id=location.hash.split('/')[1];
 if(due.includes(id)&&examRounds[id]?.token&&currentSection()==='tests'&&reading.querySelector('.examPause'))testPage(id);
},1500);
function courseHash(hash){
 const [section,id]=hash.slice(1).split('/');
 if(section==='training'){
  const former={'first-session':'unit-info','radio-lab':'acre','cqb-lab':'cqb','field-lab':'movement','ambush-lab':'movement'};
  return Object.hasOwn(former,id)?'#guide/'+former[id]:'#guide'
 }
 if(!studySections.includes(section)||!Object.hasOwn(oldChapters,id))return hash;
 return '#'+section+'/'+oldChapters[id]
}
function route(initial=false){
 if(restrictedPage()&&(checkingSession||window.RTGallery?.recovering()))return;
 // A queued hashchange can arrive after session restoration has opened the same list.
 const targetUnit=currentSection();
 if(unitSections.includes(targetUnit)&&window.RTGallery?.active()&&!reading.hidden&&
    reading.querySelector('.ru-unit.ru-'+targetUnit)){setMenu(false);return}
 window.RTUnit?.close();setMenu(false);
 if(!window.RTGallery?.active()||!studySections.includes(currentSection()))accessNotice.hidden=true;
 const current=courseHash(location.hash);
 if(current!==location.hash)history.replaceState(null,'',current);
 const [section,id,part]=location.hash.slice(1).split('/');
 const isBook=studySections.includes(section), isUnit=unitSections.includes(section);
 const isPrivate=isBook||isUnit;
 const scrollToChapter=isBook&&id&&!reading.hidden;
 if(isPrivate&&(!window.RTGallery?.active()||(isBook&&needsStudy()))){
  const signed=window.RTGallery?.active();
  $('#homeView').hidden=!!signed;reading.hidden=!signed;reading.replaceChildren();syncFilm();
  if(signed){
   const title=section==='tests'?'Тесты':'Методичка';
   document.title=title+' | RT MARSOC';
   reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+
    ' На главную</a><h1>'+title+'</h1></div></div>';
   window.scrollTo({top:0,behavior:'instant'});
   memberNotice(true);recheckLibrary(true);
   return
  }
  document.title='Вход | RT MARSOC';
  requestAnimationFrame(()=>{
   if(!restrictedPage()||window.RTGallery?.recovering())return;
   if(window.RTGallery?.active()){
    if(studySections.includes(currentSection())&&needsStudy()){memberNotice(true);recheckLibrary(true)}
   }else if(!document.querySelector('dialog[open]')){
    if(window.RTGallery?.openCode)window.RTGallery.openCode();
    else{
     accessNotice.hidden=false;retryStudy.hidden=true;
     accessNotice.querySelector('span').textContent='Не удалось открыть вход. Обновите страницу.'
    }
   }
  });
  return
 }
 if(isBook){accessNotice.hidden=true;clearTimeout(studyWarning);recheckLibrary()}
 $('#homeView').hidden=isPrivate;reading.hidden=!isPrivate;
 syncFilm();
 $$('#navigation a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section));
 unitToggle.classList.toggle('active',isUnit);
 if(isUnit){
  reading.replaceChildren();
  document.title=$('#unitLinks a.active').textContent+' | RT MARSOC';
  if(window.RTUnit)window.RTUnit.open(reading,section,window.RTGallery.unitRequest);
  else reading.textContent='Не удалось открыть раздел. Обновите страницу.';
  window.scrollTo({top:0,behavior:'instant'});
  return
 }
 if(isBook){
  if(section==='tests'){testPage(id);return}
  book(id,part);
  if(scrollToChapter||id){
   requestAnimationFrame(()=>{
    if(!$('.study'))return;
    const target=section==='guide'&&!$('.singleTopic')&&/^\d+$/.test(part)?document.getElementById('part-'+part):null;
    if(target)target.focus({preventScroll:true});
    const top=(target||$('.study')).getBoundingClientRect().top+window.scrollY-$('header').offsetHeight;
    window.scrollTo({top,behavior:'instant'})})
  }else window.scrollTo({top:0,behavior:'instant'})
 }else{
  reading.replaceChildren();document.title='RT MARSOC — Marine Raiders | Arma 3';
  if(['about','gallery'].includes(section))document.getElementById(section).scrollIntoView({behavior:initial===true||reduce.matches?'instant':'smooth'});
  else window.scrollTo({top:0,behavior:'instant'})
 }
}
window.addEventListener('hashchange',route);
if('scrollRestoration'in history)history.scrollRestoration='manual';
async function startRoute(){
 // Public anchors never wait for the account service or scroll again after a slow login.
 if(!restrictedPage())route(true);
 try{await window.RTGallery?.ready}catch{/* The sign-in dialog remains available to guests. */}
 checkingSession=false;
 if(restrictedPage())route(true)
 else syncFilm()
}
if(document.readyState==='complete')startRoute();
else document.addEventListener('DOMContentLoaded',startRoute,{once:true});
