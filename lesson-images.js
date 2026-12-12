(() => {
  'use strict';

  // The archival photographs illustrate the topic. Only the ACRE2 image shows the game.
  const pictures = {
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
    acre152: ['AN/PRC-152 в ACRE2. Клавиша PRE справа внизу меняет канал. Volume Controls слева регулирует громкость.',
      'Игровое окно AN/PRC-152 с подписями элементов управления и дисплеем над клавиатурой']
  };
  const trainingImages = {
    'first-session': 'start', 'radio-lab': 'comms', 'cqb-lab': 'cqb',
    'field-lab': 'field', 'ambush-lab': 'ambush'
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
    const image = new Image();
    image.alt = source.alt;
    image.src = source.src;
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
    opener.closest('article').append(viewer);
    viewer.showModal();
  }

  function figure(key) {
    const [caption, alt] = pictures[key];
    const ui = key === 'acre152';
    const wrap = document.createElement('figure');
    wrap.className = 'lesson-image' + (ui ? ' lesson-interface' : '');
    wrap.innerHTML = `
      <button type="button" aria-haspopup="dialog">
        <img decoding="async">
        <svg aria-hidden="true"><use href="#plus"/></svg>
      </button>
      <figcaption><strong></strong><span></span></figcaption>`;
    const button = wrap.querySelector('button');
    const photo = wrap.querySelector('img');
    button.setAttribute('aria-label', 'Увеличить изображение. ' + alt);
    wrap.querySelector('strong').textContent = ui ? 'Arma 3' : 'USMC';
    wrap.querySelector('span').textContent = caption;
    photo.alt = alt;
    photo.loading = ui ? 'lazy' : 'eager';
    photo.onerror = () => wrap.remove();
    photo.src = 'assets/guide/' + key + (ui ? '.png' : '.jpg');
    button.onclick = () => openViewer(button, photo, caption);
    return wrap;
  }

  window.renderLessonImages = (obj, plan) => {
    const article = document.querySelector('.study article');
    const summary = article?.querySelector('.summary');
    if (!summary || article.querySelector('.lesson-image')) return;
    const key = plan ? trainingImages[obj.id] : (obj.image || obj.id);
    if (!Object.hasOwn(pictures, key)) return;
    summary.after(figure(key));
    if (key === 'comms') {
      const section = [...article.querySelectorAll('.lesson')].find(
        el => el.querySelector('h3')?.textContent.includes('AN/PRC-152')
      );
      if (section) (plan ? section.querySelector('div') : section).append(figure('acre152'));
    }
  };
})();
