const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const Department = require('../models/Department');
const {
  sendVerificationEmail,
  sendResetPasswordEmail,
} = require('../utils/sendEmail');

// Helper: Ký mã định danh JWT
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      username: user.username,
      email: user.email,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );
};

// ==========================================
// 1. ĐĂNG KÝ TÀI KHOẢN (REGISTER)
// Hỗ trợ 2 hình thức:
// A. Đăng ký Doanh Nghiệp (Quản lý / HR đại diện)
// B. Đăng ký Cá Nhân (Dành cho Quản Lý Nhân Sự - HR)
// LƯU Ý: Tài khoản Admin không mở đăng ký mới (chỉ có 2 tài khoản cố định)
// ==========================================
exports.register = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const {
      registrationType = 'company',
      companyName,
      companyCode,
      taxCode,
      phone,
      managerName,
      fullName,
      username,
      email,
      password,
      confirmPassword,
      role,
    } = req.body;

    // ----------------------------------------------------
    // KIỂM TRA BẢO VỆ: KHÔNG CHO PHÉP ĐĂNG KÝ TÀI KHOẢN ADMIN MỚI
    // Hệ thống chỉ có sẵn 2 tài khoản Quản trị viên (Admin) cố định:
    // 1. admin@gmail.com (123456)
    // 2. nha@gmail.com (123123)
    // ----------------------------------------------------
    const normalizedEmail = (email || '').toLowerCase().trim();
    const fixedAdminEmails = ['admin@gmail.com', 'nha@gmail.com'];
    if (
      role === 'admin' ||
      req.body.accountRole === 'admin' ||
      fixedAdminEmails.includes(normalizedEmail)
    ) {
      const msg = 'Tài khoản Quản trị viên (Admin) không hỗ trợ đăng ký mới. Hệ thống chỉ sử dụng 2 tài khoản Admin mặc định có sẵn (admin@gmail.com và nha@gmail.com).';
      if (isApi) {
        return res.status(403).json({ success: false, message: msg });
      }
      req.flash('error_msg', msg);
      return res.render('auth/register', { title: 'Đăng Ký Tài Khoản Quản Lý HR' });
    }

    // ----------------------------------------------------
    // TRƯỜNG HỢP A: ĐĂNG KÝ DOANH NGHIỆP MỚI (QUẢN LÝ / HR ĐẠI DIỆN)
    // ----------------------------------------------------
    if (registrationType === 'company') {
      if (!companyName || !email || !password) {
        if (isApi) {
          return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đầy đủ Tên công ty, Email và Mật khẩu' });
        }
        req.flash('error_msg', 'Vui lòng điền đầy đủ Tên công ty, Email đăng nhập và Mật khẩu');
        return res.render('auth/register', { title: 'Đăng Ký Tài Khoản Quản Lý HR' });
      }

      if (confirmPassword && password !== confirmPassword) {
        if (isApi) {
          return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không trùng khớp' });
        }
        req.flash('error_msg', 'Mật khẩu xác nhận không trùng khớp');
        return res.render('auth/register', { title: 'Đăng Ký Tài Khoản Quản Lý HR' });
      }

      // Xử lý mã định danh công ty (Company Code)
      let cleanCode = (companyCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').trim();
      if (!cleanCode) {
        const rawWords = companyName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9\s]/g, '')
          .trim()
          .split(/\s+/);
        cleanCode = rawWords.map((w) => w[0].toUpperCase()).join('');
        if (cleanCode.length < 3) cleanCode = (rawWords[0] || 'CORP').toUpperCase().slice(0, 6);
      }

      // Kiểm tra trùng lặp mã công ty
      const existingCompany = await Company.findOne({ companyCode: cleanCode });
      if (existingCompany) {
        cleanCode = `${cleanCode}_${Math.floor(Math.random() * 900 + 100)}`;
      }

      // Kiểm tra trùng lặp email
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        const msg = 'Email này đã được đăng ký tài khoản. Vui lòng sử dụng email khác hoặc Đăng nhập.';
        if (isApi) {
          return res.status(400).json({ success: false, message: msg });
        }
        req.flash('error_msg', msg);
        return res.render('auth/register', { title: 'Đăng Ký Tài Khoản Quản Lý HR' });
      }

      // 1. Tạo bản ghi Doanh nghiệp
      const newCompany = await Company.create({
        companyCode: cleanCode,
        companyName: companyName.trim(),
        taxCode: taxCode ? taxCode.trim() : '',
        email: normalizedEmail,
        phone: phone ? phone.trim() : '',
        adminEmail: normalizedEmail,
        managerName: (managerName || fullName || 'Quản Lý HR').trim(),
        managerPhone: phone ? phone.trim() : '',
        plan: 'trial',
        employeeLimit: 50,
        status: 'active',
      });

      // 2. Tạo tên đăng nhập duy nhất cho Quản lý
      let finalUsername = (managerName || fullName || cleanCode)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '_')
        .trim();
      if (finalUsername.length < 3) finalUsername = `${cleanCode.toLowerCase()}_hr`;
      const existingName = await User.findOne({ username: finalUsername });
      if (existingName) {
        finalUsername = `${finalUsername}_${Math.floor(Math.random() * 1000)}`;
      }

      // Tạo mã token kích hoạt tài khoản ngẫu nhiên
      const verificationToken = crypto.randomBytes(32).toString('hex');

      // 3. Tạo tài khoản Quản lý nhân sự đại diện (role: 'hr')
      const managerUser = await User.create({
        username: finalUsername,
        fullName: (managerName || fullName || 'Quản Lý Đại Diện').trim(),
        email: normalizedEmail,
        password,
        role: 'hr',
        companyId: newCompany._id,
        companyCode: newCompany.companyCode,
        isCompanyRepresentative: true,
        isVerified: false, // BƯỚC KÍCH HOẠT TÀI KHOẢN QUA EMAIL
        verificationToken,
      });

      // Liên kết ngược vào Company
      newCompany.adminUserId = managerUser._id;
      await newCompany.save();

      // 4. Khởi tạo sẵn phòng ban mặc định cho Doanh nghiệp
      try {
        await Department.create({
          deptCode: `${cleanCode}-HR`,
          deptName: 'Phòng Nhân Sự & Hành Chính',
          companyId: newCompany._id,
          companyCode: newCompany.companyCode,
          managerName: managerUser.fullName || managerUser.username,
          description: `Phòng ban khởi tạo tự động cho doanh nghiệp ${newCompany.companyName}`,
        });
      } catch (deptErr) {
        console.warn('[Register] Lỗi tạo phòng ban mẫu:', deptErr.message);
      }

      // Gửi email kích hoạt tài khoản
      const host = `${req.protocol}://${req.get('host')}`;
      const verifyUrl = `${host}/verify-email/${verificationToken}`;
      let previewUrl = null;
      try {
        const emailResult = await sendVerificationEmail(managerUser.email, managerUser.username, verificationToken, req);
        previewUrl = emailResult?.previewUrl || null;
      } catch (mailError) {
        console.error('[Register] Gặp lỗi khi gửi email xác thực:', mailError.message);
      }

      if (isApi) {
        return res.status(201).json({
          success: true,
          message: `Đăng ký Doanh nghiệp "${newCompany.companyName}" thành công! Vui lòng kích hoạt tài khoản để tiếp tục.`,
          data: {
            company: newCompany,
            manager: {
              id: managerUser._id,
              username: managerUser.username,
              fullName: managerUser.fullName,
              email: managerUser.email,
              role: managerUser.role,
              companyCode: managerUser.companyCode,
            },
            verificationToken,
            verifyUrl,
            previewUrl,
          },
        });
      }

      // Chuyển hướng tới trang thông báo kích hoạt email
      const redirectUrl = `/check-email?email=${encodeURIComponent(managerUser.email)}&token=${verificationToken}${previewUrl ? '&previewUrl=' + encodeURIComponent(previewUrl) : ''}`;
      return res.redirect(redirectUrl);
    }

    // ----------------------------------------------------
    // TRƯỜNG HỢP B: ĐĂNG KÝ CÁ NHÂN (DÀNH CHO QUẢN LÝ NHÂN SỰ - HR)
    // ----------------------------------------------------
    const hrDisplayName = (fullName || managerName || username || '').trim();
    let finalUsername = (username || (email ? email.split('@')[0] : '')).trim().toLowerCase();

    if (!finalUsername || !email || !password) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đầy đủ Tên đăng nhập, Email và Mật khẩu (Mã lỗi 400)' });
      }
      req.flash('error_msg', 'Vui lòng điền đầy đủ các thông tin bắt buộc');
      return res.render('auth/register', { username, email, title: 'Đăng Ký Tài Khoản Quản Lý HR' });
    }

    if (confirmPassword && password !== confirmPassword) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không khớp (Mã lỗi 400)' });
      }
      req.flash('error_msg', 'Mật khẩu xác nhận không trùng khớp');
      return res.render('auth/register', { username, email, title: 'Đăng Ký Tài Khoản Quản Lý HR' });
    }

    // Kiểm tra trùng lặp email hoặc username
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: finalUsername }],
    });

    if (existingUser) {
      const msg = existingUser.email === normalizedEmail ? 'Địa chỉ Email này đã được đăng ký' : 'Tên tài khoản này đã được sử dụng';
      if (isApi) {
        return res.status(400).json({ success: false, message: `${msg} (Mã lỗi 400: Bad Request)` });
      }
      req.flash('error_msg', msg);
      return res.render('auth/register', { username, email, title: 'Đăng Ký Tài Khoản Quản Lý HR' });
    }

    // Sinh mã định danh công ty / không gian làm việc cho HR cá nhân
    let hrCodePrefix = finalUsername.replace(/[^a-z0-9]/g, '').slice(0, 6).toUpperCase();
    if (!hrCodePrefix || hrCodePrefix.length < 2) hrCodePrefix = 'HR';
    let cleanHrCode = `HR-${hrCodePrefix}`;
    const existingComp = await Company.findOne({ companyCode: cleanHrCode });
    if (existingComp) {
      cleanHrCode = `HR-${hrCodePrefix}${Math.floor(Math.random() * 900 + 100)}`;
    }

    // Tên không gian làm việc HR cá nhân
    const hrWorkspaceName = (companyName || '').trim() || `Không Gian Quản Trị HR - ${hrDisplayName || finalUsername}`;

    // 1. Tạo Không gian Doanh nghiệp / Workspace cho HR cá nhân
    const newCompany = await Company.create({
      companyCode: cleanHrCode,
      companyName: hrWorkspaceName,
      taxCode: '',
      email: normalizedEmail,
      phone: phone ? phone.trim() : '',
      adminEmail: normalizedEmail,
      managerName: hrDisplayName || finalUsername,
      managerPhone: phone ? phone.trim() : '',
      plan: 'trial',
      employeeLimit: 50,
      status: 'active',
    });

    // Tạo mã token kích hoạt tài khoản ngẫu nhiên
    const verificationToken = crypto.randomBytes(32).toString('hex');

    // 2. Tạo User với vai trò Quản lý Nhân Sự (role: 'hr')
    const hrUser = await User.create({
      username: finalUsername,
      fullName: hrDisplayName || finalUsername,
      email: normalizedEmail,
      password,
      role: 'hr', // PHẦN ĐĂNG KÝ CÁ NHÂN LÀ CHO QUẢN LÝ NHÂN SỰ (HR)
      companyId: newCompany._id,
      companyCode: newCompany.companyCode,
      isCompanyRepresentative: true,
      isVerified: false, // BƯỚC KÍCH HOẠT TÀI KHOẢN QUA EMAIL
      verificationToken,
    });

    newCompany.adminUserId = hrUser._id;
    await newCompany.save();

    // 3. Khởi tạo sẵn phòng ban mặc định cho không gian HR này
    try {
      await Department.create({
        deptCode: `${cleanHrCode}-HR`,
        deptName: 'Phòng Nhân Sự & Hành Chính',
        companyId: newCompany._id,
        companyCode: newCompany.companyCode,
        managerName: hrUser.fullName || hrUser.username,
        description: `Phòng ban khởi tạo tự động cho Quản lý HR cá nhân ${hrUser.fullName}`,
      });
    } catch (deptErr) {
      console.warn('[Register Personal HR] Lỗi tạo phòng ban mẫu:', deptErr.message);
    }

    // Gửi email kích hoạt tài khoản
    const host = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${host}/verify-email/${verificationToken}`;
    let previewUrl = null;
    try {
      const emailResult = await sendVerificationEmail(hrUser.email, hrUser.username, verificationToken, req);
      previewUrl = emailResult?.previewUrl || null;
    } catch (mailError) {
      console.error('[Register Personal HR] Gặp lỗi khi gửi email xác thực:', mailError.message);
    }

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: 'Đăng ký tài khoản Quản Lý Nhân Sự (HR) thành công! Vui lòng kích hoạt tài khoản qua email để bắt đầu sử dụng.',
        data: {
          company: newCompany,
          user: {
            id: hrUser._id,
            username: hrUser.username,
            fullName: hrUser.fullName,
            email: hrUser.email,
            role: hrUser.role,
            companyCode: hrUser.companyCode,
          },
          verificationToken,
          verifyUrl,
          previewUrl,
        },
      });
    }

    // Chuyển hướng tới trang thông báo kích hoạt email
    const redirectUrl = `/check-email?email=${encodeURIComponent(hrUser.email)}&token=${verificationToken}${previewUrl ? '&previewUrl=' + encodeURIComponent(previewUrl) : ''}`;
    return res.redirect(redirectUrl);
  } catch (error) {
    console.error('[Register Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ nội bộ trong quá trình đăng ký (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Có lỗi xảy ra trong quá trình đăng ký: ' + error.message);
    return res.render('auth/register', { title: 'Đăng Ký Tài Khoản Quản Lý HR' });
  }
};

// ==========================================
// 1.1. TRANG HƯỚNG DẪN XÁC THỰC EMAIL
// ==========================================
exports.getCheckEmailPage = (req, res) => {
  const email = req.query.email || '';
  const token = req.query.token || '';
  const previewUrl = req.query.previewUrl || '';
  const host = `${req.protocol}://${req.get('host')}`;
  const verifyUrl = token ? `${host}/verify-email/${token}` : '';

  res.render('auth/check-email', {
    title: 'Xác Thực Tài Khoản Email',
    email,
    token,
    verifyUrl,
    previewUrl,
  });
};

// ==========================================
// 2. KÍCH HOẠT TÀI KHOẢN QUA EMAIL (VERIFY)
// ==========================================
exports.verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    const user = await User.findOne({ verificationToken: token });

    if (!user) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Mã xác thực không hợp lệ hoặc tài khoản đã được kích hoạt trước đó' });
      }
      req.flash('error_msg', 'Liên kết kích hoạt không hợp lệ hoặc đã hết hiệu lực');
      return res.redirect('/login');
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    await user.save();

    // Tự động cấp phát luôn JWT Token và đăng nhập cho người dùng
    const jwtToken = generateToken(user);
    res.cookie('token', jwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Tài khoản của bạn đã được kích hoạt thành công!',
        token: jwtToken,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          vipStatus: user.vipStatus,
        },
      });
    }

    return res.render('auth/verify-success', {
      title: 'Kích Hoạt Tài Khoản Thành Công',
      username: user.username,
      token: jwtToken,
    });
  } catch (error) {
    console.error('[Verify Email Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi xác thực email' });
    }
    req.flash('error_msg', 'Lỗi hệ thống khi xác thực tài khoản: ' + error.message);
    return res.redirect('/login');
  }
};

// ==========================================
// 3. ĐĂNG NHẬP HỆ THỐNG (LOGIN)
// ==========================================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    // Kiểm tra dữ liệu đầu vào
    if (!email || !password) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp email và mật khẩu (Mã lỗi 400: Bad Request)' });
      }
      req.flash('error_msg', 'Vui lòng nhập đầy đủ Email và Mật khẩu');
      return res.render('auth/login', { email, title: 'Đăng Nhập Hệ Thống' });
    }

    // Tìm kiếm tài khoản
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      if (isApi) {
        return res.status(401).json({ success: false, message: 'Tài khoản hoặc mật khẩu không chính xác (Mã lỗi 401: Unauthorized)' });
      }
      req.flash('error_msg', 'Địa chỉ Email hoặc mật khẩu không chính xác');
      return res.render('auth/login', { email, title: 'Đăng Nhập Hệ Thống' });
    }

    // Kiểm tra mật khẩu băm
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      if (isApi) {
        return res.status(401).json({ success: false, message: 'Tài khoản hoặc mật khẩu không chính xác (Mã lỗi 401: Unauthorized)' });
      }
      req.flash('error_msg', 'Địa chỉ Email hoặc mật khẩu không chính xác');
      return res.render('auth/login', { email, title: 'Đăng Nhập Hệ Thống' });
    }

    // Kiểm tra trạng thái kích hoạt tài khoản
    if (!user.isVerified) {
      if (isApi) {
        return res.status(401).json({
          success: false,
          message: 'Tài khoản chưa hoàn tất kích hoạt qua email. Vui lòng kiểm tra hộp thư! (Mã lỗi 401: Unauthorized)',
        });
      }
      const msg = 'Tài khoản chưa được kích hoạt. Vui lòng kiểm tra hộp thư email hoặc liên kết kích hoạt trước khi đăng nhập';
      req.flash('error_msg', msg);
      return res.render('auth/login', { email, error_msg: msg, title: 'Đăng Nhập Hệ Thống' });
    }

    // Cập nhật trạng thái đang đăng nhập (Online)
    user.isOnline = true;
    user.lastActiveAt = new Date();
    await user.save();

    // Cấp phát JWT token
    const token = generateToken(user);

    // Thiết lập cookie trình duyệt
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 ngày
    });

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Đăng nhập hệ thống thành công!',
        token,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          vipStatus: user.vipStatus,
        },
      });
    }

    req.flash('success_msg', `Chào mừng trở lại, ${user.fullName || user.username}!`);
    if (user.role === 'employee') {
      return res.redirect('/portal');
    }
    return res.redirect('/dashboard');
  } catch (error) {
    console.error('[Login Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ nội bộ khi đăng nhập (Mã lỗi 500)' });
    }
    req.flash('error_msg', 'Có lỗi xảy ra khi xử lý đăng nhập: ' + error.message);
    return res.render('auth/login', { title: 'Đăng Nhập Hệ Thống' });
  }
};

// ==========================================
// 4. ĐĂNG XUẤT HỆ THỐNG (LOGOUT)
// ==========================================
exports.logout = async (req, res) => {
  try {
    if (req.user && req.user._id) {
      await User.findByIdAndUpdate(req.user._id, { isOnline: false, lastActiveAt: new Date() });
    } else if (req.cookies?.token) {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(req.cookies.token, process.env.JWT_SECRET || 'jwt_secret_hrm_pro_2026');
      if (decoded && decoded.id) {
        await User.findByIdAndUpdate(decoded.id, { isOnline: false, lastActiveAt: new Date() });
      }
    }
  } catch (err) {}

  res.clearCookie('token');
  const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
  if (isApi) {
    return res.status(200).json({ success: true, message: 'Đăng xuất tài khoản thành công' });
  }
  req.flash('success_msg', 'Bạn đã đăng xuất khỏi hệ thống thành công');
  return res.redirect('/login');
};

// ==========================================
// 5. QUÊN MẬT KHẨU (FORGOT PASSWORD)
// ==========================================
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    if (!email) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp địa chỉ email (Mã lỗi 400)' });
      }
      req.flash('error_msg', 'Vui lòng nhập địa chỉ email');
      return res.render('auth/forgot-password', { title: 'Quên Mật Khẩu' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản với email này (Mã lỗi 404: Not Found)' });
      }
      req.flash('error_msg', 'Địa chỉ email này không tồn tại trong hệ thống');
      return res.render('auth/forgot-password', { email, title: 'Quên Mật Khẩu' });
    }

    // Tạo mã token đặt lại mật khẩu với thời hạn 1 giờ
    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = resetToken;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 giờ
    await user.save();

    // Gửi email khôi phục mật khẩu
    let previewUrl = null;
    try {
      const emailResult = await sendResetPasswordEmail(user.email, user.username, resetToken, req);
      previewUrl = emailResult?.previewUrl || null;
    } catch (mailError) {
      console.error('[Forgot Password] Lỗi gửi email reset:', mailError.message);
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Đã gửi hướng dẫn khôi phục mật khẩu tới hộp thư của bạn!',
        data: {
          email: user.email,
          resetToken,
          previewUrl,
        },
      });
    }

    req.flash(
      'success_msg',
      'Đã gửi liên kết khôi phục mật khẩu tới email của bạn. Vui lòng kiểm tra hộp thư!'
    );
    return res.redirect('/login');
  } catch (error) {
    console.error('[Forgot Password Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi yêu cầu quên mật khẩu' });
    }
    req.flash('error_msg', 'Có lỗi xảy ra: ' + error.message);
    return res.render('auth/forgot-password', { title: 'Quên Mật Khẩu' });
  }
};

// ==========================================
// 6. ĐẶT LẠI MẬT KHẨU (RESET PASSWORD)
// ==========================================
exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password, confirmPassword } = req.body;
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    if (!password || password.length < 6) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Mật khẩu phải có độ dài tối thiểu 6 ký tự' });
      }
      req.flash('error_msg', 'Mật khẩu mới phải có tối thiểu 6 ký tự');
      return res.render('auth/reset-password', { token, title: 'Đặt Lại Mật Khẩu' });
    }

    if (confirmPassword && password !== confirmPassword) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không khớp' });
      }
      req.flash('error_msg', 'Mật khẩu xác nhận không khớp');
      return res.render('auth/reset-password', { token, title: 'Đặt Lại Mật Khẩu' });
    }

    // Tìm user có token hợp lệ và còn hạn
    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      if (isApi) {
        return res.status(400).json({ success: false, message: 'Mã khôi phục không hợp lệ hoặc đã hết hạn (Mã lỗi 400)' });
      }
      req.flash('error_msg', 'Mã khôi phục không hợp lệ hoặc đã hết hạn');
      return res.redirect('/forgot-password');
    }

    // Cập nhật mật khẩu mới và hủy bỏ token dùng một lần
    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Mật khẩu đã được thay đổi thành công! Bạn có thể đăng nhập bằng mật khẩu mới.',
      });
    }

    req.flash('success_msg', 'Đổi mật khẩu thành công! Vui lòng đăng nhập với mật khẩu mới.');
    return res.redirect('/login');
  } catch (error) {
    console.error('[Reset Password Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ khi đặt lại mật khẩu' });
    }
    req.flash('error_msg', 'Có lỗi xảy ra: ' + error.message);
    return res.redirect('/forgot-password');
  }
};

// ==========================================
// 7. XEM VÀ CẬP NHẬT PROFILE
// ==========================================
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    const Employee = require('../models/Employee');
    let employee = await Employee.findOne({ userId: user._id });
    if (!employee) {
      employee = await Employee.findOne({ email: user.email.toLowerCase() });
    }

    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(200).json({ success: true, data: { user, employee } });
    }
    return res.render('auth/profile', { title: 'Hồ Sơ Cá Nhân', user, employee });
  } catch (error) {
    console.error('[Get Profile Error]', error);
    res.status(500).send('Lỗi máy chủ');
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { username, currentPassword, newPassword, confirmPassword, firstName, lastName, tel, address, gender, birthDate, bankName, bankAccount } = req.body;
    const user = await User.findById(req.user._id);
    const Employee = require('../models/Employee');
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    if (username) user.username = username.trim();

    // 1. Xử lý đổi mật khẩu nếu có nhập
    let passwordChanged = false;
    if (newPassword) {
      if (!currentPassword) {
        if (isApi) return res.status(400).json({ success: false, message: 'Vui lòng cung cấp mật khẩu hiện tại' });
        req.flash('error_msg', 'Vui lòng nhập mật khẩu hiện tại để xác thực đổi mật khẩu');
        return res.redirect('/profile');
      }
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        if (isApi) return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không chính xác' });
        req.flash('error_msg', 'Mật khẩu hiện tại không chính xác!');
        return res.redirect('/profile');
      }
      if (confirmPassword && newPassword !== confirmPassword) {
        if (isApi) return res.status(400).json({ success: false, message: 'Mật khẩu mới xác nhận không khớp' });
        req.flash('error_msg', 'Mật khẩu mới và xác nhận mật khẩu không khớp!');
        return res.redirect('/profile');
      }
      if (newPassword.length < 6) {
        if (isApi) return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có tối thiểu 6 ký tự' });
        req.flash('error_msg', 'Mật khẩu mới phải có độ dài tối thiểu 6 ký tự!');
        return res.redirect('/profile');
      }
      user.password = newPassword;
      passwordChanged = true;
    }

    // 2. Cập nhật ảnh đại diện nếu có
    if (req.file) {
      user.avatar = '/uploads/' + req.file.filename;
    }

    await user.save();

    // 3. Cập nhật đồng bộ hồ sơ Nhân viên (nếu có liên kết)
    let employee = await Employee.findOne({ userId: user._id });
    if (!employee) {
      employee = await Employee.findOne({ email: user.email.toLowerCase() });
    }
    if (employee) {
      if (firstName) employee.firstName = firstName.trim();
      if (lastName) employee.lastName = lastName.trim();
      if (tel) employee.tel = tel.trim();
      if (address !== undefined) employee.address = address.trim();
      if (gender && ['Nam', 'Nữ', 'Khác'].includes(gender)) employee.gender = gender;
      if (birthDate) employee.birthDate = new Date(birthDate);
      if (bankName) employee.bankName = bankName.trim();
      if (bankAccount !== undefined) employee.bankAccount = bankAccount.trim();
      if (req.file) employee.avatar = user.avatar;
      await employee.save();
    }

    const successMsg = passwordChanged
      ? 'Cập nhật thông tin và đổi mật khẩu mới thành công!'
      : 'Cập nhật thông tin cá nhân thành công!';

    if (isApi) {
      return res.status(200).json({ success: true, message: successMsg, data: { user, employee } });
    }
    req.flash('success_msg', successMsg);
    return res.redirect('/profile');
  } catch (error) {
    console.error('[Update Profile Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khi cập nhật hồ sơ: ' + error.message });
    }
    req.flash('error_msg', 'Lỗi cập nhật hồ sơ: ' + error.message);
    return res.redirect('/profile');
  }
};
