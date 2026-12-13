'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let guide=[],training=[];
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
let stopped=reduce.matches,inFrame=!('IntersectionObserver' in window),blocked=false;
function motionLabel(){
 const running=slide===0&&!film.paused;
 const label=running?'Приостановить фоновое видео':'Включить фоновое видео';
 motion.setAttribute('aria-label',label);
 motion.title=label;
 motion.querySelector('use').setAttribute('href',running?'#pause':'#play');
}
function syncFilm(){
 if(slide!==0||stopped||!inFrame||$('#homeView').hidden||media.open||join.open){
  film.pause();
  if(slide!==0)film.classList.remove('ready');
 }else if(!blocked&&film.paused){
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
 if(slide!==0||stopped||!inFrame||$('#homeView').hidden||media.open||join.open){film.pause();return}
 film.classList.add('ready');motionLabel()
});
film.addEventListener('pause',motionLabel);
film.addEventListener('error',()=>{film.classList.remove('ready');motion.hidden=true});
motion.hidden=false;
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>{inFrame=entry.isIntersecting;syncFilm()}).observe($('.hero'))
}
const dialogObserver=new MutationObserver(syncFilm);
[media,join].forEach(el=>dialogObserver.observe(el,{attributes:true,attributeFilter:['open']}));
reduce.addEventListener('change',()=>{stopped=reduce.matches;syncFilm()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){blocked=false;syncFilm()}});
window.addEventListener('pageshow',syncFilm);
function selectScene(index){
 slide=(index+scenes.length)%scenes.length;
 const next=scenes[slide],img=$('#scene');
 img.classList.remove('changed');img.alt=captions[next];
 img.onload=()=>img.classList.add('changed');img.src='assets/'+next+'.jpg';
 $('#num').textContent=pad(slide+1);
 $('#position').style.width=(slide+1)*25+'%';
 syncFilm();
}
$$('[data-step]').forEach(b=>b.onclick=()=>selectScene(slide+Number(b.dataset.step)));
motion.onclick=()=>{
 stopped=slide===0&&!film.paused;
 blocked=false;
 if(slide!==0)selectScene(0);else syncFilm()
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
function checklist(obj){
 return '<div class="exercise"><h3>Проверка готовности</h3>'+obj.check.map((t,i)=>'<label class="check"><input type="checkbox" data-mark="'+obj.id+'-'+i+'" '+(get(obj.id+'-'+i)==='1'?'checked':'')+'><span>'+esc(t)+'</span></label>').join('')+'</div>'
}
function partId(s,i){return s.part||i+1}
function lesson(obj){
 const para=t=>(t||'').split(/\n\n+/).filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('');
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
 return obj.sections.map((s,i)=>'<section class="lesson" tabindex="-1" id="part-'+partId(s,i)+'">'+(s.ranger?'<div class="rangerNote">Ranger · стр. '+esc(s.ranger)+' PDF <span>Пример для Arma 3</span></div>':'')+'<h3>'+esc(s.title)+'</h3>'+para(s.text)+rows(s)+'</section>').join('')+
 '<label class="check finished"><input type="checkbox" data-mark="read-'+obj.id+'" '+(get('read-'+obj.id)==='1'?'checked':'')+'>Раздел прочитан</label>'+testLink(obj)
}
function stages(obj){
 let time=0;
 return '<div class="timer"><div><strong id="clock">00:00</strong><span id="phase">Готовы к старту</span></div><button class="btn red" id="run">Старт</button><button class="reset">Сбросить</button></div>'+obj.stages.map(s=>{
 const start=time;time+=s.minutes;
 return '<section class="lesson stage" data-end="'+time+'"><time>'+pad(start)+'–'+pad(time)+' мин</time><div><h3>'+esc(s.title)+'</h3><p>'+esc(s.text)+'</p></div></section>'
 }).join('')+checklist(obj)
}
let ticking;
function prepareTimer(obj){
 const stages=$$('.stage'),timer=$('.timer'),btn=$('#run'),max=obj.duration*60;
 let total=0,start=0;
 function pause(){
  clearInterval(ticking);ticking=null;timer.classList.remove('running');
  if(start){total+=(Date.now()-start)/1000;start=0}
 }
 function draw(){
  const elapsed=Math.min(max,Math.floor(total+(start?(Date.now()-start)/1000:0)));
  const current=stages.findIndex(el=>Number(el.dataset.end)*60>elapsed);
  stages.forEach((s,i)=>s.classList.toggle('current',i===current&&(start>0||elapsed>0)));
  $('#clock').textContent=pad(Math.floor(elapsed/60))+':'+pad(elapsed%60);
  $('#phase').textContent=current===-1?'Занятие завершено':obj.stages[current].title;
  if(current===-1){pause();total=0;btn.textContent='Повторить'}
 }
 btn.onclick=()=>{
  if(start){pause();btn.textContent='Продолжить';draw();return}
  start=Date.now();timer.classList.add('running');btn.textContent='Пауза';draw();ticking=setInterval(draw,400)
 };
 $('.reset').onclick=()=>{pause();total=0;draw();btn.textContent='Старт';$('#phase').textContent='Готовы к старту'}
}
const readingTabs=[['guide','Методичка'],['training','Тренировки'],['tests','Тесты']];
function drawTabs(mode){
 return '<div class="readtabs" aria-label="Разделы подготовки">'+readingTabs.map(([k,label])=>'<a href="#'+k+'" '+(mode===k?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</div>'
}
function chapterLinks(obj){
 if(obj.sections.length<4)return '';
 return '<details class="chapterLinks"><summary>В этой главе</summary><ol>'+obj.sections.map((s,i)=>
  '<li><a href="#guide/'+obj.id+'/'+partId(s,i)+'">'+esc(s.title)+'</a></li>'
 ).join('')+'</ol></details>'
}
function indexEntry(v,i,list,mode,n){
 const heading=mode==='guide'&&v.source!==list[i-1]?.source?
  '<div class="bookSource">'+esc(v.source)+'</div>':'';
 return heading+'<a class="'+(n===i?'active':'')+'" '+(n===i?'aria-current="page"':'')+' href="#'+mode+'/'+v.id+'"><span>'+pad(i+1)+'</span>'+esc(v.title)+'<span class="complete" hidden>'+icon('tick')+'</span></a>'
}
function book(mode,id){
 const plan=mode==='training',list=plan?training:guide;
 const n=Math.max(list.findIndex(v=>v.id===id),0),obj=list[n],next=list[n+1];
 const chapterTitle=plan?'Тренировки':'Методичка';
 const label=plan?'Занятие':'Раздел';
 document.title=obj.title+' | RT MARSOC';
 reading.innerHTML='<div class="bookCover '+(plan?'plans':'')+'"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+' На главную</a><h1>'+chapterTitle+'</h1><p>'+
 (plan?'Дополнительные занятия в Arma 3. Выберите план и запустите таймер. Программы из документов открываются в методичке.':'Материалы RT по главам. Примеры для Arma 3 по учебнику Ranger отмечены отдельно. В конце каждой главы есть ссылка на тест.')+'</p>'+drawTabs(mode)+'</div></div>'+
 '<div class="study block"><aside class="catalog"><div class="line"><strong class="label">'+(plan?'Планы занятий':'Содержание')+'</strong><small id="score"></small></div><progress id="progress" max="'+list.length+'" aria-label="Прогресс"></progress><label>'+icon('search')+'<input type="search" aria-label="Поиск по разделам" id="searchBox" placeholder="Поиск по '+(plan?'занятиям':'главам')+'"></label><div id="indexLinks">'+list.map((v,i)=>indexEntry(v,i,list,mode,n)).join('')+'</div><p id="notfound" hidden>Ничего не найдено. Попробуйте другое слово.</p><button class="toggleIndex" aria-expanded="false">'+icon('plus')+' Все разделы</button><a href="#'+(plan?'guide/entry-course':'training')+'">'+(plan?'К программе курса':'Перейти к тренировкам')+icon('arrow')+'</a></aside>'+
 '<article tabindex="-1"><div class="kicker">'+label+' '+pad(n+1)+' <b></b> '+(plan?(obj.duration+' мин'):esc(obj.source))+'</div><h2>'+esc(obj.title)+'</h2>'+
 (plan?'<p style="margin-top:14px;font-weight:600">'+esc(obj.players)+'</p>':'')+
 (obj.id==='comms'?'<a class="textlink sublesson" href="#guide/acre">Как настроить AN/PRC-152 в ACRE2 '+icon('arrow')+'</a>':'')+
 (obj.id==='acre'?'<a class="textlink sublesson" href="#guide/comms">К главе о радиообмене '+icon('arrow')+'</a>':'')+
 (plan?'':chapterLinks(obj))+(obj.lead?'<p class="summary">'+esc(obj.lead)+'</p>':'<div class="summary" aria-hidden="true"></div>')+
 (plan?stages(obj):lesson(obj))+
 (obj.id==='acre'?'<a class="textlink" href="#training/radio-lab">Практика связи в паре '+icon('arrow')+'</a>':'')+
 '<div class="line">'+(n?'<a class="textlink" href="#'+mode+'/'+list[n-1].id+'">'+icon('arrow','reverse')+' Назад</a>':'<a class="textlink" href="#home">На главную</a>')+
 '<a class="btn red" href="#'+(next?mode+'/'+next.id:plan?'guide':'training')+'">'+(next?(plan?'Следующее занятие':'Следующая глава'):plan?'К методичке':'К тренировкам')+icon('arrow')+'</a></div></article></div>';
 window.renderLessonImages(obj,plan);
 const links=$$('#indexLinks a'),search=$('#searchBox'),exp=$('.toggleIndex');
 const isDone=v=>plan?v.check.every((_,i)=>get(v.id+'-'+i)==='1'):get('read-'+v.id)==='1';
 function score(){
  const done=list.filter(isDone).length;
  $('#progress').value=done;$('#score').textContent=done+' из '+list.length;
  links.forEach((a,i)=>a.querySelector('.complete').hidden=!isDone(list[i]))
 }
 score();
 function expand(on){
  exp.setAttribute('aria-expanded',String(on));exp.innerHTML=icon('plus')+(on?' Свернуть':' Все разделы');
  $('#indexLinks').classList.toggle('expanded',on)
 }
 exp.onclick=()=>{if(search.value){search.value='';filter()}else expand(exp.getAttribute('aria-expanded')!=='true')};
 function filter(){
  const q=search.value.toLowerCase().trim().replaceAll('ё','е');
  expand(Boolean(q));
  links.forEach((a,i)=>{
   const v=list[i],txt=[v.title,v.source,v.lead,...(plan?v.stages:v.sections).flatMap(s=>[s.title,s.text,...(s.items||[])]),...(v.check||[])].join(' ').toLowerCase().replaceAll('ё','е');
   a.hidden=!txt.includes(q)
  });
  $$('#indexLinks .bookSource').forEach(label=>{
   let a=label.nextElementSibling;
   while(a?.matches('a[hidden]'))a=a.nextElementSibling;
   label.hidden=!a?.matches('a')
  });
  $('#notfound').hidden=links.some(a=>!a.hidden)
 }
 search.oninput=filter;
 $$('.check input').forEach(el=>el.onchange=()=>{put(el.dataset.mark,el.checked?'1':'0');score()});
 if(plan)prepareTimer(obj);
 if(matchMedia('(min-width:731px)').matches)requestAnimationFrame(()=>{
  const listEl=$('.catalog'),a=links[n];if(listEl&&a.isConnected&&a.offsetTop+a.offsetHeight>listEl.clientHeight)listEl.scrollTop=a.offsetTop-listEl.clientHeight*.55
 })
}
function testScore(obj){
 const count=window.RT_TESTS[obj.id].length;
 const raw=get('quiz-'+obj.id+'-'+count);
 return raw===null?'':('Лучший результат — '+Number(raw)+' из '+count)
}
function testLink(obj){
 const questions=window.RT_TESTS[obj.id],score=testScore(obj);
 return '<div class="testLink"><div><strong>Самопроверка по главе</strong><small>'+questions.length+' вопросов'+(score?' · '+score:'')+'</small></div>'+
 '<a class="btn red" href="#tests/'+obj.id+'">Пройти тест '+icon('arrow')+'</a></div>'
}
function testCatalogue(){
 document.title='Тесты по главам | RT MARSOC';
 const entries=guide.map((item,k)=>{
  const score=testScore(item),count=window.RT_TESTS[item.id].length;
  return '<li><a href="#tests/'+item.id+'"><span class="testNo">'+pad(k+1)+'</span><span class="testName"><strong>'+esc(item.title)+'</strong><small>'+count+' вопросов'+(score?' · '+score:'')+'</small></span>'+icon('arrow')+'</a></li>'
 }).join('');
 reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+' На главную</a><h1>Тесты по главам</h1><p>Выберите тему. После каждого ответа вы увидите пояснение. Лучший балл хранится в браузере. После завершения теста результат будет доступен командованию.</p>'+drawTabs('tests')+'</div></div>'+
 '<div class="block catalogueTests"><ol>'+entries+'</ol></div>';
 window.scrollTo({top:0,behavior:'instant'})
}
const quizSessions=new Map();
async function submitQuiz(id,attempt){
 try{
  attempt.attemptId??=crypto.randomUUID();
  const {ok,score,total}=await window.RTGallery.unitRequest('tests','submit',{
   chapterId:id,answers:attempt.answers,attemptId:attempt.attemptId
  });
  if(ok&&total===attempt.answers.length&&Number.isInteger(score)&&score>=0&&score<=total)return score
 }catch{/* Retry the same attempt if the server response was lost. */}
 return null
}
function testPage(id){
 const n=guide.findIndex(obj=>obj.id===id);
 if(n<0){testCatalogue();return}
 const obj=guide[n],questions=window.RT_TESTS[id],count=questions.length;
 document.title='Тест · '+obj.title+' | RT MARSOC';
 reading.innerHTML='<div class="testpage block"><a class="textlink" href="#tests">'+icon('arrow','reverse')+' Все тесты</a>'+
 '<h1>'+esc(obj.title)+'</h1><p>Командование увидит последний и лучший результаты, дату прохождения и число попыток. Ответы видны только вам. Допуск выдаёт командир.</p>'+
 '<div class="line"><strong class="label" id="stepTest"></strong><button class="textlink" id="resetTest">Начать заново</button></div>'+
 '<progress id="testProgress" max="'+count+'" aria-label="Пройдено вопросов"></progress>'+
 '<section class="exercise quiz" id="testBody" aria-live="polite"></section>'+
 '<div class="line testnav"><a id="lessonRef" href="#guide/'+id+'" class="textlink">К материалу главы</a><button type="button" class="btn red" id="nextTest"></button></div></div>';
 const box=$('#testBody'),next=$('#nextTest'),step=$('#stepTest'),progress=$('#testProgress'),reset=$('#resetTest');
 let state=quizSessions.get(id);
 function begin(){
  state={i:0,answers:[]};quizSessions.set(id,state);show()
 }
 async function save(attempt){
  const status=$('#testSave'),retry=$('#retryTest');
  retry.hidden=true;
  status.textContent='Сохраняем результат…';
  const score=await (attempt.submission??=submitQuiz(id,attempt));
  if(!status.isConnected||quizSessions.get(id)!==attempt)return;
  if(score===null){
   status.textContent='Не удалось подтвердить сохранение. Повторите отправку, прежде чем начинать новый тест.';
   retry.hidden=false;
   retry.onclick=()=>{
    if(retry.hidden||quizSessions.get(id)!==attempt)return;
    attempt.submission=null;save(attempt)
   };
   return
  }
  box.querySelector('h2').textContent='Верно '+score+' из '+count;
  status.textContent='Результат сохранён и доступен командованию.'
 }
 function show(){
  const {i,answers}=state;
  progress.value=answers.length;
  reset.hidden=i===count;
  next.hidden=false;
  if(i===count){
   const correct=questions.filter((q,k)=>answers[k]===q[2]).length;
   const key='quiz-'+id+'-'+count;
   put(key,String(Math.max(correct,Number(get(key))||0)));
   step.textContent='Тест завершён';
   box.innerHTML='<h2 tabindex="-1">Верно '+correct+' из '+count+'</h2>'+
    '<p role="status" id="testSave"></p><button hidden type="button" class="textlink" id="retryTest">Повторить отправку</button>'+
    '<p>'+(correct===count?'Все ответы верны.':'Разберите ошибки и повторите тест, когда будете готовы.')+'</p>'+
    questions.map(([q,options,yes,explain],k)=>answers[k]===yes?'':'<div class="reviewAnswer"><strong>'+esc(q)+'</strong><p>Ваш ответ — '+esc(options[answers[k]])+'</p><p>Верный ответ — '+esc(options[yes])+'</p><p>'+esc(explain)+'</p></div>').join('')+
    (guide[n+1]?'<a class="textlink" href="#guide/'+guide[n+1].id+'">Следующая глава '+icon('arrow')+'</a>':'<a class="textlink" href="#tests">Все тесты '+icon('arrow')+'</a>');
   save(state);
   next.textContent='Пройти ещё раз';next.onclick=begin
  }else{
   const [q,options,yes,explain]=questions[i];
   step.textContent='Вопрос '+(i+1)+' из '+count;
   next.hidden=true;next.textContent=i===count-1?'Показать результат':'Следующий вопрос';
   next.onclick=()=>{if(answers.length===i+1){state.i++;show()}};
   box.innerHTML='<h2 tabindex="-1">'+esc(q)+'</h2>'+options.map((t,j)=>'<button type="button" class="answer"><i>'+pad(j+1)+'</i><span>'+esc(t)+'</span></button>').join('')+'<p id="explain"></p>';
   const buttons=[...box.querySelectorAll('button')];
   function feedback(j){
    buttons.forEach(b=>b.disabled=true);
    buttons[yes].classList.add('good');
    if(j!==yes)buttons[j].classList.add('bad');
    progress.value=answers.length;
    $('#explain').textContent=(j===yes?'Верно. ':'Правильный ответ — '+options[yes]+'. ')+explain;
    next.hidden=false
   }
   if(answers.length>i)feedback(answers[i]);
   else buttons.forEach((b,j)=>b.onclick=()=>{
    if(answers.length!==i)return;
    answers.push(j);feedback(j);
    next.focus({preventScroll:true});
    if(next.getBoundingClientRect().bottom>innerHeight) next.scrollIntoView({block:'end',behavior:'instant'})
   })
  }
  box.querySelector('h2').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'})
 }
 reset.onclick=begin;
 if(state)show();else begin()
}
let lastValidated=0;
function showLibrary(data){
 if(!data||!Array.isArray(data.guide)||!data.tests||!data.images||!Array.isArray(data.training))return false;
 guide=data.guide;training=data.training;window.RT_TESTS=data.tests;window.RT_IMAGES=data.images;
 lastValidated=Date.now();
 return true
}
const unitSections=['roster','awards','reports'];
const studySections=['guide','training','tests'];
const currentSection=()=>location.hash.slice(1).split('/')[0];
function restrictedPage(){return unitSections.includes(currentSection())||studySections.includes(currentSection())}
function setMemberLinks(enabled){
 for(const element of $$('[data-members]'))element.hidden=!enabled;
 for(const element of $$('[data-guest]'))element.hidden=enabled;
}
let checkingSession=true;
const accessNotice=$('#accessNotice');
const retryStudy=$('#retryStudy');
function memberNotice(waiting){
 accessNotice.hidden=false;retryStudy.hidden=waiting;
 accessNotice.querySelector('span').textContent=waiting?'Открываем материалы…':'Не удалось загрузить материалы. Проверьте подключение.';
}
async function recheckLibrary(force=false){
 if(!window.RTGallery||(!force&&(!lastValidated||Date.now()-lastValidated<120000)))return;
 const result=await window.RTGallery.loadLibrary();
 if(result){
  const first=!guide.length;
  if(showLibrary(result)&&first&&studySections.includes(currentSection()))route();
  accessNotice.hidden=true
 }else if(!guide.length&&window.RTGallery.active())memberNotice(false)
}
retryStudy.onclick=()=>{memberNotice(true);recheckLibrary(true)};
window.RTStudy=Object.freeze({
 restrictedPage,
 loading(){
  if(join.open)join.close();
  applicantId='';form.reset();setJoinError();showReceipt();
  setMemberLinks(true);
  if(unitSections.includes(currentSection()))route();
  else if(!checkingSession||restrictedPage())memberNotice(true)
 },
 failed:()=>memberNotice(false),
 unlock(data,restoring=false){
  if(!showLibrary(data)){memberNotice(false);return}
  accessNotice.hidden=true;
  if(unitSections.includes(currentSection()))return;
  if(restrictedPage())route();
  else if(!restoring&&!document.querySelector('dialog[open]')&&!location.hash.startsWith('#gallery'))location.hash='#guide'
 },
 lock(reason=''){
  window.RTUnit?.close();setMenu(false);
  for(const viewer of $$('dialog.lesson-viewer')){if(viewer.open)viewer.close();viewer.remove()}
  lastValidated=0;guide=[];training=[];window.RT_TESTS={};window.RT_IMAGES={};
  quizSessions.clear();clearInterval(ticking);reading.replaceChildren();accessNotice.hidden=true;
  setMemberLinks(false);
  if(!checkingSession&&restrictedPage()){history.replaceState(null,'','#about');route()}
  if(reason){
   retryStudy.hidden=true;
   accessNotice.querySelector('span').textContent=reason;
   accessNotice.hidden=false
  }
 }
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheckLibrary()});
setInterval(()=>{if(!document.hidden)recheckLibrary()},120000);
function route(){
 if(checkingSession)return;
 window.RTUnit?.close();setMenu(false);
 if(!window.RTGallery?.active())accessNotice.hidden=true;
 clearInterval(ticking);ticking=null;
 if(/^#guide\/force-recon(\/|$)/.test(location.hash))history.replaceState(null,'',location.hash.replace('force-recon','marsoc'));
 const [section,id,part]=location.hash.slice(1).split('/');
 const isBook=studySections.includes(section), isUnit=unitSections.includes(section);
 const isPrivate=isBook||isUnit;
 const scrollToChapter=isBook&&id&&!reading.hidden;
 if(isPrivate&&(!window.RTGallery?.active()||(isBook&&!guide.length))){
  $('#homeView').hidden=false;reading.hidden=true;reading.replaceChildren();syncFilm();
  document.title='Вход | RT MARSOC';
  requestAnimationFrame(()=>{
   if(!restrictedPage())return;
   if(window.RTGallery?.active()){
    if(studySections.includes(currentSection())&&!guide.length){memberNotice(true);recheckLibrary(true)}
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
 if(isBook)recheckLibrary();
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
  book(section,id);
  if(scrollToChapter||id){
   requestAnimationFrame(()=>{
    if(!$('.study'))return;
    const target=section==='guide'&&/^\d+$/.test(part)?document.getElementById('part-'+part):null;
    if(target)target.focus({preventScroll:true});
    const top=(target||$('.study')).getBoundingClientRect().top+window.scrollY-$('header').offsetHeight;
    window.scrollTo({top,behavior:'instant'})})
  }else window.scrollTo({top:0,behavior:'instant'})
 }else{
  reading.replaceChildren();document.title='RT MARSOC — Marine Raiders | Arma 3';
  if(['about','gallery'].includes(section))document.getElementById(section).scrollIntoView({behavior:reduce.matches?'instant':'smooth'});
  else window.scrollTo({top:0,behavior:'instant'})
 }
}
window.addEventListener('hashchange',route);
if('scrollRestoration'in history)history.scrollRestoration='manual';
async function startRoute(){
 // Deferred scripts finish before DOMContentLoaded. A saved session may still be restoring.
 try{await window.RTGallery?.ready}catch{/* The sign-in dialog remains available to guests. */}
 checkingSession=false;
 route()
}
if(document.readyState==='complete')startRoute();
else document.addEventListener('DOMContentLoaded',startRoute,{once:true});
