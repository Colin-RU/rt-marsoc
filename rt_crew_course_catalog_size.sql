alter table private.rt_exam_catalog
 drop constraint rt_exam_catalog_catalog_check,
 drop constraint rt_exam_catalog_guide_check,
 add constraint rt_exam_catalog_catalog_check check (jsonb_array_length(catalog) in (7,10)),
 add constraint rt_exam_catalog_guide_check check (jsonb_array_length(guide) = jsonb_array_length(catalog));
