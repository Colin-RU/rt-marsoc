'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const guide=[...window.RT_MANUAL,window.RT_ACRE], training=window.RT_TRAINING;
let slide=0;
const captions={hero:'Ночные учения морской пехоты США',coast:'Морские пехотинцы на побережье',team:'Учения Raven, Нэшвилл',hangar:'Совместные занятия в ангаре',training:'Учения в Южной Корее',climb:'Marine Raiders на морских учениях',dive:'Учения Caribbean Coastal Warrior',jump:'Учения в Филиппинском море',swim:'Центр подготовки Marine Raiders',course:'Занятия на базе Кэмп-Хансен'};
const scenes=['hero','coast','team','jump'];
const menu=$('#menuToggle'), media=$('#media'), join=$('#join'), player=$('#player');
function setMenu(open){menu.setAttribute('aria-expanded',String(open));$('#navigation').classList.toggle('open',open)}
menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!menu.contains(e.target))setMenu(false)});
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
 if(e.key==='Escape')setMenu(false);
});
const form=$('#candidate'), feedback=$('#feedback'), send=form.querySelector('button[type="submit"]');
let session='',busy=false;
function setStep(step){
 const submit=step===2;
 $('#fields').hidden=step!==1;$('#confirm').hidden=!submit;$('#done').hidden=step!==3;
 $('#joinTitle').textContent=['','Заявка на вступление','Проверьте Discord','Заявка отправлена'][step];
 form.hidden=step===3;form.elements.code.disabled=!submit;
 send.querySelector('span').textContent=submit?'Отправить заявку':'Получить код в Discord';
 feedback.textContent='';join.scrollTop=0;
 if(submit&&join.open)form.elements.code.focus()
}
$$('[data-join]').forEach(b=>b.onclick=()=>{
 if(form.hidden){form.reset();session='';setStep(1)}
 join.showModal()
});
$('.backToForm').onclick=()=>{if(!busy){session='';form.elements.code.value='';setStep(1)}};
const messages={
 invalid:'Проверьте заполнение полей. Используйте обычный текст без ссылок и упоминаний.',
 membership:'Проверьте ID своего профиля. Вступите в Discord RT и примите правила сервера, прежде чем получить код.',
 dm:'Включите личные сообщения от участников сервера RT. Запросить код повторно можно через 65 секунд.',
 member:'У вас уже есть доступ к сообществу. Игрокам RT, участникам USMC и администрации код для вступления не нужен. Для публикации откройте «Галерея» → «Добавить материал».',
 existing:'Анкета уже поступила. Дождитесь ответа в Discord. Повторная подача доступна через 12 часов после отправки и завершения проверки.',
 code:'Проверьте шесть цифр. Код действует 10 минут, доступно пять попыток. Можно вернуться к анкете и запросить новый.',
 rate:'Слишком много попыток. Между запросами кода должно пройти не меньше 65 секунд. Если лимит исчерпан, попробуйте позже.',
 discord:'Не удалось связаться с Discord. Проверьте личные сообщения и повторите позже.',
 origin:'Откройте форму на сайте RT MARSOC и повторите попытку.',
 service:'Сервис временно недоступен. Ответы остались в форме. Попробуйте ещё раз или обратитесь в Discord к RT Team.'
};
form.onsubmit=async e=>{
 e.preventDefault(); if(busy)return;
 const data=Object.fromEntries(new FormData(form));
 for(const k of ['nick','schedule','about']){
  if(data[k].trim().length<(k==='about'?10:2)||/(https?:|discord\.gg|www\.|@everyone|@here)/i.test(data[k])){
   feedback.textContent=messages.invalid; return
  }
 }
 const body=session?{...data,action:'submit',consent:data.consent==='on',session}:{action:'code',uid:data.uid,website:data.website};
 busy=true;send.disabled=true;feedback.textContent='';
 send.querySelector('span').textContent=session?'Отправляем…':'Запрашиваем код…';
 try{
  const res=await fetch('https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/recruit',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  const payload=await res.json();
  if(!res.ok||!payload.ok)throw Error(payload.error||'service');
  if(!session&&payload.session){ session=payload.session;setStep(2) }
  else if(session&&payload.ref){$('#receipt').textContent=payload.ref;form.reset();session='';setStep(3)}
  else throw Error('service')
 }catch(err){
  feedback.textContent=messages[err.message]||messages.service;
  send.querySelector('span').textContent=session?'Отправить заявку':'Получить код в Discord'
 }finally{busy=false;send.disabled=false}
};
const reading=$('#reading');
const get=k=>{try{return localStorage.getItem('rt-v1-'+k)}catch{return null}};
const put=(k,v)=>{try{localStorage.setItem('rt-v1-'+k,v)}catch{}};
function checklist(obj){
 return '<div class="exercise"><h3>Проверка готовности</h3>'+obj.check.map((t,i)=>'<label class="check"><input type="checkbox" data-mark="'+obj.id+'-'+i+'" '+(get(obj.id+'-'+i)==='1'?'checked':'')+'><span>'+esc(t)+'</span></label>').join('')+'</div>'
}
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
 return obj.sections.map((s,i)=>'<section class="lesson" tabindex="-1" id="part-'+(i+1)+'"><h3>'+esc(s.title)+'</h3>'+para(s.text)+rows(s)+'</section>').join('')+
 '<label class="check finished"><input type="checkbox" data-mark="read-'+obj.id+'" '+(get('read-'+obj.id)==='1'?'checked':'')+'>Раздел прочитан</label>'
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
  '<li><a href="#guide/'+obj.id+'/'+(i+1)+'">'+esc(s.title)+'</a></li>'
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
 (plan?'Дополнительные занятия в Arma 3. Выберите план и запустите таймер. Программы из документов открываются в методичке.':'Выдержки из четырёх учебных документов RT. В оглавлении главы сгруппированы по источникам. В конце — дополнение по ACRE2 для Arma 3.')+'</p>'+drawTabs(mode)+'</div></div>'+
 '<div class="study block"><aside class="catalog"><div class="line"><strong class="label">'+(plan?'Планы занятий':'Содержание')+'</strong><small id="score"></small></div><progress id="progress" max="'+list.length+'" aria-label="Прогресс"></progress><label>'+icon('search')+'<input type="search" aria-label="Поиск по разделам" id="searchBox" placeholder="Поиск по '+(plan?'занятиям':'главам')+'"></label><div id="indexLinks">'+list.map((v,i)=>indexEntry(v,i,list,mode,n)).join('')+'</div><p id="notfound" hidden>Ничего не найдено. Попробуйте другое слово.</p><button class="toggleIndex" aria-expanded="false">'+icon('plus')+' Все разделы</button><a href="#'+(plan?'guide/entry-course':'training')+'">'+(plan?'К исходной программе':'Перейти к тренировкам')+icon('arrow')+'</a></aside>'+
 '<article tabindex="-1"><div class="kicker">'+label+' '+pad(n+1)+' <b></b> '+(plan?(obj.duration+' мин'):esc(obj.source))+'</div><h2>'+esc(obj.title)+'</h2>'+
 (plan?'<p style="margin-top:14px;font-weight:600">'+esc(obj.players)+'</p>':'')+
 (obj.id==='comms'?'<a class="textlink sublesson" href="#guide/acre">Как настроить AN/PRC-152 в ACRE2 '+icon('arrow')+'</a>':'')+
 (obj.id==='acre'?'<a class="textlink sublesson" href="#guide/comms">Радиопереговоры из методички SC '+icon('arrow')+'</a>':'')+
 (plan?'':chapterLinks(obj))+'<p class="summary">'+esc(obj.lead)+'</p>'+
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
function testPage(){
 const questions=[
 ['Сколько звеньев входит в отделение в «Общей информации»?',['Одно','Два','Три'],1,'В состав отделения входят Fire team 1 и Fire team 2.','team'],
 ['Кто входит в командование отделения по штатной структуре?',['Только командир','Командир и два командира звеньев','Командир, его помощник и санитар'],2,'В документе перечислены Squad leader, Assistant squad leader и Corpsman.','team'],
 ['Что в программе начального курса стоит сразу после вводной части?',['Радиопереговоры','Взаимодействие с техникой','Порядок передвижения'],0,'Второй пункт программы — радиопереговоры.','entry-course'],
 ['Какая пара позывных приведена в примере радиопереговоров из «Методички SC»?',['Штаб и Bravo 2','Штаб и Alpha 1-1','Alpha 1-1 и Bravo 1-2'],1,'В примере Штаб обращается к Alpha 1-1.','comms'],
 ['Какой индекс в разделе «Позывные» методички SC закреплён за санитаром?',['1','2','3'],2,'В нумерации из этого раздела 3 — медик (санитар).','comms'],
 ['Как называется доклад о боеготовности в материалах RT?',['ACEREP','ACRE2','CBA_A3'],0,'В материалах RT используется название ACEREP.','reports'],
 ['Как открыть окно выбранной рации в стандартной раскладке ACRE2?',['Caps Lock','Ctrl + Alt + Caps Lock','Tab'],1,'Действие Open Active Radio открывает интерфейс выбранной рации. Сверьте клавиши в настройках дополнений.','acre'],
 ['Что меняют кнопки PRE в игровом интерфейсе AN/PRC-152?',['Громкость местной речи','Канал TeamSpeak','Канал игровой рации'],2,'PRE переключает готовые каналы AN/PRC-152 в ACRE2.','acre']
 ];
 document.title='Тесты | RT MARSOC';
 reading.innerHTML='<div class="bookCover"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+' На главную</a><h1>Тесты</h1><p>Самопроверка по материалам RT и управлению ACRE2. Результат видите только вы.</p>'+drawTabs('tests')+'</div></div><div class="testpage block"><div class="line"><strong class="label" id="stepTest"></strong><button class="textlink" id="resetTest">Начать заново</button></div><progress id="testProgress" max="'+questions.length+'" aria-label="Пройдено вопросов"></progress><section class="exercise quiz" id="testBody" aria-live="polite"></section><div class="line testnav"><a id="lessonRef" class="textlink"></a><button type="button" class="btn red" id="nextTest"></button></div></div>';
 let i=0,correct=0;
 const box=$('#testBody'),ref=$('#lessonRef'),next=$('#nextTest'),step=$('#stepTest'),progress=$('#testProgress');
 function begin(){i=0;correct=0;show()}
 function show(){
  progress.value=i;
  if(i===questions.length){
   step.textContent='Готово';
   box.innerHTML='<h2>Верно '+correct+' из '+questions.length+'</h2><p>Вопросы можно пройти повторно в любом порядке чтения глав.</p>';
   ref.href='#guide';ref.textContent='Открыть методичку';next.hidden=false;next.textContent='Повторить';next.onclick=begin;return
  }
  const [q,options,yes,explain,key]=questions[i];
  step.textContent='Вопрос '+(i+1)+' из '+questions.length;
  ref.href='#guide/'+key;ref.textContent='К материалу';
  next.hidden=true;next.textContent=i===questions.length-1?'Показать результат':'Следующий вопрос';
  next.onclick=()=>{i++;show()};
  box.innerHTML='<h3>'+esc(q)+'</h3>'+options.map((t,j)=>'<button type="button" class="answer"><i>'+pad(j+1)+'</i>'+esc(t)+'</button>').join('')+'<p id="explain"></p>';
  const buttons=[...box.querySelectorAll('button')];
  buttons.forEach((b,j)=>b.onclick=()=>{
   buttons.forEach(x=>x.disabled=true);buttons[yes].classList.add('good');
   if(j===yes)correct++;else b.classList.add('bad');
   progress.value=i+1;$('#explain').textContent=(j===yes?'Верно. ':'Правильный ответ — '+options[yes]+'. ')+explain;next.hidden=false
  })
 }
 $('#resetTest').onclick=begin;begin()
}
function route(){
 const [section,id,part]=location.hash.slice(1).split('/');
 const isBook=['guide','training','tests'].includes(section);
 const scrollToChapter=isBook&&id&&!reading.hidden;
 clearInterval(ticking);ticking=null;
 $('#homeView').hidden=isBook;reading.hidden=!isBook;
 syncFilm();
 $$('#navigation a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section));
 if(isBook){
  if(section==='tests'){testPage();window.scrollTo({top:0,behavior:'instant'});return}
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
route();
