const Employee = require('../models/Employee');
const Department = require('../models/Department');
const User = require('../models/User');
const Company = require('../models/Company');

// 1. Lấy danh sách nhân viên có phân trang, tìm kiếm regex & bộ lọc
exports.getEmployees = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const isAll = req.query.all === 'true';
    const perPage = isAll ? 0 : (parseInt(req.query.limit) || 8);
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const search = req.query.search || '';
    const deptFilter = req.query.department || '';
    const statusFilter = req.query.status || '';
    const companyFilter = req.query.company || '';

    let query = {};

    // Phân tách đa người thuê (Multi-tenant):
    // Quản lý HR chỉ xem nhân sự thuộc công ty mình
    if (req.user && (req.user.role === 'hr' || req.user.role === 'manager') && (req.user.companyId || req.user.companyCode)) {
      query.$or = [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }];
    } else if (companyFilter) {
      // Super Admin lọc theo công ty cụ thể
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(companyFilter)) {
        query.$or = [{ companyId: companyFilter }, { companyCode: companyFilter.toUpperCase() }];
      } else {
        query.companyCode = companyFilter.toUpperCase();
      }
    }

    if (search) {
      const cleanSearch = search.replace(/[^a-zA-Z0-9\sÀ-ỹ]/gi, '');
      const regex = new RegExp(cleanSearch, 'i');
      const searchConditions = [
        { employeeCode: regex },
        { firstName: regex },
        { lastName: regex },
        { email: regex },
        { tel: regex },
        { position: regex },
      ];
      if (query.$or) {
        query = { $and: [{ $or: query.$or }, { $or: searchConditions }] };
      } else {
        query.$or = searchConditions;
      }
    }
    if (deptFilter) {
      query.department = deptFilter;
    }
    if (statusFilter) {
      query.status = statusFilter;
    }

    const count = await Employee.countDocuments(query);
    let empQuery = Employee.find(query).sort({ createdAt: -1 });
    if (!isAll && perPage > 0) {
      empQuery = empQuery.skip(perPage * (page - 1)).limit(perPage);
    }
    const employees = await empQuery;

    const departments = await Department.find().sort({ deptName: 1 });
    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });

    if (isApi) {
      return res.status(200).json({
        success: true,
        data: employees,
        pagination: {
          current: isAll ? 1 : page,
          pages: isAll ? 1 : (Math.ceil(count / perPage) || 1),
          total: count,
        },
      });
    }

    return res.render('employee/index', {
      title: 'Quản Lý Danh Sách Nhân Viên',
      employees,
      departments,
      companies,
      current: page,
      pages: Math.ceil(count / perPage) || 1,
      total: count,
      search,
      deptFilter,
      statusFilter,
      companyFilter,
    });
  } catch (error) {
    console.error('[Get Employees Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi lấy danh sách nhân viên' });
    }
    req.flash('error_msg', 'Không thể tải danh sách nhân viên: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// 2. Giao diện thêm mới nhân viên
exports.getAddEmployee = async (req, res) => {
  try {
    const departments = await Department.find().sort({ deptName: 1 });
    // Tự sinh mã nhân viên tiếp theo
    const count = await Employee.countDocuments();
    const nextCode = `NV-${String(count + 1).padStart(3, '0')}`;

    res.render('employee/add', {
      title: 'Thêm Mới Nhân Viên',
      employee: { employeeCode: nextCode },
      departments,
    });
  } catch (error) {
    req.flash('error_msg', 'Lỗi tải biểu mẫu: ' + error.message);
    res.redirect('/employees');
  }
};

// 3. Xử lý thêm mới nhân viên
exports.createEmployee = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const {
      employeeCode,
      firstName,
      lastName,
      gender,
      birthDate,
      tel,
      email,
      address,
      department,
      position,
      contractType,
      joinDate,
      status,
      baseSalary,
      allowance,
      bankName,
      bankAccount,
    } = req.body;

    if (!firstName || !lastName || !tel || !email) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đầy đủ thông tin bắt buộc' });
      }
      req.flash('error_msg', 'Vui lòng điền đủ Họ, Tên, Số điện thoại và Email');
      const departments = await Department.find();
      return res.render('employee/add', {
        title: 'Thêm Mới Nhân Viên',
        employee: req.body,
        departments,
      });
    }

    let avatar = '';
    if (req.file) {
      avatar = '/uploads/' + req.file.filename;
    }

    // Tự sinh mã nếu chưa có
    let finalCode = employeeCode;
    if (!finalCode) {
      const count = await Employee.countDocuments();
      finalCode = `NV-${String(count + 1).padStart(3, '0')}`;
    }

    // Tự động cấp tài khoản đăng nhập cho nhân viên
    const loginPassword = (req.body.password || req.body.loginPassword || '123456').trim();
    let accountRole = req.body.accountRole || 'employee';
    const isActorAdmin = req.user && req.user.role === 'admin';

    // BẢO VỆ PHÂN QUYỀN: HR không có quyền phân quyền Admin, chỉ Admin mới có quyền phân quyền Admin!
    if (accountRole === 'admin' && !isActorAdmin) {
      if (isApi) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền phân quyền Admin! Chỉ Quản trị viên (Admin) mới có thẩm quyền này.',
        });
      }
      req.flash('error_msg', 'Bạn không có quyền phân quyền Admin! Chỉ Quản trị viên (Admin) mới có thẩm quyền này.');
      const departments = await Department.find();
      return res.render('employee/add', {
        title: 'Thêm Mới Nhân Viên',
        employee: req.body,
        departments,
      });
    }

    let desiredUsername = (req.body.username || email.split('@')[0]).toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    if (desiredUsername.length < 3) desiredUsername += 'user';
    let existingUser = await User.findOne({ username: desiredUsername });
    if (existingUser) {
      desiredUsername = `${desiredUsername}${Math.floor(Math.random() * 1000)}`;
    }

    let user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      user = await User.create({
        username: desiredUsername,
        email: email.toLowerCase().trim(),
        password: loginPassword,
        role: accountRole,
        isVerified: true,
        avatar,
      });
    } else {
      // Nếu tài khoản đã tồn tại và là Admin nhưng người thực hiện không phải Admin
      if (user.role === 'admin' && !isActorAdmin) {
        if (isApi) {
          return res.status(403).json({
            success: false,
            message: 'Tài khoản này có vai trò Admin, bạn không có quyền sửa đổi thông tin đăng nhập hoặc phân quyền của Admin!',
          });
        }
        req.flash('error_msg', 'Tài khoản này có vai trò Admin, HR không có quyền sửa đổi thông tin hoặc phân quyền của Admin!');
        const departments = await Department.find();
        return res.render('employee/add', {
          title: 'Thêm Mới Nhân Viên',
          employee: req.body,
          departments,
        });
      }
      if (req.body.password || req.body.loginPassword) {
        user.password = loginPassword;
      }
      user.role = accountRole;
      if (avatar) user.avatar = avatar;
      await user.save();
    }

    const newEmp = await Employee.create({
      employeeCode: finalCode.toUpperCase(),
      firstName,
      lastName,
      gender: gender || 'Nam',
      birthDate: birthDate || undefined,
      tel,
      email: email.toLowerCase().trim(),
      address: address || '',
      department: department || 'Phòng Kỹ Thuật (IT)',
      position: position || 'Nhân Viên',
      contractType: contractType || 'Toàn thời gian',
      joinDate: joinDate || new Date(),
      status: status || 'active',
      baseSalary: Number(baseSalary) || 10000000,
      allowance: Number(allowance) || 1500000,
      bankName: bankName || 'Vietcombank',
      bankAccount: bankAccount || '',
      avatar,
      userId: user._id,
    });

    user.employeeId = newEmp._id;
    await user.save();

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: 'Thêm nhân viên và cấp tài khoản đăng nhập thành công!',
        data: newEmp,
        account: {
          username: user.username,
          email: user.email,
          role: user.role,
        },
      });
    }

    req.flash('success_msg', `Đã thêm mới nhân viên ${newEmp.lastName} ${newEmp.firstName} (Mã: ${newEmp.employeeCode}) và cấp tài khoản đăng nhập (${user.username}) thành công!`);
    return res.redirect('/employees');
  } catch (error) {
    console.error('[Create Employee Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi khi thêm nhân viên: ' + error.message });
    }
    req.flash('error_msg', 'Có lỗi xảy ra: ' + error.message);
    const departments = await Department.find();
    return res.render('employee/add', {
      title: 'Thêm Mới Nhân Viên',
      employee: req.body,
      departments,
    });
  }
};

// 4. Xem chi tiết hồ sơ nhân viên
exports.viewEmployee = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân viên này');
      return res.redirect('/employees');
    }

    let linkedUser = null;
    if (employee.userId) {
      linkedUser = await User.findById(employee.userId).select('-password');
    }
    if (!linkedUser) {
      linkedUser = await User.findOne({ email: employee.email.toLowerCase().trim() }).select('-password');
    }

    if (isApi) return res.status(200).json({ success: true, data: employee, linkedUser });

    return res.render('employee/view', {
      title: `Hồ Sơ: ${employee.lastName} ${employee.firstName}`,
      employee,
      linkedUser,
    });
  } catch (error) {
    req.flash('error_msg', 'Lỗi: ' + error.message);
    return res.redirect('/employees');
  }
};

// 5. Giao diện chỉnh sửa nhân viên
exports.getEditEmployee = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân viên');
      return res.redirect('/employees');
    }
    const departments = await Department.find().sort({ deptName: 1 });

    let linkedUser = null;
    if (employee.userId) {
      linkedUser = await User.findById(employee.userId).select('-password');
    }
    if (!linkedUser) {
      linkedUser = await User.findOne({ email: employee.email.toLowerCase().trim() }).select('-password');
    }

    return res.render('employee/edit', {
      title: `Chỉnh Sửa - ${employee.lastName} ${employee.firstName}`,
      employee,
      departments,
      linkedUser,
    });
  } catch (error) {
    req.flash('error_msg', 'Lỗi khi tải thông tin: ' + error.message);
    return res.redirect('/employees');
  }
};

// 6. Xử lý cập nhật nhân viên
exports.updateEmployee = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;
    const employee = await Employee.findById(id);

    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân viên');
      return res.redirect('/employees');
    }

    const fields = [
      'firstName', 'lastName', 'gender', 'birthDate', 'tel', 'email',
      'address', 'department', 'position', 'contractType', 'joinDate',
      'status', 'baseSalary', 'allowance', 'bankName', 'bankAccount'
    ];

    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        if (f === 'baseSalary' || f === 'allowance') {
          employee[f] = Number(req.body[f]) || 0;
        } else if (f === 'email') {
          employee[f] = req.body[f].toLowerCase().trim();
        } else {
          employee[f] = req.body[f];
        }
      }
    });

    if (req.file) {
      employee.avatar = '/uploads/' + req.file.filename;
    }

    // Xử lý đổi mật khẩu hoặc cấp tài khoản đăng nhập cho nhân viên
    const newPassword = (req.body.password || req.body.loginPassword || '').trim();
    let accountRole = req.body.accountRole;
    const isActorAdmin = req.user && req.user.role === 'admin';

    let user = null;
    if (employee.userId) {
      user = await User.findById(employee.userId);
    }
    if (!user) {
      user = await User.findOne({ email: employee.email.toLowerCase().trim() });
    }

    // BẢO VỆ PHÂN QUYỀN: HR không có quyền phân quyền Admin, chỉ Admin mới có quyền phân quyền Admin!
    if (accountRole === 'admin' && !isActorAdmin) {
      if (isApi) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền phân quyền Admin! Chỉ Quản trị viên (Admin) mới có thẩm quyền này.',
        });
      }
      req.flash('error_msg', 'Bạn không có quyền phân quyền Admin! Chỉ Quản trị viên (Admin) mới có thẩm quyền này.');
      return res.redirect(`/employees/edit/${employee._id}`);
    }

    // Nếu tài khoản đích đang có vai trò Admin và người thao tác KHÔNG PHẢI là Admin:
    if (user && user.role === 'admin' && !isActorAdmin) {
      if (newPassword && newPassword.length >= 6) {
        if (isApi) {
          return res.status(403).json({
            success: false,
            message: 'Tài khoản này là Quản trị viên (Admin). HR không có quyền đổi mật khẩu của Admin!',
          });
        }
        req.flash('error_msg', 'Tài khoản này là Quản trị viên (Admin). HR không có quyền đổi mật khẩu của Admin!');
        return res.redirect(`/employees/edit/${employee._id}`);
      }
      accountRole = 'admin'; // Luôn giữ nguyên quyền admin
    }

    let passwordUpdated = false;
    if (user) {
      if (newPassword && newPassword.length >= 6) {
        if (isActorAdmin || user.role !== 'admin') {
          user.password = newPassword;
          passwordUpdated = true;
        }
      }
      if (accountRole) {
        if (isActorAdmin || user.role !== 'admin') {
          user.role = accountRole;
        }
      }
      if (req.file) {
        user.avatar = employee.avatar;
      }
      user.employeeId = employee._id;
      await user.save();
      if (!employee.userId) {
        employee.userId = user._id;
      }
    } else if (newPassword && newPassword.length >= 6) {
      // Cấp tài khoản mới nếu nhân viên chưa có
      let desiredUsername = (req.body.username || employee.email.split('@')[0]).toLowerCase().trim().replace(/[^a-z0-9]/g, '');
      if (desiredUsername.length < 3) desiredUsername += 'user';
      let existingUser = await User.findOne({ username: desiredUsername });
      if (existingUser) {
        desiredUsername = `${desiredUsername}${Math.floor(Math.random() * 1000)}`;
      }
      user = await User.create({
        username: desiredUsername,
        email: employee.email.toLowerCase().trim(),
        password: newPassword,
        role: (!isActorAdmin && accountRole === 'admin') ? 'employee' : (accountRole || 'employee'),
        isVerified: true,
        avatar: employee.avatar || '',
        employeeId: employee._id,
      });
      employee.userId = user._id;
      passwordUpdated = true;
    }

    await employee.save();

    const successMsg = passwordUpdated
      ? `Cập nhật hồ sơ và đổi mật khẩu tài khoản nhân viên ${employee.lastName} ${employee.firstName} thành công!`
      : `Cập nhật hồ sơ nhân viên ${employee.lastName} ${employee.firstName} thành công!`;

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: successMsg,
        data: employee,
        account: user ? { username: user.username, email: user.email, role: user.role } : null,
      });
    }

    req.flash('success_msg', successMsg);
    return res.redirect(`/employees/view/${employee._id}`);
  } catch (error) {
    console.error('[Update Employee Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi cập nhật: ' + error.message });
    }
    req.flash('error_msg', 'Cập nhật thất bại: ' + error.message);
    return res.redirect(`/employees/edit/${req.params.id}`);
  }
};

// 7. Xóa nhân viên
exports.deleteEmployee = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const isActorAdmin = req.user && req.user.role === 'admin';

    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy hồ sơ để xóa');
      return res.redirect('/employees');
    }

    // HR không có quyền xóa nhân sự là Quản trị viên (Admin)
    if (!isActorAdmin) {
      const linkedUser = await User.findOne({
        $or: [
          ...(employee.userId ? [{ _id: employee.userId }] : []),
          { email: employee.email.toLowerCase().trim() }
        ]
      });
      if (linkedUser && linkedUser.role === 'admin') {
        if (isApi) {
          return res.status(403).json({
            success: false,
            message: 'Nhân sự này có vai trò Quản trị viên (Admin). Bạn không có quyền xóa tài khoản Admin!',
          });
        }
        req.flash('error_msg', 'Nhân sự này có vai trò Quản trị viên (Admin). Bạn không có quyền xóa tài khoản Admin!');
        return res.redirect('/employees');
      }
    }

    await Employee.findByIdAndDelete(req.params.id);

    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy hồ sơ để xóa');
      return res.redirect('/employees');
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Đã xóa hồ sơ nhân viên thành công!',
      });
    }

    req.flash('success_msg', `Đã xóa nhân viên ${employee.lastName} ${employee.firstName} (${employee.employeeCode}) khỏi hệ thống!`);
    return res.redirect('/employees');
  } catch (error) {
    console.error('[Delete Employee Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi khi xóa nhân viên' });
    }
    req.flash('error_msg', 'Xóa thất bại: ' + error.message);
    return res.redirect('/employees');
  }
};
