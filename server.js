require('dotenv').config();
const path = require('path');
const express = require('express');

// Bắt các ngoại lệ không mong muốn để giữ máy chủ luôn hoạt động liên tục
process.on('uncaughtException', (err) => {
  console.error('⚠️ [Uncaught Exception]:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ [Unhandled Rejection]:', reason);
});
const expressLayouts = require('express-ejs-layouts');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const flash = require('connect-flash');
const cors = require('cors');
const morgan = require('morgan');

const connectDB = require('./config/db');
const { optionalAuth } = require('./middlewares/authMiddleware');

// Kết nối cơ sở dữ liệu MongoDB
connectDB();

const app = express();

// ==========================================
// CẤU HÌNH MIDDLEWARE PHỤ TRỢ
// ==========================================
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Cấu hình Express Session & Connect-Flash
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'hrm_management_secret_key_2026',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 }, // 1 ngày
  })
);
app.use(flash());

// Cấu hình Thư mục tài nguyên tĩnh
app.use(express.static(path.join(__dirname, 'public')));
app.use('/app', express.static(path.join(__dirname, 'frontend')));

// Cấu hình Template Engine EJS & Layouts
app.use(expressLayouts);
app.set('layout', './layouts/main');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware biến toàn cục cho các View EJS
app.use(optionalAuth);
app.use((req, res, next) => {
  res.locals.success_msg = req.flash('success_msg');
  res.locals.error_msg = req.flash('error_msg');
  res.locals.error = req.flash('error');
  res.locals.currentPath = req.path;
  res.locals.query = req.query || {};
  res.locals.appName = 'HRM Pro';
  next();
});

// ==========================================
// ĐĂNG KÝ BỘ ĐỊNH TUYẾN (ROUTES)
// ==========================================
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const payrollRoutes = require('./routes/payrollRoutes');
const portalRoutes = require('./routes/portalRoutes');
const customerRoutes = require('./routes/customerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const companyRoutes = require('./routes/companyRoutes');
const chatRoutes = require('./routes/chatRoutes');
const apiRoutes = require('./routes/apiRoutes');

// Định tuyến Giao diện Web EJS
app.use('/', authRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/portal', portalRoutes);
app.use('/employees', employeeRoutes);
app.use('/departments', departmentRoutes);
app.use('/attendance', attendanceRoutes);
app.use('/leaves', leaveRoutes);
app.use('/payroll', payrollRoutes);
app.use('/companies', companyRoutes);
app.use('/chat', chatRoutes);

// Kế thừa các route khách hàng và thanh toán cũ
app.use('/', customerRoutes);
app.use('/', paymentRoutes);

// Chuyển hướng trang chủ thông minh theo vai trò người dùng
app.get('/', (req, res) => {
  if (req.user && (req.user.role === 'employee' || req.user.role === 'hr' || req.user.role === 'manager')) {
    return res.redirect('/portal');
  }
  return res.redirect('/dashboard');
});

// Định tuyến RESTful API
app.use('/api', apiRoutes);

// ==========================================
// XỬ LÝ LỖI CHUẨN MỰC (HTTP ERROR HANDLERS)
// ==========================================
// Trang thông báo Lỗi 401 - Unauthorized
app.get(['/error/401', '/unauthorized'], (req, res) => {
  res.status(401).render('401', {
    title: '401 - Unauthorized (Truy Cập Không Quyền)',
  });
});

// Xử lý Lỗi 404 - Not Found
app.use((req, res) => {
  if (req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json')) {
    return res.status(404).json({
      success: false,
      message: 'Đường dẫn API không tồn tại trên hệ thống (Mã lỗi 404: Not Found)',
    });
  }
  res.status(404).render('404', {
    title: '404 - Không Tìm Thấy Trang',
  });
});

// Xử lý Lỗi 500 - Internal Server Error
app.use((err, req, res, next) => {
  console.error('[Global Server Error]', err.stack || err);

  if (req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json')) {
    return res.status(500).json({
      success: false,
      message: 'Đã xảy ra lỗi nội bộ trên máy chủ (Mã lỗi 500: Internal Server Error)',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }

  res.status(500).render('404', {
    title: '500 - Lỗi Máy Chủ Nội Bộ',
    errorMessage: process.env.NODE_ENV === 'development' ? err.message : 'Có sự cố phát sinh ngoài ý muốn. Vui lòng thử lại sau ít phút!',
  });
});

// ==========================================
// KHỞI ĐỘNG MÁY CHỦ (TỰ ĐỘNG CHUYỂN CỔNG NẾU BỊ TRÙNG CỔNG EADDRINUSE)
// ==========================================
let PORT = parseInt(process.env.PORT, 10) || 5000;

function startServer(portToTry) {
  const server = app.listen(portToTry, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM SYSTEM) ĐANG HOẠT ĐỘNG TẠI CỔNG: ${portToTry}`);
    console.log(`📊 Bảng điều khiển Web Dashboard: http://localhost:${portToTry}/dashboard`);
    console.log(`👥 Quản lý Nhân viên: http://localhost:${portToTry}/employees`);
    console.log(`🏢 Quản lý Phòng ban: http://localhost:${portToTry}/departments`);
    console.log(`⏱️ Điểm danh & Chấm công: http://localhost:${portToTry}/attendance`);
    console.log(`📝 Quản lý Nghỉ phép: http://localhost:${portToTry}/leaves`);
    console.log(`💰 Bảng lương & Phiếu lương: http://localhost:${portToTry}/payroll`);
    console.log(`💻 Giao diện Frontend SPA: http://localhost:${portToTry}/app/index.html`);
    console.log(`📚 REST API Base URL: http://localhost:${portToTry}/api`);
    console.log(`======================================================\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`⚠️ Cảnh báo: Cổng ${portToTry} đang bị chiếm dụng bởi tiến trình khác (EADDRINUSE).`);
      console.log(`🔄 Đang tự động chuyển sang thử cổng tiếp theo: ${portToTry + 1}...`);
      startServer(portToTry + 1);
    } else {
      console.error('❌ Lỗi máy chủ:', err);
    }
  });
}

startServer(PORT);

module.exports = app;
