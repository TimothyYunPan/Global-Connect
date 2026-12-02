begin;

-- ---------------------------------------------------------
-- 1) profiles (identity only)
-- ---------------------------------------------------------
insert into profiles (
  id,
  email,
  full_name,
  full_name_zh,
  role_type,
  bio,
  bio_zh,
  preferred_language
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    'weilin@example.com',
    'Wei-Lin Chen',
    '陳偉林',
    'mentor',
    null,
    null,
    'en'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'meiling@example.com',
    'Mei-Ling Zhang',
    '張美玲',
    'mentor',
    null,
    null,
    'en'
  )
on conflict (id) do update
set
  email = excluded.email,
  full_name = excluded.full_name,
  full_name_zh = excluded.full_name_zh,
  role_type = excluded.role_type,
  preferred_language = excluded.preferred_language,
  updated_at = now();

-- ---------------------------------------------------------
-- 2) mentee_profiles (mentee-specific bio/pathway)
-- ---------------------------------------------------------
insert into mentee_profiles (
  profile_id,
  bio,
  pathway_origin,
  pathway_destination
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    'I moved from Taipei to the Bay Area in 2015 after completing my MS at Stanford. I have navigated H-1B sponsorship and career pivots.',
    'Taiwan',
    'USA'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'Born in Shanghai, studied at the Royal College of Art in London, now designing collaborative tools.',
    'Mainland China',
    'UK'
  )
on conflict (profile_id) do update
set
  bio = excluded.bio,
  pathway_origin = excluded.pathway_origin,
  pathway_destination = excluded.pathway_destination,
  updated_at = now();

-- ---------------------------------------------------------
-- 3) mentor_profiles
-- ---------------------------------------------------------
insert into mentor_profiles (
  id,
  profile_id,
  title,
  title_zh,
  company,
  origin,
  origin_flag,
  destination,
  destination_flag,
  industry,
  timezone,
  rating,
  sessions_count,
  is_active,
  is_verified
)
values
  (
    'aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    '11111111-1111-1111-1111-111111111111',
    'Senior Software Engineer',
    '資深軟體工程師',
    'Google',
    'Taiwan',
    '🇹🇼',
    'USA',
    '🇺🇸',
    'Tech',
    'America/Los_Angeles',
    4.9,
    128,
    true,
    true
  ),
  (
    'aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    '22222222-2222-2222-2222-222222222222',
    'Product Designer',
    '產品設計師',
    'Figma',
    'Mainland China',
    '🇨🇳',
    'UK',
    '🇬🇧',
    'Design',
    'Europe/London',
    4.8,
    92,
    true,
    true
  )
on conflict (id) do update
set
  title = excluded.title,
  title_zh = excluded.title_zh,
  company = excluded.company,
  origin = excluded.origin,
  origin_flag = excluded.origin_flag,
  destination = excluded.destination,
  destination_flag = excluded.destination_flag,
  industry = excluded.industry,
  timezone = excluded.timezone,
  rating = excluded.rating,
  sessions_count = excluded.sessions_count,
  is_active = excluded.is_active,
  is_verified = excluded.is_verified,
  updated_at = now();

-- ---------------------------------------------------------
-- 4) mentor_milestones
-- ---------------------------------------------------------
insert into mentor_milestones (mentor_profile_id, sort_order, type, label, flag, year, start_month, end_month)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 0, 'origin', 'Taipei, Taiwan', '🇹🇼', '2013-01', '2013-01', null),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 1, 'education', 'MS CS, Stanford', null, '2015-06', '2015-06', null),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 2, 'destination', 'San Francisco, USA', '🇺🇸', '2015-06', '2015-06', null),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 3, 'career', 'Sr. SWE @ Google', null, '2020-03', '2020-03', null),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 0, 'origin', 'Shanghai, China', '🇨🇳', '2016-01', '2016-01', null),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 1, 'education', 'MA Design, RCA London', null, '2018-06', '2018-06', null),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 2, 'destination', 'London, UK', '🇬🇧', '2018-06', '2018-06', null),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 3, 'career', 'Product Designer @ Figma', null, '2021-01', '2021-01', null)
on conflict (mentor_profile_id, sort_order) do update
set
  type = excluded.type,
  label = excluded.label,
  flag = excluded.flag,
  year = excluded.year,
  start_month = excluded.start_month,
  end_month = excluded.end_month;

-- ---------------------------------------------------------
-- 5) mentor_languages
-- ---------------------------------------------------------
insert into mentor_languages (mentor_profile_id, language)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mandarin'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'English'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Mandarin'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'English')
on conflict (mentor_profile_id, language) do nothing;

-- ---------------------------------------------------------
-- 6) mentor_tags
-- ---------------------------------------------------------
insert into mentor_tags (mentor_profile_id, tag, tag_zh)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'H-1B Expert', 'H-1B 專家'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Career Switcher', '職涯轉換'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'FAANG', '大型科技公司經驗'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'UX/UI Design', 'UX/UI 設計'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Portfolio Review', '作品集審查'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'UK Visa', '英國簽證')
on conflict (mentor_profile_id, tag) do update
set tag_zh = excluded.tag_zh;

-- ---------------------------------------------------------
-- 7) mentor_availability_slots
-- ---------------------------------------------------------
insert into mentor_availability_slots (mentor_profile_id, day, slot_index, is_available)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mon', 0, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mon', 1, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Tue', 2, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Thu', 5, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Tue', 1, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Wed', 3, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Fri', 6, true)
on conflict (mentor_profile_id, day, slot_index) do update
set is_available = excluded.is_available;

-- ---------------------------------------------------------
-- 8) appointments (NEW: mentee_journey_id)
-- ---------------------------------------------------------
insert into appointments (
  id,
  mentor_profile_id,
  mentee_journey_id,
  mentee_profile_id, -- legacy compatibility during transition
  mentor_display_name,
  mentor_display_name_zh,
  date,
  time_slot,
  status,
  type,
  message
)
values
  (
    'bbbbbbb1-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
    'aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    (select id from mentee_profiles where profile_id = '22222222-2222-2222-2222-222222222222'),
    '22222222-2222-2222-2222-222222222222',
    'Wei-Lin Chen',
    '陳偉林',
    '2026-03-10',
    '10:00 AM',
    'confirmed',
    'sent',
    'I would love to discuss H-1B visa preparation strategies.'
  ),
  (
    'bbbbbbb2-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    (select id from mentee_profiles where profile_id = '11111111-1111-1111-1111-111111111111'),
    '11111111-1111-1111-1111-111111111111',
    'Mei-Ling Zhang',
    '張美玲',
    '2026-03-12',
    '2:00 PM',
    'pending',
    'sent',
    'Can you review my UX portfolio before my interview?'
  )
on conflict (id) do update
set
  mentor_profile_id = excluded.mentor_profile_id,
  mentee_journey_id = excluded.mentee_journey_id,
  mentee_profile_id = excluded.mentee_profile_id,
  mentor_display_name = excluded.mentor_display_name,
  mentor_display_name_zh = excluded.mentor_display_name_zh,
  date = excluded.date,
  time_slot = excluded.time_slot,
  status = excluded.status,
  type = excluded.type,
  message = excluded.message;

commit;
