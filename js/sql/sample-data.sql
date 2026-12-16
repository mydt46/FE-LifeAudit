

-- schedules: DEFAULT với daily_id=NULL và monthly_id=NULL
INSERT INTO public.schedules (
  start_time,
  end_time,
  plan,
  sub_plan
)
VALUES
  ('05:30:00', '06:00:00', 'Wake up, freshen up', NULL),
  ('06:00:00', '07:30:00', 'Study', 'English Listening & Vocab'),
  ('07:30:00', '08:00:00', 'Break / Exercise', NULL),
  ('08:00:00', '10:00:00', 'Deep Work', 'Top Priority #1'),
  ('10:00:00', '10:30:00', 'Break', NULL),
  ('10:30:00', '12:00:00', 'Work / Meetings', 'Review tiến độ dự án'),
  ('12:00:00', '13:30:00', 'Lunch / Rest', NULL),
  ('13:30:00', '15:30:00', 'Focused Tasks', 'Hoàn thành To-do list'),
  ('15:30:00', '16:00:00', 'Break', NULL),
  ('16:00:00', '17:30:00', 'Wrap up & Plan', 'Kiểm tra email & ghi chú'),
  ('18:00:00', '19:00:00', 'Break / Walk', NULL),
  ('20:00:00', '21:30:00', 'Reading & Reflection', 'Đọc sách 30 phút & viết nhật ký');
