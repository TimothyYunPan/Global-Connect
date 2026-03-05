insert into profiles (id, full_name, full_name_zh, role_type, bio, bio_zh)
values
  (
    '11111111-1111-1111-1111-111111111111',
    'Wei-Lin Chen',
    '陈伟林',
    'mentor',
    'I moved from Taipei to the Bay Area in 2015 after completing my MS at Stanford. I have navigated H-1B sponsorship and career pivots.',
    '我于2015年从台北搬到湾区，在斯坦福大学完成硕士学位后进入科技行业。'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'Mei-Ling Zhang',
    '张美玲',
    'mentor',
    'Born in Shanghai, studied at the Royal College of Art in London, now designing collaborative tools.',
    '出生于上海，在伦敦皇家艺术学院学习，现在从事协作工具设计。'
  )
on conflict (id) do nothing;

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
    '资深软件工程师',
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
    '产品设计师',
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
on conflict (id) do nothing;

insert into mentor_milestones (mentor_profile_id, sort_order, type, label, flag, year)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 0, 'origin', 'Taipei, Taiwan', '🇹🇼', '2013'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 1, 'education', 'MS CS, Stanford', null, '2015'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 2, 'destination', 'San Francisco, USA', '🇺🇸', '2015'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 3, 'career', 'Sr. SWE @ Google', null, '2020'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 0, 'origin', 'Shanghai, China', '🇨🇳', '2016'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 1, 'education', 'MA Design, RCA London', null, '2018'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 2, 'destination', 'London, UK', '🇬🇧', '2018'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 3, 'career', 'Product Designer @ Figma', null, '2021')
on conflict (mentor_profile_id, sort_order) do nothing;

insert into mentor_languages (mentor_profile_id, language)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mandarin'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'English'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Mandarin'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'English')
on conflict (mentor_profile_id, language) do nothing;

insert into mentor_tags (mentor_profile_id, tag, tag_zh)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'H-1B Expert', 'H-1B 专家'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Career Switcher', '职业转型'),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'FAANG', '大厂经验'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'UX/UI Design', 'UX/UI 设计'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Portfolio Review', '作品集评审'),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'UK Visa', '英国签证')
on conflict (mentor_profile_id, tag) do nothing;

insert into mentor_availability_slots (mentor_profile_id, day, slot_index, is_available)
values
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mon', 0, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mon', 1, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Tue', 2, true),
  ('aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Thu', 5, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Tue', 1, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Wed', 3, true),
  ('aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Fri', 6, true)
on conflict (mentor_profile_id, day, slot_index) do nothing;

insert into appointments (
  id,
  mentor_profile_id,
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
    'Wei-Lin Chen',
    '陈伟林',
    '2026-03-10',
    '10:00 AM',
    'confirmed',
    'sent',
    'I would love to discuss H-1B visa preparation strategies.'
  ),
  (
    'bbbbbbb2-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    'Mei-Ling Zhang',
    '张美玲',
    '2026-03-12',
    '2:00 PM',
    'pending',
    'sent',
    'Can you review my UX portfolio before my interview?'
  )
on conflict (id) do nothing;
