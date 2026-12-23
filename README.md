# HRM Pro - Hệ Thống Quản Lý Nhân Sự & Chấm Công Tính Lương (Employee Management System)

> **Đồ Án Chuyên Đề Phát Triển Ứng Dụng Back-End & Front-End UI/UX**  
> **Sinh viên thực hiện:**  
> - **Nguyễn Tấn Nhã** (MSSV: **501250002**)  
> - **Huỳnh Thị Nhật Huyền** (MSSV: **501250420**)

---

## 1. Giới Thiệu Dự Án

Dự án được xây dựng và phát triển theo mô hình **SaaS (Software as a Service)** hiện đại — lấy cảm hứng từ các giải pháp tự động hóa quản trị doanh nghiệp SME hàng đầu như **MISA AMIS** và **Base.vn (Base HRM+ & Base Finance+)**. Hệ thống kết hợp chặt chẽ giữa quản trị nhân sự thực tế và bài toán kiểm soát chi phí bản quyền số:

- **Quản lý Hồ sơ Nhân sự:** Thông tin cá nhân, phòng ban, chức vụ, loại hợp đồng, lương cơ bản, tài khoản ngân hàng và tải lên ảnh đại diện (Multer).
- **Cơ cấu Phòng Ban:** Quản lý sơ đồ phòng ban, trưởng phòng, ngân sách phân bổ nhân sự trực quan.
- **Chấm công Thông minh:** Tiện ích Check-in / Check-out thời gian thực, tự động phát hiện đi trễ (sau 08:30) và tính tổng số giờ làm việc trong ngày.
- **Nghỉ phép Trực tuyến:** Nhân viên tạo đơn xin nghỉ phép (phép năm, nghỉ ốm, việc riêng), Trưởng phòng/HR xét duyệt hoặc từ chối kèm lý do phản hồi.
- **Tính lương Tự động (Payroll Engine):** Tự động tính lương thực nhận dựa trên ngày công thực tế, phụ cấp, trích nộp bảo hiểm; xuất phiếu lương in ấn chuyên nghiệp và gửi email bảng lương tự động qua Nodemailer.
- **Phân hệ Bản Quyền SaaS & Cổng Thanh Toán VNPay Sandbox:** Doanh nghiệp gia hạn thuê bao gói phần mềm qua cổng VNPay Sandbox mã hóa HMAC-SHA512, mở khóa các đặc quyền VIP (xuất báo cáo Excel/PDF, phân tích dữ liệu chuyên sâu) và tự động gửi hóa đơn điện tử VAT.
- **Trò chuyện Nội bộ (Internal Chat):** Kênh tương tác, trao đổi công việc nội bộ kèm tệp đính kèm.
- **Kiến trúc Đa Nền Tảng:**
  1. **Web App SSR (EJS + Bootstrap 5.3 + Glassmorphic CSS):** Giao diện quản trị hoàn chỉnh, responsive trên mọi thiết bị.
  2. **Single Page Application (SPA Frontend):** Giao diện client-side hiện đại tại `/app/index.html` gọi RESTful API.

---

## 2. Công Nghệ Sử Dụng

- **Backend Platform:** Node.js, Express.js (Kiến trúc MVC & RESTful API).
- **Cơ sở Dữ liệu:** MongoDB & Mongoose ODM.
- **Bảo mật & Xác thực:** JSON Web Token (JWT), Bcrypt.js mã hóa mật khẩu, Express Session & Cookie-Parser, Role-Based Access Control (RBAC: Admin, HR, Manager, Employee).
- **Cổng Thanh toán Trực tuyến:** VNPay Sandbox v2.1.0 (Thuật toán bảo mật băm chữ ký số HMAC-SHA512, Checksum đối soát), bộ mô phỏng thanh toán đa phương thức (Thẻ quốc tế, ATM Napas, MoMo, ZaloPay, VietQR).
- **Dịch vụ Email:** Nodemailer (Gửi email kích hoạt tài khoản, liên kết khôi phục mật khẩu, phiếu lương định kỳ và hóa đơn điện tử thanh toán).
- **Upload Tệp tin:** Multer lưu trữ và xử lý avatar nhân viên, tệp đính kèm.
- **Frontend MVC:** EJS Template Engine, Bootstrap 5.3, Bootstrap Icons, SweetAlert2, Chart.js.
- **Frontend SPA:** HTML5, Modern CSS3, JavaScript Vanilla (Fetch API kết nối RESTful backend).

---

## 3. Cấu Trúc Cây Thư Mục Dự Án (Project Structure)

```text
EmployeeManageApp/
│
├── config/                                 # Cấu hình hệ thống
│   └── db.js                               # Kết nối cơ sở dữ liệu MongoDB Mongoose
│
├── controllers/                            # Tầng điều khiển nghiệp vụ (Controllers)
│   ├── attendanceController.js             # Nghiệp vụ điểm danh, chấm công vào/ra ca
│   ├── authController.js                   # Đăng ký, đăng nhập JWT, kích hoạt email, đặt lại mật khẩu
│   ├── chatController.js                   # Nghiệp vụ tin nhắn, trao đổi nội bộ
│   ├── companyController.js                # Quản lý hồ sơ doanh nghiệp khách hàng
│   ├── customerController.js               # Quản lý hồ sơ khách hàng / đối tác
│   ├── dashboardController.js              # Thống kê tổng quan, biểu đồ Chart.js nhân sự
│   ├── departmentController.js             # Quản lý sơ đồ phòng ban và ngân sách
│   ├── employeeController.js               # Quản lý hồ sơ nhân viên, thêm, sửa, xóa, lọc dữ liệu
│   ├── leaveController.js                  # Quản lý đơn xin nghỉ phép, kiểm duyệt phép
│   ├── paymentController.js                # Khởi tạo VNPay, xử lý Return URL, nâng cấp bản quyền VIP
│   ├── payrollController.js                # Tính lương tự động, xuất phiếu lương, gửi email payroll
│   └── portalController.js                 # Cổng thông tin làm việc cá nhân dành riêng cho Nhân viên
│
├── frontend/                               # Ứng dụng Single Page Application (SPA Client)
│   ├── check-email.html                    # Giao diện thông báo kiểm tra email kích hoạt
│   ├── forgot-password.html                # Giao diện yêu cầu khôi phục mật khẩu
│   ├── index.html                          # Dashboard SPA gọi RESTful API quản lý dữ liệu
│   ├── login.html                          # Giao diện đăng nhập SPA bằng JWT
│   ├── register.html                       # Giao diện đăng ký tài khoản SPA
│   └── reset-password.html                 # Giao diện nhập mật khẩu mới qua token
│
├── frame/                                  # Khung mẫu giao diện HTML tĩnh tham khảo
│
├── middlewares/                            # Các tầng phần mềm trung gian (Middlewares)
│   ├── authMiddleware.js                   # Xác thực phiên làm việc, giải mã JWT Token (protect)
│   ├── chatUploadMiddleware.js             # Upload tệp tin và hình ảnh trong phòng chat
│   ├── roleMiddleware.js                   # Kiểm soát phân quyền người dùng (Role-Based Access)
│   └── uploadMiddleware.js                 # Xử lý upload ảnh đại diện (Avatar) bằng Multer
│
├── models/                                 # Lược đồ cơ sở dữ liệu MongoDB (Mongoose Schemas)
│   ├── Attendance.js                       # Bản ghi chấm công (giờ vào, giờ ra, đi trễ, số giờ làm)
│   ├── ChatMessage.js                      # Lịch sử tin nhắn trao đổi nội bộ
│   ├── Company.js                          # Thông tin doanh nghiệp tổ chức
│   ├── Customer.js                         # Thông tin khách hàng đối tác
│   ├── Department.js                       # Phòng ban, mô tả, ngân sách, trưởng phòng
│   ├── Employee.js                         # Hồ sơ nhân sự: mã NV, họ tên, chức vụ, mức lương, avatar
│   ├── LeaveRequest.js                     # Đơn xin nghỉ phép (loại phép, số ngày, trạng thái duyệt)
│   ├── Package.js                          # Định nghĩa gói cước dịch vụ phần mềm
│   ├── Payment.js                          # Lịch sử giao dịch thanh toán trực tuyến & cổng VNPay
│   ├── Payroll.js                          # Kỳ tính lương, ngày công, lương thực nhận, trạng thái chi trả
│   └── User.js                             # Tài khoản đăng nhập, mật khẩu mã hóa, vai trò, hạn VIP
│
├── public/                                 # Thư mục tài nguyên tĩnh công khai (Static Assets)
│   ├── css/
│   │   ├── hrm-dashboard.css               # Phong cách giao diện HRM chuyên sâu, glassmorphism
│   │   └── style.css                       # Định dạng CSS tùy biến cho ứng dụng
│   ├── js/
│   │   └── main.js                         # Mã JavaScript client hỗ trợ tương tác giao diện EJS
│   └── uploads/                            # Thư mục lưu trữ hình ảnh avatar nhân viên tải lên
│
├── routes/                                 # Bộ định tuyến điều hướng (Routes)
│   ├── apiRoutes.js                        # Điểm cuối RESTful API JSON cho Client SPA
│   ├── attendanceRoutes.js                 # Định tuyến chức năng chấm công
│   ├── authRoutes.js                       # Định tuyến đăng ký, đăng nhập, quên mật khẩu
│   ├── chatRoutes.js                       # Định tuyến trò chuyện nội bộ
│   ├── companyRoutes.js                    # Định tuyến quản lý doanh nghiệp
│   ├── customerRoutes.js                   # Định tuyến quản lý khách hàng
│   ├── dashboardRoutes.js                  # Định tuyến bảng điều khiển điều hành
│   ├── departmentRoutes.js                 # Định tuyến quản lý phòng ban
│   ├── employeeRoutes.js                   # Định tuyến quản trị nhân viên
│   ├── leaveRoutes.js                      # Định tuyến quy trình nghỉ phép
│   ├── paymentRoutes.js                    # Định tuyến thanh toán VNPay và cổng giả lập
│   ├── payrollRoutes.js                    # Định tuyến tính lương và phiếu lương
│   └── portalRoutes.js                     # Định tuyến cổng thông tin nhân viên cá nhân
│
├── utils/                                  # Các hàm tiện ích dùng chung (Utilities)
│   ├── sendEmail.js                        # Cấu hình Nodemailer gửi thư xác thực, phiếu lương, hóa đơn
│   └── vnpay.js                            # Xây dựng URL thanh toán và xác thực chữ ký HMAC-SHA512
│
├── views/                                  # Giao diện máy chủ Server-Side Rendering (EJS Views)
│   ├── 401.ejs                             # Trang thông báo lỗi 401 Unauthorized
│   ├── 404.ejs                             # Trang thông báo lỗi 404 Not Found
│   ├── attendance/                         # Giao diện bảng chấm công toàn công ty
│   ├── auth/                               # Giao diện xác thực (đăng nhập, đăng ký, hồ sơ, đổi mật khẩu)
│   ├── chat/                               # Giao diện phòng trò chuyện nội bộ
│   ├── company/                            # Giao diện hồ sơ công ty
│   ├── customer/                           # Giao diện danh sách và thêm/sửa khách hàng
│   ├── dashboard/                          # Bảng điều khiển trung tâm với biểu đồ Chart.js
│   ├── department/                         # Sơ đồ và danh sách phòng ban
│   ├── employee/                           # Danh sách nhân sự, form thêm/sửa/xem chi tiết
│   ├── layouts/                            # Khung bố cục chính (main.ejs)
│   ├── leave/                              # Giao diện kiểm duyệt đơn xin nghỉ phép
│   ├── partials/                           # Các thành phần giao diện tái sử dụng (sidebar, topbar, footer)
│   ├── payment/                            # Giao diện 3 gói bản quyền VIP, checkout, kết quả, lịch sử
│   ├── payroll/                            # Giao diện bảng tính lương và mẫu in phiếu lương (payslip)
│   └── portal/                             # Cổng nhân viên cá nhân (chấm công 1 chạm, phiếu lương)
│
├── .env                                    # Biến môi trường bảo mật (Port, DB URI, Secret Key, VNPay)
├── .env.example                            # Tệp mẫu cấu hình môi trường
├── package.json                            # Thông tin dự án và danh sách thư viện phụ thuộc
├── seedAdmin.js                            # Script khởi tạo tài khoản Quản trị viên mẫu
├── seedHRM.js                              # Script khởi tạo trọn bộ dữ liệu HRM mẫu (phòng ban, nhân sự, công)
└── server.js                               # Tệp máy chủ trung tâm khởi chạy ứng dụng Express
```

---

## 4. Tài Khoản Thử Nghiệm Theo Phân Quyền (RBAC)

Hệ thống hỗ trợ cơ chế phân quyền đa cấp bậc. Khi đăng nhập, máy chủ tự động điều hướng người dùng tới không gian làm việc tương ứng:

| Vai trò | Email đăng nhập | Mật khẩu | Nhân sự liên kết | Giao diện điều hướng |
| :--- | :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@gmail.com` | `123456` | `NV-001` - Nguyễn Minh Quân | `/dashboard` (Tổng quan toàn công ty) |
| **Nhân viên (Employee)** | `nhanvien@gmail.com` | `123456` | `NV-006` - **Nguyễn Tấn Nhã** (501250002) | `/portal` (Cổng nhân viên cá nhân) |
| **Nhân viên (Employee)** | `huyen@gmail.com` | `123456` | `NV-007` - **Huỳnh Thị Nhật Huyền** (501250420) | `/portal` (Cổng nhân viên cá nhân) |

---

## 5. Phân Hệ Bản Quyền Doanh Nghiệp & Cổng VNPay Sandbox

Nhằm đáp ứng yêu cầu thương mại hóa phần mềm SaaS theo chuẩn báo cáo đề tài, hệ thống trang bị phân hệ thanh toán trực tuyến:

### 3 Gói Bản Quyền Doanh Nghiệp (Mục 3.3.1 Báo Cáo):
1. **Gói SME Khởi Nghiệp (`vip_1_month`):** 50.000 VNĐ / 30 ngày — Mở khóa quản trị hồ sơ nhân sự, tìm kiếm đa tiêu chí, tính lương và gửi hóa đơn điện tử VAT.
2. **Gói SME Tăng Trưởng (`vip_6_months`):** 250.000 VNĐ / 180 ngày — Tiết kiệm ngay 50.000 VNĐ, tối ưu hóa đối soát bảng công và tài chính doanh nghiệp 24/7.
3. **Gói Doanh Nghiệp Toàn Diện (`vip_1_year`):** 450.000 VNĐ / 365 ngày — Tiết kiệm 150.000 VNĐ, mở khóa trọn bộ tính năng xuất báo cáo chuyên sâu Excel/PDF.

### Thông Tin Thẻ Test VNPay Sandbox:
* **Ngân hàng:** `NCB (Ngân Hàng Quốc Dân)`
* **Số thẻ ATM Test:** `9704198526191432198`
* **Tên chủ thẻ:** `NGUYEN VAN A`
* **Ngày phát hành:** `07/15`
* **Mã OTP:** `123456`

---

## 6. Hướng Dẫn Cài Đặt & Khởi Chạy Hệ Thống

### Bước 1: Di chuyển vào thư mục dự án
```bash
cd "C:\Users\Liliya\Desktop\WORK\BAck end\doan\EmployeeManageApp"
```

### Bước 2: Cài đặt các gói thư viện phụ thuộc
```bash
npm install
```

### Bước 3: Cấu hình biến môi trường
Tạo tệp `.env` tại thư mục gốc (hoặc sao chép từ `.env.example`):
```env
PORT=5000
NODE_ENV=development
APP_URL=http://localhost:5000
MONGODB_URI=mongodb://127.0.0.1:27017/hrm_employee_db
JWT_SECRET=super_secret_jwt_key_2026_backend_project_secure_xyz123
JWT_EXPIRES_IN=7d
SESSION_SECRET=user_management_session_secret_key_987654321
VNP_TMN_CODE=CGXZLS0Z
VNP_HASH_SECRET=XNBCJFAKAZQSGTARRLGCHVZWCIOIGSHN
VNP_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNP_RETURN_URL=http://localhost:5000/payment/vnpay_return
```

### Bước 4: Khởi tạo dữ liệu mẫu (Seeding)
Lệnh khởi tạo tự động 5 phòng ban, 10 hồ sơ nhân viên, bản ghi chấm công, đơn nghỉ phép và bảng lương:
```bash
npm run seed:hrm
```

### Bước 5: Khởi động máy chủ
```bash
npm start
```
*Hoặc chế độ dev tự động tải lại khi sửa code (Nodemon):*
```bash
npm run dev
```

---

## 7. Danh Mục Các Đường Dẫn Chính

- **Trang chủ & Dashboard Điều Hành:** `http://localhost:5000/dashboard`
- **Cổng Thông Tin Nhân Viên (Portal):** `http://localhost:5000/portal`
- **Quản lý Danh Sách Nhân Viên:** `http://localhost:5000/employees`
- **Thêm Mới Nhân Sự:** `http://localhost:5000/employees/add`
- **Sơ Đồ & Danh Sách Phòng Ban:** `http://localhost:5000/departments`
- **Bảng Chấm Công Hàng Ngày:** `http://localhost:5000/attendance`
- **Kiểm Duyệt Đơn Nghỉ Phép:** `http://localhost:5000/leaves`
- **Bảng Tính Lương & Phiếu Lương:** `http://localhost:5000/payroll`
- **Gói Bản Quyền Doanh Nghiệp (VNPay):** `http://localhost:5000/payment/packages`
- **Lịch Sử Giao Dịch Thanh Toán:** `http://localhost:5000/payment/history`
- **Giao Diện Client SPA Frontend:** `http://localhost:5000/app/index.html`
- **Điểm Cuối RESTful API Endpoint:** `http://localhost:5000/api`
