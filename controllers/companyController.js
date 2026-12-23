const Company = require('../models/Company');
const Employee = require('../models/Employee');
const Department = require('../models/Department');
const User = require('../models/User');
const Payment = require('../models/Payment');

// ==========================================
// 1. DANH SÁCH TOÀN BỘ CÔNG TY & TỔ CHỨC (ADMIN)
// ==========================================
exports.getCompanies = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const search = req.query.search || '';
    const statusFilter = req.query.status || '';
    const planFilter = req.query.plan || '';

    let filter = {};
    if (search) {
      const regex = new RegExp(search.replace(/[^a-zA-Z0-9\sÀ-ỹ]/gi, ''), 'i');
      filter.$or = [
        { companyCode: regex },
        { companyName: regex },
        { email: regex },
        { phone: regex },
        { taxCode: regex },
      ];
    }
    if (statusFilter) filter.status = statusFilter;
    if (planFilter) filter.plan = planFilter;

    const companies = await Company.find(filter).sort({ createdAt: -1 });

    // Tính toán số nhân sự, phòng ban và tìm Quản lý đại diện cho từng công ty
    const companyListWithStats = await Promise.all(
      companies.map(async (c) => {
        const empCount = await Employee.countDocuments({
          $or: [{ companyId: c._id }, { companyCode: c.companyCode }],
        });
        const deptCount = await Department.countDocuments({
          $or: [{ companyId: c._id }, { companyCode: c.companyCode }],
        });

        // Tìm Quản lý đại diện của công ty
        let manager = null;
        if (c.adminUserId) {
          manager = await User.findById(c.adminUserId).select('username fullName email role phone isVerified createdAt').lean();
        }
        if (!manager && c.adminEmail) {
          manager = await User.findOne({ email: c.adminEmail }).select('username fullName email role phone isVerified createdAt').lean();
        }
        if (!manager) {
          manager = await User.findOne({
            $or: [{ companyId: c._id }, { companyCode: c.companyCode }],
            role: { $in: ['hr', 'manager'] },
          }).select('username fullName email role phone isVerified createdAt').lean();
        }

        const doc = c.toObject();
        doc.currentEmployees = empCount;
        doc.currentDepartments = deptCount;
        doc.manager = manager;
        return doc;
      })
    );

    // Thống kê tổng quan nền tảng SaaS
    const totalCompanies = await Company.countDocuments();
    const activeCompanies = await Company.countDocuments({ status: 'active' });
    const enterpriseCount = await Company.countDocuments({ plan: 'enterprise' });
    const totalEmployeesAll = await Employee.countDocuments();

    const stats = {
      totalCompanies,
      activeCompanies,
      enterpriseCount,
      totalEmployeesAll,
    };

    if (isApi) {
      return res.status(200).json({
        success: true,
        stats,
        data: companyListWithStats,
      });
    }

    return res.render('company/index', {
      title: 'Quản Lý Doanh Nghiệp & Tổ Chức SaaS',
      companies: companyListWithStats,
      stats,
      search,
      statusFilter,
      planFilter,
    });
  } catch (error) {
    console.error('[Get Companies Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi tải danh sách công ty: ' + error.message });
    }
    req.flash('error_msg', 'Lỗi tải danh sách doanh nghiệp: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// ==========================================
// 2. THÊM DOANH NGHIỆP MỚI & CẤP QUẢN TRỊ VIÊN CÔNG TY
// ==========================================
exports.createCompany = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const {
      companyCode,
      companyName,
      taxCode,
      email,
      phone,
      address,
      website,
      plan,
      employeeLimit,
      adminEmail,
      adminPassword,
    } = req.body;

    if (!companyCode || !companyName || !email) {
      if (isApi) return res.status(400).json({ success: false, message: 'Vui lòng điền đủ Mã, Tên và Email công ty' });
      req.flash('error_msg', 'Vui lòng nhập đầy đủ Mã định danh, Tên công ty và Email liên hệ!');
      return res.redirect('/companies');
    }

    const cleanCode = companyCode.toUpperCase().trim();
    const existing = await Company.findOne({ companyCode: cleanCode });
    if (existing) {
      if (isApi) return res.status(400).json({ success: false, message: 'Mã công ty này đã tồn tại trên hệ thống' });
      req.flash('error_msg', `Mã công ty "${cleanCode}" đã tồn tại! Vui lòng chọn mã khác.`);
      return res.redirect('/companies');
    }

    // 1. Tạo bản ghi Company
    const company = await Company.create({
      companyCode: cleanCode,
      companyName: companyName.trim(),
      taxCode: taxCode ? taxCode.trim() : '',
      email: email.toLowerCase().trim(),
      phone: phone ? phone.trim() : '',
      address: address ? address.trim() : '',
      website: website ? website.trim() : '',
      plan: plan || 'professional',
      employeeLimit: Number(employeeLimit) || 50,
      adminEmail: (adminEmail || email).toLowerCase().trim(),
      status: 'active',
    });

    // 2. Tự động cấp tài khoản Quản Lý / HR đại diện cho doanh nghiệp đó
    const finalAdminEmail = (adminEmail || email).toLowerCase().trim();
    const initialPass = (adminPassword || '123456').trim();

    let adminUser = await User.findOne({ email: finalAdminEmail });
    if (!adminUser) {
      let username = cleanCode.toLowerCase() + '_hr';
      const existingUser = await User.findOne({ username });
      if (existingUser) {
        username = `${username}_${Math.floor(Math.random() * 1000)}`;
      }

      adminUser = await User.create({
        username,
        fullName: `${cleanCode} HR Manager`,
        email: finalAdminEmail,
        password: initialPass,
        role: 'hr',
        isCompanyRepresentative: true,
        isVerified: true,
        companyId: company._id,
        companyCode: company.companyCode,
      });
    } else {
      adminUser.companyId = company._id;
      adminUser.companyCode = company.companyCode;
      adminUser.isCompanyRepresentative = true;
      if (adminUser.role === 'user' || adminUser.role === 'employee') {
        adminUser.role = 'hr';
      }
      await adminUser.save();
    }

    company.adminUserId = adminUser._id;
    await company.save();

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: 'Đăng ký công ty và cấp tài khoản quản trị thành công!',
        data: company,
        adminUser: {
          username: adminUser.username,
          email: adminUser.email,
        },
      });
    }

    req.flash('success_msg', `🎉 Đã đăng ký thành công công ty "${company.companyName}" (Mã: ${company.companyCode}) và cấp tài khoản Admin (${adminUser.username})!`);
    return res.redirect('/companies');
  } catch (error) {
    console.error('[Create Company Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi đăng ký công ty: ' + error.message });
    }
    req.flash('error_msg', 'Lỗi khi tạo công ty: ' + error.message);
    return res.redirect('/companies');
  }
};

// ==========================================
// 3. CẬP NHẬT THÔNG TIN DOANH NGHIỆP
// ==========================================
exports.updateCompany = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;
    const { companyName, taxCode, email, phone, address, website, plan, status, employeeLimit } = req.body;

    const company = await Company.findById(id);
    if (!company) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy công ty' });
      req.flash('error_msg', 'Không tìm thấy doanh nghiệp để cập nhật!');
      return res.redirect('/companies');
    }

    if (companyName) company.companyName = companyName.trim();
    if (taxCode !== undefined) company.taxCode = taxCode.trim();
    if (email) company.email = email.toLowerCase().trim();
    if (phone !== undefined) company.phone = phone.trim();
    if (address !== undefined) company.address = address.trim();
    if (website !== undefined) company.website = website.trim();
    if (plan) company.plan = plan;
    if (status) company.status = status;
    if (employeeLimit) company.employeeLimit = Number(employeeLimit) || 50;

    await company.save();

    if (isApi) {
      return res.status(200).json({ success: true, message: 'Cập nhật công ty thành công!', data: company });
    }

    req.flash('success_msg', `Đã cập nhật thông tin công ty "${company.companyName}" thành công!`);
    return res.redirect('/companies');
  } catch (error) {
    console.error('[Update Company Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi cập nhật: ' + error.message);
    return res.redirect('/companies');
  }
};

// ==========================================
// 4. KHÓA / KÍCH HOẠT NHANH TỔ CHỨC
// ==========================================
exports.toggleCompanyStatus = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;

    const company = await Company.findById(id);
    if (!company) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy công ty' });
      req.flash('error_msg', 'Không tìm thấy doanh nghiệp!');
      return res.redirect('/companies');
    }

    company.status = company.status === 'active' ? 'suspended' : 'active';
    await company.save();

    const actionText = company.status === 'active' ? 'KÍCH HOẠT' : 'TẠM KHÓA';

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: `Đã ${actionText} doanh nghiệp ${company.companyName}!`,
        status: company.status,
      });
    }

    req.flash('success_msg', `Đã ${actionText} thành công doanh nghiệp "${company.companyName}"!`);
    return res.redirect('/companies');
  } catch (error) {
    console.error('[Toggle Company Error]', error);
    req.flash('error_msg', 'Lỗi xử lý: ' + error.message);
    return res.redirect('/companies');
  }
};

// ==========================================
// 5. XÓA DOANH NGHIỆP
// ==========================================
exports.deleteCompany = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;

    const company = await Company.findByIdAndDelete(id);
    if (!company) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy công ty' });
      req.flash('error_msg', 'Không tìm thấy doanh nghiệp!');
      return res.redirect('/companies');
    }

    // Xóa liên kết hoặc dữ liệu trực thuộc nếu cần
    await Employee.deleteMany({ companyCode: company.companyCode });
    await Department.deleteMany({ companyCode: company.companyCode });

    if (isApi) {
      return res.status(200).json({ success: true, message: `Đã xóa doanh nghiệp ${company.companyName}!` });
    }

    req.flash('success_msg', `Đã xóa hoàn toàn doanh nghiệp "${company.companyName}" (${company.companyCode}) khỏi hệ thống!`);
    return res.redirect('/companies');
  } catch (error) {
    console.error('[Delete Company Error]', error);
    req.flash('error_msg', 'Lỗi khi xóa: ' + error.message);
    return res.redirect('/companies');
  }
};

// ==========================================
// 6. XEM CHI TIẾT DOANH NGHIỆP, QUẢN LÝ ĐẠI DIỆN & DANH SÁCH NHÂN SỰ
// ==========================================
exports.getCompanyDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const company = await Company.findById(id).lean();
    if (!company) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy doanh nghiệp' });
    }

    // Lấy thông tin Quản lý đại diện
    let manager = null;
    if (company.adminUserId) {
      manager = await User.findById(company.adminUserId).select('username fullName email role phone isVerified createdAt').lean();
    }
    if (!manager && company.adminEmail) {
      manager = await User.findOne({ email: company.adminEmail }).select('username fullName email role phone isVerified createdAt').lean();
    }
    if (!manager) {
      manager = await User.findOne({
        $or: [{ companyId: company._id }, { companyCode: company.companyCode }],
        role: { $in: ['hr', 'manager'] },
      }).select('username fullName email role phone isVerified createdAt').lean();
    }

    // Lấy danh sách nhân sự của riêng công ty này
    const employees = await Employee.find({
      $or: [{ companyId: company._id }, { companyCode: company.companyCode }],
    })
      .select('employeeCode firstName lastName email tel department position baseSalary status')
      .sort({ createdAt: -1 })
      .lean();

    // Lấy danh sách phòng ban của riêng công ty này
    const departments = await Department.find({
      $or: [{ companyId: company._id }, { companyCode: company.companyCode }],
    })
      .select('deptCode deptName departmentCode departmentName description managerName')
      .lean();

    // Lấy lịch sử các gói mà quản lý nhân sự công ty này đã đăng ký
    const packageHistory = await Payment.find({
      $or: [
        { companyId: company._id },
        { companyCode: company.companyCode },
        ...(manager ? [{ userId: manager._id }] : []),
      ],
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        company,
        manager,
        employees,
        departments,
        packageHistory,
      },
    });
  } catch (error) {
    console.error('[Get Company Details Error]', error);
    return res.status(500).json({ success: false, message: 'Lỗi tải chi tiết: ' + error.message });
  }
};

// ==========================================
// 7. ĐẶT LẠI MẬT KHẨU CHO QUẢN LÝ ĐẠI DIỆN CÔNG TY
// ==========================================
exports.resetManagerPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có tối thiểu 6 ký tự' });
    }

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy doanh nghiệp' });
    }

    let manager = null;
    if (company.adminUserId) {
      manager = await User.findById(company.adminUserId);
    }
    if (!manager && company.adminEmail) {
      manager = await User.findOne({ email: company.adminEmail });
    }
    if (!manager) {
      manager = await User.findOne({
        $or: [{ companyId: company._id }, { companyCode: company.companyCode }],
        role: { $in: ['hr', 'manager'] },
      });
    }

    if (!manager) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản quản lý đại diện của công ty này' });
    }

    manager.password = newPassword;
    await manager.save();

    return res.status(200).json({
      success: true,
      message: `Đã cấp lại mật khẩu cho quản lý ${manager.email} thành công!`,
    });
  } catch (error) {
    console.error('[Reset Manager Password Error]', error);
    return res.status(500).json({ success: false, message: 'Lỗi cấp mật khẩu: ' + error.message });
  }
};
