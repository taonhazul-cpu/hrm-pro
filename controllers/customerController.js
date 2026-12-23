const Customer = require('../models/Customer');
const User = require('../models/User');

// Helper kiểm tra quyền xem (Admin hoặc VIP)
const checkViewPermission = (req, res, isApi) => {
  const isVip = req.user.role === 'vip' || (req.user.vipStatus === true && (!req.user.vipExpiresAt || new Date(req.user.vipExpiresAt) > new Date()));
  if (req.user.role === 'admin' || isVip) {
    return true;
  }

  if (isApi) {
    res.status(403).json({
      success: false,
      message: 'Bạn cần nâng cấp gói VIP hoặc có quyền Admin để xem danh sách các user khác (Mã lỗi 403: Forbidden)',
    });
    return false;
  }
  req.flash('error_msg', 'Tính năng xem danh sách người dùng khác chỉ dành cho Quản trị viên (Admin) hoặc Thành viên VIP. Vui lòng nâng cấp VIP!');
  res.redirect('/payment/packages');
  return false;
};

// Helper kiểm tra quyền chỉnh sửa / xóa / phân quyền (Chỉ Admin)
const checkManagePermission = (req, res, isApi) => {
  if (req.user.role === 'admin') {
    return true;
  }

  const isVip = req.user.role === 'vip' || req.user.vipStatus === true;
  const msg = isVip
    ? 'Tài khoản VIP chỉ có quyền XEM danh sách người dùng, KHÔNG có quyền chỉnh sửa, phân quyền hoặc xóa! Chỉ Quản trị viên (Admin) mới có quyền này.'
    : 'Bạn không có quyền thực hiện thao tác này (Mã lỗi 403: Forbidden)';

  if (isApi) {
    res.status(403).json({ success: false, message: msg });
    return false;
  }
  req.flash('error_msg', msg);
  res.redirect('/customers');
  return false;
};

// ==========================================
// 1. DANH SÁCH KHÁCH HÀNG (GET ALL WITH PAGINATION) - ADMIN & VIP
// ==========================================
exports.getCustomers = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    // Kiểm tra quyền xem: Cho phép Admin hoặc VIP
    if (!checkViewPermission(req, res, isApi)) return;

    const perPage = 8;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const search = (req.query.search || req.query.searchTerm || req.query.q || '').trim();

    const filter = {};
    if (search) {
      const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { firstName: { $regex: safeRegex } },
        { lastName: { $regex: safeRegex } },
        { email: { $regex: safeRegex } },
        { tel: { $regex: safeRegex } },
      ];
    }

    const count = await Customer.countDocuments(filter);
    const customers = await Customer.find(filter)
      .populate('userId', 'username email role vipStatus vipExpiresAt')
      .sort({ createdAt: -1 })
      .skip(perPage * page - perPage)
      .limit(perPage);

    if (isApi) {
      return res.status(200).json({
        success: true,
        data: customers,
        search,
        canEdit: req.user.role === 'admin',
        pagination: {
          current: page,
          pages: Math.ceil(count / perPage) || 1,
          total: count,
        },
      });
    }

    return res.render('customer/index', {
      title: search ? `Danh Sách Khách Hàng - Tìm: "${search}"` : 'Danh Sách Người Dùng / Khách Hàng',
      customers,
      current: page,
      pages: Math.ceil(count / perPage) || 1,
      total: count,
      search,
      canEdit: req.user.role === 'admin',
      isVipOnly: req.user.role !== 'admin' && (req.user.role === 'vip' || req.user.vipStatus === true),
    });
  } catch (error) {
    console.error('[Get Customers Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi lấy danh sách (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Không thể tải danh sách người dùng: ' + error.message);
    return res.render('customer/index', {
      title: 'Danh Sách Người Dùng',
      customers: [],
      current: 1,
      pages: 0,
      total: 0,
      canEdit: false,
      isVipOnly: false,
    });
  }
};

// ==========================================
// 2. GIAO DIỆN THÊM MỚI (GET FORM) - CHỈ ADMIN
// ==========================================
exports.getAddCustomer = (req, res) => {
  const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
  if (!checkManagePermission(req, res, isApi)) return;

  res.render('customer/add', {
    title: 'Thêm Người Dùng Mới',
    customer: {},
  });
};

// ==========================================
// 3. XỬ LÝ THÊM MỚI (POST CREATE) - CHỈ ADMIN
// ==========================================
exports.createCustomer = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkManagePermission(req, res, isApi)) return;

    const { firstName, lastName, tel, email, details } = req.body;

    if (!firstName || !lastName || !tel || !email) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đầy đủ: Tên, Họ, SĐT, Email (Mã lỗi 400)' });
      }
      req.flash('error_msg', 'Vui lòng điền đầy đủ các thông tin bắt buộc');
      return res.render('customer/add', {
        title: 'Thêm Người Dùng Mới',
        customer: req.body,
      });
    }

    let avatar = '';
    if (req.file) {
      avatar = '/uploads/' + req.file.filename;
    }

    const newCustomer = await Customer.create({
      firstName,
      lastName,
      tel,
      email: email.toLowerCase(),
      details: details || '',
      avatar,
      userId: req.user._id,
    });

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: 'Thêm mới khách hàng thành công!',
        data: newCustomer,
      });
    }

    req.flash('success_msg', 'Thêm mới khách hàng thành công vào hệ thống!');
    return res.redirect('/customers');
  } catch (error) {
    console.error('[Create Customer Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khi tạo mới khách hàng (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Có lỗi xảy ra: ' + error.message);
    return res.render('customer/add', {
      title: 'Thêm Người Dùng Mới',
      customer: req.body,
    });
  }
};

// ==========================================
// ==========================================
// 4. XEM CHI TIẾT (VIEW BY ID) - ADMIN & VIP
// ==========================================
exports.viewCustomer = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkViewPermission(req, res, isApi)) return;

    const { id } = req.params;
    const customer = await Customer.findById(id).populate('userId', 'username email role vipStatus vipExpiresAt');

    if (!customer) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ người dùng (Mã lỗi 404: Not Found)' });
      }
      req.flash('error_msg', 'Không tìm thấy thông tin người dùng này trong hệ thống');
      return res.redirect('/customers');
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        data: customer,
        canEdit: req.user.role === 'admin',
      });
    }

    return res.render('customer/view', {
      title: `Chi Tiết Hồ Sơ - ${customer.lastName} ${customer.firstName}`,
      customer,
      canEdit: req.user.role === 'admin',
    });
  } catch (error) {
    console.error('[View Customer Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khi truy vấn thông tin' });
    }
    req.flash('error_msg', 'Lỗi: ' + error.message);
    return res.redirect('/customers');
  }
};

// ==========================================
// 5. GIAO DIỆN CHỈNH SỬA (GET EDIT FORM) - CHỈ ADMIN
// ==========================================
exports.getEditCustomer = async (req, res) => {
  const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
  if (!checkManagePermission(req, res, isApi)) return;

  try {
    const customer = await Customer.findById(req.params.id).populate('userId', 'username email role vipStatus vipExpiresAt');
    if (!customer) {
      req.flash('error_msg', 'Không tìm thấy hồ sơ người dùng');
      return res.redirect('/customers');
    }
    return res.render('customer/edit', {
      title: `Chỉnh Sửa - ${customer.lastName} ${customer.firstName}`,
      customer,
    });
  } catch (error) {
    console.error('[Get Edit Customer Error]', error);
    req.flash('error_msg', 'Lỗi khi tải biểu mẫu chỉnh sửa: ' + error.message);
    return res.redirect('/customers');
  }
};

// ==========================================
// 6. XỬ LÝ CHỈNH SỬA & PHÂN QUYỀN (PUT / POST UPDATE) - CHỈ ADMIN
// ==========================================
exports.updateCustomer = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkManagePermission(req, res, isApi)) return;

    const { id } = req.params;
    const { firstName, lastName, tel, email, details, role } = req.body;

    const customer = await Customer.findById(id);

    if (!customer) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ khách hàng (Mã lỗi 404)' });
      }
      req.flash('error_msg', 'Không tìm thấy hồ sơ khách hàng');
      return res.redirect('/customers');
    }

    if (firstName) customer.firstName = firstName;
    if (lastName) customer.lastName = lastName;
    if (tel) customer.tel = tel;
    if (email) customer.email = email.toLowerCase();
    if (details !== undefined) customer.details = details;

    if (req.file) {
      customer.avatar = '/uploads/' + req.file.filename;
    }

    await customer.save();

    // Cập nhật phân quyền tài khoản User (Chỉ Admin có quyền)
    if (role && ['admin', 'vip', 'user'].includes(role) && customer.userId) {
      const userToUpdate = await User.findById(customer.userId);
      if (userToUpdate) {
        // Ngăn chặn admin tự hạ quyền của chính tài khoản đang đăng nhập
        if (!userToUpdate._id.equals(req.user._id) || role === 'admin') {
          userToUpdate.role = role;
          if (role === 'vip') {
            userToUpdate.vipStatus = true;
            if (!userToUpdate.vipExpiresAt || new Date(userToUpdate.vipExpiresAt) < new Date()) {
              const exp = new Date();
              exp.setFullYear(exp.getFullYear() + 1);
              userToUpdate.vipExpiresAt = exp;
            }
          } else if (role === 'admin') {
            userToUpdate.vipStatus = true;
          } else if (role === 'user') {
            userToUpdate.vipStatus = false;
            userToUpdate.vipExpiresAt = null;
          }
          await userToUpdate.save();
        }
      }
    }

    const updatedCustomer = await Customer.findById(id).populate('userId', 'username email role vipStatus vipExpiresAt');

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Cập nhật thông tin và phân quyền thành công!',
        data: updatedCustomer,
      });
    }

    req.flash('success_msg', 'Cập nhật thông tin và phân quyền thành công!');
    return res.redirect(`/customers/view/${id}`);
  } catch (error) {
    console.error('[Update Customer Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khi cập nhật thông tin (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Cập nhật thất bại: ' + error.message);
    return res.redirect(`/customers/edit/${req.params.id}`);
  }
};

// ==========================================
// 6.1. ĐỔI PHÂN QUYỀN TRỰC TIẾP (CHANGE ROLE) - CHỈ ADMIN
// ==========================================
exports.changeUserRole = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkManagePermission(req, res, isApi)) return;

    const { id } = req.params;
    const { role } = req.body;

    if (!['admin', 'vip', 'user'].includes(role)) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vai trò phân quyền không hợp lệ (admin, vip, user)' });
      }
      req.flash('error_msg', 'Vai trò phân quyền không hợp lệ');
      return res.redirect('/customers');
    }

    const customer = await Customer.findById(id).populate('userId');
    if (!customer || !customer.userId) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản người dùng tương ứng' });
      }
      req.flash('error_msg', 'Không tìm thấy tài khoản người dùng');
      return res.redirect('/customers');
    }

    const targetUser = customer.userId;
    if (targetUser._id.equals(req.user._id) && role !== 'admin') {
      const err = 'Bạn không thể tự hạ quyền Admin của chính tài khoản mình đang sử dụng!';
      if (isApi) return res.status(400).json({ success: false, message: err });
      req.flash('error_msg', err);
      return res.redirect('/customers');
    }

    targetUser.role = role;
    if (role === 'vip') {
      targetUser.vipStatus = true;
      if (!targetUser.vipExpiresAt || new Date(targetUser.vipExpiresAt) < new Date()) {
        const exp = new Date();
        exp.setFullYear(exp.getFullYear() + 1);
        targetUser.vipExpiresAt = exp;
      }
    } else if (role === 'admin') {
      targetUser.vipStatus = true;
    } else {
      targetUser.vipStatus = false;
      targetUser.vipExpiresAt = null;
    }
    await targetUser.save();

    const roleName = role === 'admin' ? 'Quản Trị Viên (Admin)' : (role === 'vip' ? 'Thành Viên VIP' : 'Khách Hàng (User)');
    const msg = `Đã cập nhật phân quyền tài khoản [${targetUser.username}] thành [${roleName}] thành công!`;

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: msg,
        role: targetUser.role,
        vipStatus: targetUser.vipStatus,
      });
    }

    req.flash('success_msg', msg);
    return res.redirect('/customers');
  } catch (error) {
    console.error('[Change Role Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) return res.status(500).json({ success: false, message: 'Lỗi khi cập nhật phân quyền' });
    req.flash('error_msg', 'Lỗi: ' + error.message);
    return res.redirect('/customers');
  }
};

// ==========================================
// 7. XÓA KHÁCH HÀNG (DELETE) - CHỈ ADMIN
// ==========================================
exports.deleteCustomer = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkManagePermission(req, res, isApi)) return;

    const { id } = req.params;
    const customer = await Customer.findByIdAndDelete(id);

    if (!customer) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ hoặc bản ghi đã bị xóa (Mã lỗi 404)' });
      }
      req.flash('error_msg', 'Không tìm thấy bản ghi cần xóa');
      return res.redirect('/customers');
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Đã xóa hồ sơ người dùng thành công!',
      });
    }

    req.flash('success_msg', 'Đã xóa hồ sơ người dùng thành công khỏi hệ thống!');
    return res.redirect('/customers');
  } catch (error) {
    console.error('[Delete Customer Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi xóa bản ghi (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Xóa bản ghi thất bại: ' + error.message);
    return res.redirect('/customers');
  }
};

// ==========================================
// 8. TÌM KIẾM KHÁCH HÀNG (SEARCH) - ADMIN & VIP
// ==========================================
exports.searchCustomers = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (!checkViewPermission(req, res, isApi)) return;

    const searchTerm = (req.body?.searchTerm || req.query?.searchTerm || req.query?.q || req.query?.search || '').trim();
    
    let customers = [];
    if (searchTerm) {
      const safeRegex = new RegExp(searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      customers = await Customer.find({
        $or: [
          { firstName: { $regex: safeRegex } },
          { lastName: { $regex: safeRegex } },
          { email: { $regex: safeRegex } },
          { tel: { $regex: safeRegex } },
        ],
      }).populate('userId', 'username email role vipStatus vipExpiresAt').sort({ createdAt: -1 });
    } else {
      customers = await Customer.find({})
        .populate('userId', 'username email role vipStatus vipExpiresAt')
        .sort({ createdAt: -1 });
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        count: customers.length,
        searchTerm,
        data: customers,
        canEdit: req.user.role === 'admin',
      });
    }

    return res.render('customer/search', {
      title: searchTerm ? `Kết quả tìm kiếm cho: "${searchTerm}"` : 'Tìm Kiếm Người Dùng',
      customers,
      searchTerm,
      canEdit: req.user.role === 'admin',
    });
  } catch (error) {
    console.error('[Search Customers Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khi tìm kiếm dữ liệu (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Tìm kiếm thất bại: ' + error.message);
    return res.redirect('/customers');
  }
};
