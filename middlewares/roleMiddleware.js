/**
 * Middleware phân quyền người dùng (Role-Based Access Control)
 */

// 1. Phân quyền theo vai trò cơ bản (admin, user)
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xác thực danh tính',
        });
      }
      return res.redirect('/login');
    }

    if (!roles.includes(req.user.role)) {
      if (req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập vào tài nguyên này (Mã lỗi 403: Forbidden)',
        });
      }
      if (req.user.role === 'employee') {
        req.flash('error_msg', 'Tài khoản Nhân viên không có quyền truy cập tính năng này. Chỉ Quản lý nhân sự (HR) mới có thẩm quyền.');
        return res.redirect('/portal');
      }
      req.flash('error_msg', 'Bạn không có thẩm quyền thực hiện thao tác này');
      return res.redirect('/dashboard');
    }

    next();
  };
};

// 2. Quyền XEM danh sách người dùng: Cho phép ADMIN hoặc TÀI KHOẢN VIP
const canViewCustomers = (req, res, next) => {
  const isApi = req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json');

  if (!req.user) {
    if (isApi) {
      return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tiếp tục' });
    }
    return res.redirect('/login');
  }

  // Cho phép nếu là Admin hoặc có trạng thái VIP
  const isVip = req.user.role === 'vip' || (req.user.vipStatus === true && (!req.user.vipExpiresAt || new Date(req.user.vipExpiresAt) > new Date()));
  if (req.user.role === 'admin' || isVip) {
    return next();
  }

  // Chặn người dùng thường
  if (isApi) {
    return res.status(403).json({
      success: false,
      message: 'Bạn cần nâng cấp gói VIP hoặc có quyền Admin để xem danh sách các user khác (Mã lỗi 403: Forbidden)',
    });
  }

  req.flash('error_msg', 'Tính năng xem danh sách người dùng khác chỉ dành cho Quản trị viên (Admin) hoặc Thành viên VIP. Vui lòng nâng cấp VIP!');
  return res.redirect('/payment/packages');
};

// 3. Quyền QUẢN LÝ / CHỈNH SỬA / XÓA / PHÂN QUYỀN: CHỈ DÀNH CHO ADMIN (VIP chỉ xem, không được sửa/xóa)
const canManageCustomers = (req, res, next) => {
  const isApi = req.originalUrl.startsWith('/api') || req.xhr || req.headers.accept?.includes('application/json');

  if (!req.user) {
    if (isApi) {
      return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tiếp tục' });
    }
    return res.redirect('/login');
  }

  // Chỉ cho phép Admin
  if (req.user.role === 'admin') {
    return next();
  }

  // Nếu là tài khoản VIP nhưng cố tình chỉnh sửa/xóa/phân quyền
  const isVip = req.user.role === 'vip' || req.user.vipStatus === true;
  const msg = isVip
    ? 'Tài khoản VIP chỉ có quyền XEM danh sách người dùng, KHÔNG có quyền chỉnh sửa, phân quyền hoặc xóa! Thao tác này chỉ dành riêng cho Quản trị viên (Admin).'
    : 'Bạn không có quyền chỉnh sửa hoặc phân quyền người dùng khác (Mã lỗi 403: Forbidden)';

  if (isApi) {
    return res.status(403).json({
      success: false,
      message: msg,
    });
  }

  req.flash('error_msg', msg);
  return res.redirect('/customers');
};

module.exports = {
  authorize,
  canViewCustomers,
  canManageCustomers,
};
