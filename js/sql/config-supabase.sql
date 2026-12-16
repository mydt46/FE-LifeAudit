-- 1. Cấp quyền sử dụng schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated;
-- 2. Cấp quyền đọc/ghi trên bảng accounts
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reminders TO anon, authenticated;
-- (Tùy chọn) Nếu bảng dùng cột ID tự tăng (SERIAL / IDENTITY), cấp thêm quyền sequence:
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;