alter table private.rt_quiz_badges drop constraint rt_quiz_badges_chapter_id_check,
  add constraint rt_quiz_badges_chapter_id_check check (chapter_id in ('unit-info','lore','reports','movement','cqb','transport','acre','aabn','aviation','jtac'));
