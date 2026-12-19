# QuanLyWinMart Staff View - Design Spec (Bước 1)

- Theme: Đỏ WinMart (#D32F2F / #B71C1C), nền sáng (#F4F6F8), card trắng (#FFFFFF), viền (#E5E7EB), active (#FFF5F5 / #FECACA).
- Typography & Icons: Không dùng emoji/icon; mọi badge và nút thao tác trong bảng đặt `white-space: nowrap`.
- Role visibility:
  - Thu ngân: POS 2 cột, tra cứu hội viên, giỏ/hóa đơn, chốt ca (ẩn giá nhập, sửa/nhập kho/ngừng bán).
  - Cửa hàng trưởng: mở đủ cảnh báo tồn/HSD, giá nhập, sửa/nhập/ngừng bán, báo cáo, quản lý nhân sự & nhật ký.
- Scope by module:
  1. PosPage.jsx: 2 cột + 3 thẻ cảnh báo gọn + 1 thẻ giỏ/HĐ mở. Giữ nguyên API POS/checkout/closeShift.
  2. WarehousePage.jsx: lối vào nhanh, tag lọc đang chọn, bảng gọn, tổng giá trị tồn. Giữ nguyên API kho.
  3. MemberLoyaltyModal.jsx: 4 tab hội viên + bảng 4 cột. Giữ nguyên API khách hàng.
  4. StaffShiftPage.jsx: form tài khoản (giữ lịch sử), phân quyền, doanh số/xuất báo cáo, timeline nhật ký.