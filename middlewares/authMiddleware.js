const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Middleware xác thực JSON Web Token (JWT)
 * Hỗ trợ đồng thời:
 * 1. Bearer Token từ Header Authorization (dành cho RESTful API / Postman / Mobile)
 * 2. Token từ HTTP Cookie (dành cho Giao diện Web EJS)
 */
const protect = async (req, res, next) => {
  let token = null;

  // 1. Kiểm tra Authorization Header: Bearer <token>
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  // 2. Kiểm tra Cookie
  else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  // Nếu không tìm thấy token
  if (!token) {
    if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({
        success: false,
        message: 'Bạn chưa đăng nhập hoặc phiên làm việc đã kết thúc (Mã lỗi 401: Unauthorized)',
      });
    }
    req.flash('error_msg', 'Vui lòng đăng nhập để truy cập tài nguyên này');
    return res.redirect('/login');
  }

  try {
    // Giải mã và xác thực chữ ký token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Truy vấn thông tin người dùng từ CSDL
    const currentUser = await User.findById(decoded.id).select('-password');
    if (!currentUser) {
      if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({
          success: false,
          message: 'Tài khoản liên kết với token này không còn tồn tại trên hệ thống',
        });
      }
      res.clearCookie('token');
      req.flash('error_msg', 'Tài khoản không tồn tại hoặc đã bị xóa');
      return res.redirect('/login');
    }

    // Kiểm tra trạng thái kích hoạt tài khoản
    if (!currentUser.isVerified) {
      if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({
          success: false,
          message: 'Tài khoản chưa hoàn tất kích hoạt qua email',
        });
      }
      res.clearCookie('token');
      req.flash('error_msg', 'Vui lòng kích hoạt tài khoản qua email trước khi tiếp tục');
      return res.redirect('/login');
    }

    // Đồng bộ công ty (Multi-tenant company binding) nếu chưa có
    if (!currentUser.companyId || !currentUser.companyCode) {
      try {
        if (currentUser.role === 'hr' || currentUser.role === 'manager') {
          const Company = require('../models/Company');
          const comp = await Company.findOne({
            $or: [{ adminUserId: currentUser._id }, { adminEmail: currentUser.email }]
          });
          if (comp) {
            currentUser.companyId = comp._id;
            currentUser.companyCode = comp.companyCode;
          }
        } else if (currentUser.role === 'employee') {
          const Employee = require('../models/Employee');
          const emp = await Employee.findOne({
            $or: [{ userId: currentUser._id }, { email: currentUser.email }]
          });
          if (emp) {
            currentUser.companyId = emp.companyId;
            currentUser.companyCode = emp.companyCode;
          }
        }
      } catch (bindErr) {
        console.warn('[AuthMiddleware MultiTenant Binding Warning]', bindErr.message);
      }
    }

    // Gắn thông tin người dùng vào request và locals của view
    req.user = currentUser;
    res.locals.currentUser = currentUser;

    // Nạp danh sách doanh nghiệp đã đăng ký cho Admin để hiển thị menu quản lý HR động
    if (currentUser.role === 'admin') {
      try {
        const Company = require('../models/Company');
        const companies = await Company.find()
          .populate('adminUserId', 'username fullName email phone')
          .sort({ companyName: 1 })
          .lean();
        res.locals.registeredCompanies = companies || [];
      } catch (cErr) {
        console.warn('[Registered Companies Load Error]', cErr.message);
        res.locals.registeredCompanies = [];
      }
    } else {
      res.locals.registeredCompanies = [];
    }

    // Nhận diện công ty đang chọn quản lý qua query (company hoặc companyCode)
    const activeCode = (req.query?.company || req.query?.companyCode || '').toUpperCase().trim();
    res.locals.activeCompanyCode = activeCode;
    if (activeCode && res.locals.registeredCompanies?.length) {
      res.locals.activeCompany = res.locals.registeredCompanies.find(c => c.companyCode === activeCode) || null;
    } else {
      res.locals.activeCompany = null;
    }

    // Cập nhật trạng thái đang đăng nhập (Online) & thời gian hoạt động định kỳ
    const now = Date.now();
    const lastActive = currentUser.lastActiveAt ? new Date(currentUser.lastActiveAt).getTime() : 0;
    if (!currentUser.isOnline || (now - lastActive > 60000)) {
      User.findByIdAndUpdate(currentUser._id, { isOnline: true, lastActiveAt: new Date() }).exec().catch(() => {});
    }

    next();
  } catch (error) {
    console.error('[AuthMiddleware] Token không hợp lệ:', error.message);
    if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({
        success: false,
        message: 'Mã xác thực JWT không hợp lệ hoặc đã hết hạn (Mã lỗi 401: Unauthorized)',
      });
    }
    res.clearCookie('token');
    req.flash('error_msg', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại');
    return res.redirect('/login');
  }
};

/**
 * Middleware kiểm tra đăng nhập tùy chọn (không bắt buộc chặn)
 * Dùng để hiển thị trạng thái Login/User trên Header của trang công khai
 */
const optionalAuth = async (req, res, next) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (user && user.isVerified) {
        req.user = user;
        res.locals.currentUser = user;
        if (user.role === 'admin') {
          try {
            const Company = require('../models/Company');
            res.locals.registeredCompanies = await Company.find()
              .populate('adminUserId', 'username fullName email phone')
              .sort({ companyName: 1 })
              .lean();
          } catch {
            res.locals.registeredCompanies = [];
          }
        }
      }
    } catch {
      // Bỏ qua lỗi nếu token sai hoặc hết hạn trong chế độ tùy chọn
      res.locals.currentUser = null;
    }
  } else {
    res.locals.currentUser = null;
  }
  res.locals.registeredCompanies = res.locals.registeredCompanies || [];
  next();
};

module.exports = {
  protect,
  optionalAuth,
};
