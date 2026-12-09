-- Contrat des saisies de présence groupées Arabe, Tahfiz et Wushu.
-- À exécuter via: npx supabase test db --local

begin;
select plan(9);

select has_function('public', 'record_arabic_class_session', 'RPC de séance de classe Arabe');
select has_function('public', 'record_tahfiz_class_session', 'RPC de séance de classe Tahfiz');
select has_function('public', 'record_wushu_class_attendance', 'RPC de présence de classe Wushu');
select has_function_privilege('authenticated', 'public.record_arabic_class_session(uuid,date,text,text,uuid,boolean,jsonb)', 'EXECUTE', 'Accès authentifié Arabe');
select has_function_privilege('authenticated', 'public.record_tahfiz_class_session(uuid,date,text,smallint,smallint,smallint,uuid,boolean,jsonb)', 'EXECUTE', 'Accès authentifié Tahfiz');
select has_function_privilege('authenticated', 'public.record_wushu_class_attendance(uuid,jsonb)', 'EXECUTE', 'Accès authentifié Wushu');
select ok(not has_function_privilege('anon', 'public.record_arabic_class_session(uuid,date,text,text,uuid,boolean,jsonb)', 'EXECUTE'), 'RPC Arabe inaccessible à anon');
select ok(not has_function_privilege('anon', 'public.record_tahfiz_class_session(uuid,date,text,smallint,smallint,smallint,uuid,boolean,jsonb)', 'EXECUTE'), 'RPC Tahfiz inaccessible à anon');
select ok(not has_function_privilege('anon', 'public.record_wushu_class_attendance(uuid,jsonb)', 'EXECUTE'), 'RPC Wushu inaccessible à anon');

select * from finish();
rollback;
