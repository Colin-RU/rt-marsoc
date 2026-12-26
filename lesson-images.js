(() => {
  'use strict';

  // The archival photographs illustrate the topic. UI and signal frames are from Arma 3.
  const pictures = {
    balikatan: ['Морпехи США и Филиппин на учениях Balikatan, Филиппины, 2016 год', 'Вид с борта во время совместных учений на Филиппинах'],
    start: ['Занятие в симуляторе VBS4. Ивакуни, 2025', 'Инструкторы и участники занятия за компьютерами в учебном классе'],
    team: ['Обсуждение задания с инструктором. Гавайи, 2025', 'Инструктор объясняет группе схему на доске'],
    comms: ['Занятие связистов. Кэмп-Пендлтон, 2025', 'Двое морских пехотинцев проверяют связь на открытой площадке'],
    map: ['Чтение карты. Кэмп-Пендлтон, 2021', 'Два участника занятия сверяют точки на бумажной карте'],
    transport: ['Посадка в MV-22B Osprey. Окинава, 2026', 'Морские пехотинцы идут по полю к конвертоплану'],
    recovery: ['Прибытие на совместные учения с MARSOC. Флорида, 2014', 'Группа у вертолёта в лучах низкого солнца'],
    cqb: ['Учебный город Туэнтинайн-Палмс. Калифорния, 2025', 'Кварталы многоэтажных зданий учебного города на фоне гор'],
    field: ['Полевые учения. Виргиния, 2018', 'Морские пехотинцы идут по высокой траве у леса'],
    ambush: ['Сбор колонны перед выездом. Кэмп-Пендлтон, 2025', 'Участники учений у ряда машин на фоне холмов'],
    debrief: ['Разбор учений. Калифорния, 2026', 'Участники разбора просматривают записи в блокнотах'],
    stopSignal: ['Стоп · Ctrl + Num 2', 'Сигнал «Стоп» в Arma 3'],
    goSignal: ['Продолжить движение · Ctrl + Num 4', 'Сигнал «Продолжить движение» в Arma 3'],
    acre152: ['Игровой интерфейс AN/PRC-152 в ACRE2.',
      'Игровое окно AN/PRC-152 с подписями элементов управления и дисплеем над клавиатурой']
  };
  function openViewer(opener, source, caption) {
    const viewer = document.createElement('dialog');
    viewer.className = 'lesson-viewer';
    viewer.setAttribute('aria-label', source.alt);
    viewer.innerHTML = `
      <div class="lesson-viewer-bar">
        <span></span>
        <button type="button" class="lesson-scale">Увеличить</button>
        <button type="button" class="lesson-dismiss" autofocus aria-label="Закрыть изображение">
          <svg aria-hidden="true"><use href="#close"/></svg>
        </button>
      </div>
      <div class="lesson-viewport" tabindex="0" role="region" aria-label="Просмотр изображения"></div>`;
    viewer.querySelector('span').textContent = caption;
    const frame = viewer.querySelector('.lesson-viewport');
    const scale = viewer.querySelector('.lesson-scale');
    const diagram=source.tagName.toLowerCase()==='svg';
    const image=diagram?source.cloneNode(true):new Image();
    if(diagram){
      viewer.setAttribute('aria-label',caption);
      frame.classList.add('lessonFigure','diagramFrame');
    }else{
      image.alt=source.alt;
      image.src=source.src;
    }
    frame.append(image);
    function zoom() {
      const enlarged = frame.classList.toggle('is-zoomed');
      scale.textContent = enlarged ? 'Вписать' : 'Увеличить';
      frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
      frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
    }
    image.onclick = zoom;
    scale.onclick = zoom;
    viewer.querySelector('.lesson-dismiss').onclick = () => viewer.close();
    viewer.onclick = event => {
      if (event.target === viewer) viewer.close();
    };
    viewer.onclose = () => viewer.remove();
    // Removing the article on route changes also removes its dialog.
    opener.closest('article,.testpage').append(viewer);
    viewer.showModal();
  }

  // Start nearby figures together so lessonAsset can batch their keys in one request.
  const pending = new WeakMap();
  const nearby = typeof IntersectionObserver === 'function' && new IntersectionObserver((entries, observer) => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting && target.isConnected) continue;
      observer.unobserve(target);
      const load = pending.get(target);
      pending.delete(target);
      if (target.isConnected) load?.();
    }
  }, {rootMargin:'1000px 0px'});

  const layouts = ['ranks','photos','diagrams','gestures','emblem','pairs'];
  function figure(key, plate) {
    const [caption, alt] = plate ? [plate.caption, plate.alt || plate.caption] : pictures[key];
    const ui = ['acre152', 'stopSignal', 'goSignal'].includes(key);
    const wrap = document.createElement('figure');
    wrap.className = 'lesson-image' + (ui ? ' lesson-interface' : '');
    wrap.dataset.asset = key;
    wrap.innerHTML = `
      <button type="button" aria-haspopup="dialog">
        <img decoding="async">
        <svg aria-hidden="true"><use href="#plus"/></svg>
        <span class="lesson-retry" hidden>Изображение не загрузилось. Повторить</span>
      </button>
      <figcaption><strong></strong><span></span></figcaption>`;
    const button = wrap.querySelector('button');
    const photo = wrap.querySelector('img');
    const retry = wrap.querySelector('.lesson-retry');
    const label = 'Увеличить изображение. ' + alt;
    if (plate) wrap.querySelector('strong').remove();
    else wrap.querySelector('strong').textContent = ui ? 'Arma 3' : 'USMC';
    wrap.querySelector('figcaption span').textContent = caption;
    photo.alt = alt;
    if (plate?.width && plate?.height) {
      photo.width = plate.width;
      photo.height = plate.height;
    }
    const defer = nearby && !plate?.quiz && !window.RT_IMAGES?.[key] && window.RTGallery?.lessonAsset;
    photo.loading = defer || plate?.quiz ? 'eager' : plate || ui ? 'lazy' : 'eager';
    let timer;
    function loaded(){
      clearTimeout(timer);
      button.disabled=false;
      wrap.classList.remove('is-loading');
    }
    photo.onload=loaded;
    photo.onerror = () => {
      loaded();
      retry.hidden = false;
      wrap.classList.add('is-missing');
      button.setAttribute('aria-label', 'Загрузить ещё раз. ' + alt);
      button.removeAttribute('aria-haspopup');
    };
    async function load(again=false) {
      clearTimeout(timer);
      retry.hidden = true;
      wrap.classList.remove('is-missing');
      wrap.classList.add('is-loading');
      button.disabled=true;
      let url=window.RT_IMAGES?.[key];
      if(!url&&window.RTGallery?.lessonAsset){
        try{url=await window.RTGallery.lessonAsset(key,again)}catch{url=null}
        if(!wrap.isConnected)return;
      }
      if (!url) { photo.onerror(); return; }
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-haspopup','dialog');
      if(plate?.quiz)timer=setTimeout(()=>{if(wrap.isConnected&&!photo.naturalWidth)photo.onerror()},15000);
      photo.src = url;
    }
    button.onclick = async () => {
      if (!retry.hidden) {
        button.disabled = true;
        try { if(window.RT_IMAGES?.[key]||!window.RTGallery?.lessonAsset)await window.refreshLessonAssets?.(); }
        finally { if (wrap.isConnected) load(true); }
        return;
      }
      openViewer(button, photo, caption);
    };
    if (defer) {
      button.disabled = true;
      wrap.classList.add('is-loading');
      pending.set(wrap, load);
      nearby.observe(wrap);
    } else load();
    return wrap;
  }

  window.addQuizPicture=(box,key,number)=>{
    const caption=number?'Рисунок '+number:'К вопросу';
    box.append(figure(key,{quiz:true,caption,alt:number?caption:'Иллюстрация к вопросу'}));
  };
  window.addQuizDiagram=(box,svg)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='lessonFigure quizDiagram';
    button.setAttribute('aria-label','Увеличить схему');
    button.setAttribute('aria-haspopup','dialog');
    button.append(svg);
    button.onclick=()=>openViewer(button,svg,'Схема к вопросу');
    box.append(button);
  };

  function plates(section, data, anchor) {
    const layout = layouts.includes(data.layout) ? data.layout : 'diagrams';
    const group = document.createElement('div');
    group.className = 'handbook-media handbook-' + layout;
    if (data.plateTitle) {
      const heading = document.createElement('h4');
      heading.textContent = data.plateTitle;
      group.append(heading);
    }
    const grid = document.createElement('div');
    grid.className = 'handbook-grid';
    for (const plate of data.plates) {
      if (plate?.key && plate.caption) grid.append(figure(plate.key, plate));
    }
    if (!grid.childElementCount) return;
    group.append(grid);
    if (anchor) {
      group.classList.add('inline-plates');
      anchor.after(group);
    } else section.insertBefore(group, section.querySelector('.sectionTest'));
    return group;
  }

  function insertPlates(section, data) {
    // Positions count headings and paragraphs in source order, starting at the section title.
    const anchors = section.querySelectorAll(':scope > h3, :scope > p, :scope > .lessonBlock > h4, :scope > .lessonBlock > p');
    const sets = new Map();
    for (const plate of data.plates) {
      const anchor = Number.isInteger(plate?.after) ? anchors[plate.after] : undefined;
      if (!sets.has(anchor)) sets.set(anchor, []);
      sets.get(anchor).push(plate);
    }
    let first;
    for (const [anchor, items] of sets) {
      const group = plates(section, {...data, plates:items}, anchor);
      if (!first) first = group;
    }
    return first;
  }

  window.renderLessonImages = obj => {
    const article = document.querySelector('.study article');
    const summary = article?.querySelector('.summary');
    if (!summary || article.querySelector('.lesson-image')) return;
    if (nearby) nearby.disconnect();
    const shortcuts = document.createElement('div');
    shortcuts.setAttribute('role','group');
    shortcuts.className = 'plate-shortcuts';
    shortcuts.setAttribute('aria-label','Иллюстрации главы');
    const key = obj.image || obj.id;
    const known = id => Object.hasOwn(pictures, id);
    if (known(key)) summary.after(figure(key));
    const sections = [...article.querySelectorAll('.lesson')];
    const hasInterface = obj.sections.some(s => s.image === 'acre152');
    let interfaceAdded = key === 'acre152' || hasInterface;
    sections.forEach((section, i) => {
      const data = obj.sections[i];
      if (!data) return;
      const {image, title, signals} = data;
      if (known(image) && image !== key) section.querySelector('h3').after(figure(image));
      if (data.plates?.length) {
        const group = insertPlates(section,data);
        if (!group) return;
        const jump = document.createElement('button');
        jump.type = 'button';
        jump.textContent = data.shortcut || data.plateTitle || data.title;
        jump.onclick = () => {
          const button = group.querySelector('button');
          if (button.disabled) group.tabIndex = -1;
          (button.disabled ? group : button).focus({preventScroll:true});
          group.scrollIntoView({block:'start'});
        };
        shortcuts.append(jump);
      }
      else if (Array.isArray(signals)) {
        const frames = signals.filter(known);
        if (frames.length) {
          const pair = document.createElement('div');
          pair.className = 'lessonSignals';
          pair.append(...frames.map(id => figure(id)));
          section.insertBefore(pair, section.querySelector('.sectionTest'));
        }
      }
      if (!interfaceAdded && key === 'comms' && title.includes('AN/PRC-152') && known('acre152')) {
        section.append(figure('acre152'));
        interfaceAdded = true;
      }
    });
    if (shortcuts.childElementCount) {
      const label = document.createElement('strong');
      label.textContent = 'Иллюстрации';
      shortcuts.prepend(label);
      summary.before(shortcuts);
    }
  };
})();
