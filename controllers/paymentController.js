const crypto = require('crypto');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Package = require('../models/Package');
const Company = require('../models/Company');
const { createPaymentUrl, verifyReturnUrl } = require('../utils/vnpay');
const { sendPaymentSuccessEmail } = require('../utils/sendEmail');

// Danh sách các gói mặc định khởi tạo nếu cơ sở dữ liệu chưa có
const DEFAULT_PACKAGES = [
  {
    packageKey: 'vip_1_month',
    name: 'Gói SME Khởi Nghiệp (Startup - 1 Tháng)',
    amount: 50000,
    durationDays: 30,
    employeeLimit: 50,
    maxFileSizeGB: 1,
    badge: 'TIÊU CHUẨN',
    badgeClass: 'bg-primary text-white',
    description: 'Dành cho doanh nghiệp vừa & nhỏ (SME) trải nghiệm trọn bộ tính năng trong 30 ngày',
    features: [
      'Quản lý hồ sơ nhân sự & danh bạ không giới hạn',
      'Bộ lọc & tìm kiếm nhân viên, bảng công nâng cao',
      'Tự động hóa tính lương và xuất hóa đơn điện tử',
      'Kích hoạt huy hiệu Bản quyền Doanh Nghiệp VIP',
      'Hạn mức gửi tệp tin qua Chat: Tối đa 1 GB (Bé nhất)',
    ],
    order: 1,
    isActive: true,
  },
  {
    packageKey: 'vip_6_months',
    name: 'Gói SME Tăng Trưởng (Growth - 6 Tháng)',
    amount: 250000,
    durationDays: 180,
    employeeLimit: 150,
    maxFileSizeGB: 5,
    badge: 'PHỔ BIẾN NHẤT',
    badgeClass: 'bg-danger text-white',
    description: 'Tiết kiệm 50.000 VNĐ, tối ưu hóa đối soát bảng công và tài chính 24/7',
    features: [
      'Toàn bộ 4 đặc quyền quản trị nâng cao của hệ thống',
      'Tiết kiệm ngay 50.000 VNĐ so với gói lẻ từng tháng',
      'Hỗ trợ kỹ thuật ưu tiên 24/7 từ chuyên viên HRM',
      'Tối ưu hóa tốc độ truy vấn cơ sở dữ liệu lớn',
      'Hạn mức gửi tệp tin qua Chat nâng cấp: Tối đa 5 GB (Trung bình)',
    ],
    order: 2,
    isActive: true,
  },
  {
    packageKey: 'vip_1_year',
    name: 'Gói Doanh Nghiệp Toàn Diện (Enterprise - 1 Năm)',
    amount: 450000,
    durationDays: 365,
    employeeLimit: 500,
    maxFileSizeGB: 10,
    badge: 'SIÊU TIẾT KIỆM',
    badgeClass: 'bg-success text-white',
    description: 'Tiết kiệm 150.000 VNĐ (tặng 3 tháng), mở khóa xuất báo cáo chuyên sâu Excel/PDF',
    features: [
      'Trọn bộ giải pháp HRM & Kiểm soát chi phí tài chính',
      'Tiết kiệm 150.000 VNĐ (tương đương tặng 3 tháng bản quyền)',
      'Xuất báo cáo chấm công & bảng lương định dạng Excel / PDF',
      'Huy hiệu Doanh Nghiệp VIP Enterprise cao cấp nhất',
      'Hạn mức gửi tệp tin qua Chat cực đại: Tối đa 10 GB (Lớn nhất)',
    ],
    order: 3,
    isActive: true,
  },
];

// Helper: Tải danh sách gói từ CSDL MongoDB (tự động seed nếu DB chưa có)
async function getAllPackages(includeInactive = false) {
  try {
    let count = await Package.countDocuments();
    if (count === 0) {
      await Package.insertMany(DEFAULT_PACKAGES);
    } else {
      // Đảm bảo đồng bộ hạn mức maxFileSizeGB cho các gói đã lưu
      await Package.updateOne({ packageKey: 'vip_1_month', $or: [{ maxFileSizeGB: { $exists: false } }, { maxFileSizeGB: null }] }, { $set: { maxFileSizeGB: 1 } });
      await Package.updateOne({ packageKey: 'vip_6_months', $or: [{ maxFileSizeGB: { $exists: false } }, { maxFileSizeGB: null }] }, { $set: { maxFileSizeGB: 5 } });
      await Package.updateOne({ packageKey: 'vip_1_year', $or: [{ maxFileSizeGB: { $exists: false } }, { maxFileSizeGB: null }] }, { $set: { maxFileSizeGB: 10 } });
    }
  } catch (seedErr) {
    console.warn('[Package Seed Warning]:', seedErr.message);
  }

  const query = includeInactive ? {} : { isActive: true };
  const pkgs = await Package.find(query).sort({ order: 1, createdAt: 1 }).lean();

  const dict = {};
  pkgs.forEach((p) => {
    dict[p.packageKey] = {
      ...p,
      id: p.packageKey,
      maxFileSizeGB: p.maxFileSizeGB || (p.durationDays >= 365 ? 10 : (p.durationDays >= 180 ? 5 : 1)),
    };
  });
  return { dict, list: pkgs };
}

// Helper: Tìm 1 gói cụ thể theo packageKey hoặc _id
async function getPackageByKey(key) {
  let pkg = null;
  if (key && key.match(/^[0-9a-fA-F]{24}$/)) {
    pkg = await Package.findById(key).lean();
  }
  if (!pkg) {
    pkg = await Package.findOne({ packageKey: key }).lean();
  }
  if (!pkg) {
    const fallback = DEFAULT_PACKAGES.find((p) => p.packageKey === key) || DEFAULT_PACKAGES[0];
    return { ...fallback, id: fallback.packageKey };
  }
  return { ...pkg, id: pkg.packageKey };
}

// ==========================================
// 1. HIỂN THỊ CÁC GÓI NÂNG CẤP BẢN QUYỀN
// ==========================================
exports.getPackages = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    // Chặn hoàn toàn vai trò Nhân viên - chỉ HR và Admin mới có quyền truy cập
    if (req.user && req.user.role === 'employee') {
      if (isApi) {
        return res.status(403).json({ success: false, message: 'Nhân viên không có quyền truy cập trang mua gói bản quyền. Tính năng này chỉ dành cho Quản lý nhân sự (HR).' });
      }
      req.flash('error_msg', 'Tài khoản Nhân viên không có quyền mua gói bản quyền. Chỉ Quản lý nhân sự (HR) mới có quyền mua gói cho doanh nghiệp.');
      return res.redirect('/portal');
    }

    const isAdmin = req.user && req.user.role === 'admin';
    const { dict, list } = await getAllPackages(isAdmin);

    if (isApi) {
      return res.status(200).json({
        success: true,
        data: list,
        packages: dict,
      });
    }

    res.render('payment/packages', {
      title: 'Gói Bản Quyền & Định Giá SaaS',
      packages: dict,
      packageList: list,
      isAdmin,
    });
  } catch (error) {
    console.error('[Get Packages Error]', error);
    req.flash('error_msg', 'Không thể tải danh sách gói bản quyền: ' + error.message);
    res.redirect('/dashboard');
  }
};

// ==========================================
// 1.1. GIAO DIỆN CỔNG THANH TOÁN GIẢ LẬP ĐA PHƯƠNG THỨC (CHECKOUT SIMULATOR)
// ==========================================
exports.getCheckout = async (req, res) => {
  try {
    if (req.user && req.user.role === 'employee') {
      req.flash('error_msg', 'Tài khoản Nhân viên không có quyền mua gói bản quyền.');
      return res.redirect('/portal');
    }
    if (req.user && req.user.role === 'admin') {
      req.flash('info_msg', 'Tài khoản Quản trị viên (Admin) sở hữu toàn quyền quản trị và không cần mua gói.');
      return res.redirect('/payment/packages');
    }
    const packageType = req.query.package || 'vip_1_month';
    const { dict } = await getAllPackages();
    const selectedPackage = await getPackageByKey(packageType);

    res.render('payment/checkout', {
      title: 'Cổng Thanh Toán Giả Lập - Chọn Phương Thức',
      packages: dict,
      selectedPackage,
      packageType,
      user: req.user,
    });
  } catch (error) {
    console.error('[Get Checkout Error]', error);
    req.flash('error_msg', 'Không thể mở cổng thanh toán: ' + error.message);
    res.redirect('/payment/packages');
  }
};

// ==========================================
// 1.2. XỬ LÝ MÔ PHỎNG THANH TOÁN (SIMULATE PAYMENT METHODS)
// ==========================================
exports.simulatePayment = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (req.user && req.user.role === 'employee') {
      if (isApi) return res.status(403).json({ success: false, message: 'Nhân viên không có quyền mua gói bản quyền' });
      req.flash('error_msg', 'Tài khoản Nhân viên không có quyền mua gói bản quyền.');
      return res.redirect('/portal');
    }
    if (req.user && req.user.role === 'admin') {
      if (isApi) return res.status(403).json({ success: false, message: 'Tài khoản Admin sở hữu toàn quyền và không cần mua gói.' });
      req.flash('info_msg', 'Tài khoản Quản trị viên (Admin) sở hữu toàn quyền quản trị và không cần mua gói.');
      return res.redirect('/payment/packages');
    }
    const {
      packageType,
      method,
      provider,
      bankCode,
      cardName,
      cardNumber,
      installments,
      address,
    } = req.body;

    const selectedPackage = await getPackageByKey(packageType);

    const orderId = 'ORD_SIM_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const methodNames = {
      card_credit: 'Thẻ Tín Dụng / Ghi Nợ Quốc Tế (Visa / Mastercard / JCB / AMEX)',
      card_atm: 'Thẻ Ghi Nợ Nội Địa (ATM Napas / Internet Banking)',
      wallet_momo: 'Ví Điện Tử MoMo',
      wallet_zalopay: 'Ví Điện Tử ZaloPay',
      wallet_vnpay: 'Ví Điện Tử VNPay Wallet',
      wallet_shopeepay: 'Ví Điện Tử ShopeePay',
      wallet_paypal: 'Ví Điện Tử PayPal',
      wallet_applepay: 'Ví Apple Pay / Google Wallet',
      bank_transfer: 'Chuyển Khoản Trực Tiếp & Mã VietQR',
      gateway_vnpay: 'Cổng Trung Gian VNPay Sandbox',
      gateway_stripe: 'Cổng Trung Gian Stripe Test',
      gateway_payos: 'Cổng Trung Gian PayOS Test',
      bnpl: `Mua Trước Trả Sau (${provider || 'Kredivo'} - ${installments || 3} Kỳ 0% Lãi Suất)`,
      cod: 'Thanh Toán Khi Nhận Hàng (COD / Kích Hoạt Tận Nơi)',
    };

    const paymentMethodLabel = methodNames[method] || method || 'Mô Phỏng Trực Tuyến';
    const orderInfo = `Thanh toan ${selectedPackage.name} qua ${paymentMethodLabel}`;
    const transactionNo = 'TXN_SIM_' + Date.now().toString().slice(-8);

    const isCod = method === 'cod';
    const status = isCod ? 'pending' : 'success';

    // 1. Tạo bản ghi giao dịch thanh toán
    const payment = await Payment.create({
      userId: req.user._id,
      companyId: req.user.companyId || null,
      companyCode: req.user.companyCode || '',
      orderId,
      amount: selectedPackage.amount,
      orderInfo,
      packageType,
      bankCode: provider || bankCode || method || 'SIMULATOR',
      transactionNo,
      responseCode: '00',
      status,
      paymentMethod: method || 'simulator',
      vnpParams: {
        simulation: true,
        method,
        provider,
        cardName,
        cardNumberLast4: cardNumber ? cardNumber.slice(-4) : '',
        installments,
        address,
      },
    });

    // 2. Nếu thanh toán trực tuyến thành công ngay lập tức: tự động nâng cấp VIP & Cập nhật Công Ty
    if (status === 'success') {
      const user = await User.findById(req.user._id);
      const daysToAdd = selectedPackage.durationDays || 30;

      let newExpiry = new Date();
      if (user.vipStatus && user.vipExpiresAt && user.vipExpiresAt > new Date()) {
        newExpiry = new Date(user.vipExpiresAt);
      }
      newExpiry.setDate(newExpiry.getDate() + daysToAdd);

      user.vipStatus = true;
      user.vipExpiresAt = newExpiry;
      await user.save();

      // Cập nhật trạng thái Doanh Nghiệp & hạn mức gửi tệp (1GB, 5GB, 10GB)
      if (user.companyId) {
        const comp = await Company.findById(user.companyId);
        if (comp) {
          if (selectedPackage.employeeLimit && selectedPackage.employeeLimit > comp.employeeLimit) {
            comp.employeeLimit = selectedPackage.employeeLimit;
          }
          if (selectedPackage.maxFileSizeGB) {
            comp.maxFileSizeGB = selectedPackage.maxFileSizeGB;
          } else if (selectedPackage.durationDays >= 365) {
            comp.maxFileSizeGB = 10;
          } else if (selectedPackage.durationDays >= 180) {
            comp.maxFileSizeGB = 5;
          } else {
            comp.maxFileSizeGB = 1;
          }

          if (selectedPackage.durationDays >= 365) comp.plan = 'enterprise';
          else if (selectedPackage.durationDays >= 180) comp.plan = 'professional';
          else comp.plan = 'starter';
          comp.status = 'active';
          await comp.save();
        }
      }

      // Gửi email hóa đơn điện tử
      try {
        await sendPaymentSuccessEmail(user.email, user.username, {
          orderId: payment.orderId,
          amount: payment.amount,
          packageType: selectedPackage.name,
          paymentMethod: paymentMethodLabel,
          transactionNo: payment.transactionNo,
          expiresAt: user.vipExpiresAt,
        });
      } catch (mailError) {
        console.error('[Simulate Payment] Lỗi gửi email hóa đơn:', mailError.message);
      }
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: isCod ? 'Đặt đơn thành công! Đang chờ đối soát và kích hoạt tận nơi.' : 'Thanh toán thành công! Tài khoản đã được kích hoạt VIP.',
        data: payment,
      });
    }

    // Hiển thị thông báo flash
    if (isCod) {
      req.flash('success_msg', `Đặt yêu cầu thành công (Mã: ${orderId})! Chuyên viên sẽ liên hệ theo địa chỉ ${address || 'của bạn'} để kích hoạt.`);
    } else {
      req.flash('success_msg', `Chúc mừng! Thanh toán qua ${paymentMethodLabel} thành công! Gói ${selectedPackage.name} đã được kích hoạt.`);
    }

    return res.redirect('/payment/history');
  } catch (error) {
    console.error('[Simulate Payment Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi mô phỏng thanh toán: ' + error.message });
    }
    req.flash('error_msg', 'Không thể hoàn tất thanh toán mô phỏng: ' + error.message);
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 2. KHỞI TẠO ĐƠN HÀNG VÀ TẠO URL VNPAY
// ==========================================
exports.createPayment = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (req.user && req.user.role === 'employee') {
      if (isApi) return res.status(403).json({ success: false, message: 'Nhân viên không có quyền mua gói bản quyền' });
      req.flash('error_msg', 'Tài khoản Nhân viên không có quyền mua gói bản quyền.');
      return res.redirect('/portal');
    }
    if (req.user && req.user.role === 'admin') {
      if (isApi) return res.status(403).json({ success: false, message: 'Tài khoản Admin sở hữu toàn quyền và không cần mua gói.' });
      req.flash('info_msg', 'Tài khoản Quản trị viên (Admin) sở hữu toàn quyền quản trị và không cần mua gói.');
      return res.redirect('/payment/packages');
    }
    const { packageType, bankCode } = req.body;

    const selectedPackage = await getPackageByKey(packageType);
    const orderId = 'ORD_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const orderInfo = `Thanh toan ${selectedPackage.name} cho user ${req.user.username}`;

    let ipAddr =
      req.headers['x-forwarded-for'] ||
      req.connection?.remoteAddress ||
      req.socket?.remoteAddress ||
      '127.0.0.1';
    if (ipAddr.includes(',')) ipAddr = ipAddr.split(',')[0].trim();
    if (ipAddr === '::1') ipAddr = '127.0.0.1';

    const payment = await Payment.create({
      userId: req.user._id,
      companyId: req.user.companyId || null,
      companyCode: req.user.companyCode || '',
      orderId,
      amount: selectedPackage.amount,
      orderInfo,
      packageType,
      bankCode: bankCode || 'NCB',
      status: 'pending',
      paymentMethod: 'vnpay',
    });

    const paymentUrl = createPaymentUrl({
      orderId,
      amount: selectedPackage.amount,
      orderInfo,
      bankCode,
      ipAddr,
    });

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Khởi tạo đơn hàng VNPay thành công',
        paymentUrl,
        orderId,
        amount: selectedPackage.amount,
      });
    }

    return res.redirect(paymentUrl);
  } catch (error) {
    console.error('[Create Payment Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi khởi tạo cổng thanh toán: ' + error.message });
    }
    req.flash('error_msg', 'Không thể kết nối đến cổng thanh toán VNPay');
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 3. TIẾP NHẬN KẾT QUẢ VNPAY RETURN URL
// ==========================================
exports.vnpayReturn = async (req, res) => {
  try {
    const vnpParams = req.query;
    const result = verifyReturnUrl(vnpParams);

    if (!result.isValid) {
      req.flash('error_msg', 'Chữ ký số dữ liệu phản hồi từ VNPay không hợp lệ (Sai checksum HMAC-SHA512)');
      return res.redirect('/payment/history');
    }

    const payment = await Payment.findOne({ orderId: result.orderId });
    if (!payment) {
      req.flash('error_msg', 'Không tìm thấy thông tin đơn hàng đối soát trên hệ thống');
      return res.redirect('/payment/history');
    }

    payment.transactionNo = result.transactionNo;
    payment.bankCode = result.bankCode;
    payment.bankTranNo = result.bankTranNo;
    payment.cardType = result.cardType;
    payment.payDate = result.payDate;
    payment.responseCode = result.responseCode;
    payment.vnpParams = result.rawParams;

    if (result.responseCode === '00') {
      payment.status = 'success';
      await payment.save();

      const user = await User.findById(payment.userId._id || payment.userId);
      const pkg = await getPackageByKey(payment.packageType);
      const daysToAdd = pkg.durationDays || 30;

      let newExpiry = new Date();
      if (user.vipStatus && user.vipExpiresAt && user.vipExpiresAt > new Date()) {
        newExpiry = new Date(user.vipExpiresAt);
      }
      newExpiry.setDate(newExpiry.getDate() + daysToAdd);

      user.vipStatus = true;
      user.vipExpiresAt = newExpiry;
      await user.save();

      // Cập nhật trạng thái Doanh Nghiệp & hạn mức gửi file
      if (user.companyId) {
        const comp = await Company.findById(user.companyId);
        if (comp) {
          if (pkg.employeeLimit && pkg.employeeLimit > comp.employeeLimit) {
            comp.employeeLimit = pkg.employeeLimit;
          }
          if (pkg.maxFileSizeGB) {
            comp.maxFileSizeGB = pkg.maxFileSizeGB;
          } else if (pkg.durationDays >= 365) {
            comp.maxFileSizeGB = 10;
          } else if (pkg.durationDays >= 180) {
            comp.maxFileSizeGB = 5;
          } else {
            comp.maxFileSizeGB = 1;
          }
          if (pkg.durationDays >= 365) comp.plan = 'enterprise';
          else if (pkg.durationDays >= 180) comp.plan = 'professional';
          else comp.plan = 'starter';
          comp.status = 'active';
          await comp.save();
        }
      }

      try {
        await sendPaymentSuccessEmail(user.email, user.username, {
          orderId: payment.orderId,
          amount: payment.amount,
          packageType: pkg.name,
          paymentMethod: `VNPay Gateway (${result.bankCode || 'ATM Napas'})`,
          transactionNo: payment.transactionNo,
          expiresAt: user.vipExpiresAt,
        });
      } catch (mailError) {
        console.error('[VNPay Return] Lỗi gửi email xác nhận:', mailError.message);
      }

      req.flash('success_msg', `Thanh toán thành công! Gói ${pkg.name} đã được kích hoạt bản quyền.`);
    } else {
      payment.status = 'failed';
      await payment.save();
      req.flash('error_msg', `Giao dịch không thành công. Mã phản hồi ngân hàng: ${result.responseCode}`);
    }

    return res.redirect('/payment/history');
  } catch (error) {
    console.error('[VNPay Return Error]', error);
    req.flash('error_msg', 'Có lỗi xử lý kết quả giao dịch thanh toán');
    return res.redirect('/payment/history');
  }
};

// ==========================================
// 4. LỊCH SỬ GIAO DỊCH THANH TOÁN
// ==========================================
exports.getHistory = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    // Chặn nhân viên truy cập lịch sử mua gói
    if (req.user && req.user.role === 'employee') {
      if (isApi) return res.status(403).json({ success: false, message: 'Nhân viên không có quyền truy cập lịch sử thanh toán mua gói' });
      req.flash('error_msg', 'Tài khoản Nhân viên không có quyền truy cập lịch sử mua gói.');
      return res.redirect('/portal');
    }

    let filter = {};
    const companyParam = (req.query.company || req.query.companyCode || '').trim();
    if (req.user.role !== 'admin') {
      if (req.user.companyId || req.user.companyCode) {
        filter.$or = [{ userId: req.user._id }, { companyId: req.user.companyId }, { companyCode: req.user.companyCode }];
      } else {
        filter.userId = req.user._id;
      }
    } else if (companyParam) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(companyParam)) {
        filter.$or = [{ companyId: companyParam }, { companyCode: companyParam.toUpperCase() }];
      } else {
        filter.companyCode = companyParam.toUpperCase();
      }
    }

    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });
    const payments = await Payment.find(filter)
      .populate('userId', 'username email role fullName')
      .populate('companyId', 'companyName companyCode')
      .sort({ createdAt: -1 });

    if (isApi) {
      return res.status(200).json({ success: true, count: payments.length, data: payments });
    }

    res.render('payment/history', {
      title: 'Lịch Sử Giao Dịch & Hóa Đơn Điện Tử',
      payments,
      user: req.user,
      companies,
      companyParam,
    });
  } catch (error) {
    console.error('[Get History Error]', error);
    req.flash('error_msg', 'Không thể tải lịch sử thanh toán');
    res.redirect('/dashboard');
  }
};

// ==========================================
// 5. QUẢN TRỊ VIÊN: THÊM GÓI BẢN QUYỀN MỚI
// ==========================================
exports.createPackage = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const {
      packageKey,
      name,
      amount,
      durationDays,
      employeeLimit,
      maxFileSizeGB,
      badge,
      badgeClass,
      description,
      features,
      order,
      isActive,
    } = req.body;

    if (!packageKey || !name || amount === undefined || !durationDays) {
      if (isApi) return res.status(400).json({ success: false, message: 'Thiếu thông tin bắt buộc của gói' });
      req.flash('error_msg', 'Vui lòng điền đầy đủ Mã gói, Tên gói, Giá tiền và Thời hạn');
      return res.redirect('/payment/packages');
    }

    const cleanKey = packageKey.toLowerCase().replace(/[^a-z0-9_-]/g, '').trim();
    const existing = await Package.findOne({ packageKey: cleanKey });
    if (existing) {
      if (isApi) return res.status(400).json({ success: false, message: `Mã gói "${cleanKey}" đã tồn tại` });
      req.flash('error_msg', `Mã gói "${cleanKey}" đã tồn tại! Vui lòng chọn mã khác.`);
      return res.redirect('/payment/packages');
    }

    // Xử lý features: tách theo dòng hoặc dấu phẩy
    let featureList = [];
    if (Array.isArray(features)) {
      featureList = features;
    } else if (typeof features === 'string') {
      featureList = features
        .split('\n')
        .map((f) => f.trim())
        .filter((f) => f.length > 0);
    }

    const newPkg = await Package.create({
      packageKey: cleanKey,
      name: name.trim(),
      amount: Number(amount),
      durationDays: Number(durationDays),
      employeeLimit: Number(employeeLimit) || 50,
      maxFileSizeGB: Number(maxFileSizeGB) || (Number(durationDays) >= 365 ? 10 : (Number(durationDays) >= 180 ? 5 : 1)),
      badge: (badge || '').trim(),
      badgeClass: badgeClass || 'bg-primary text-white',
      description: (description || '').trim(),
      features: featureList,
      order: Number(order) || 0,
      isActive: isActive === 'true' || isActive === true || isActive === 'on',
    });

    if (isApi) {
      return res.status(201).json({ success: true, message: 'Tạo gói thành công', data: newPkg });
    }

    req.flash('success_msg', `Đã tạo thành công gói bản quyền mới: "${newPkg.name}"!`);
    return res.redirect('/payment/packages');
  } catch (error) {
    console.error('[Create Package Error]', error);
    req.flash('error_msg', 'Lỗi tạo gói: ' + error.message);
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 6. QUẢN TRỊ VIÊN: CHỈNH SỬA GÓI BẢN QUYỀN
// ==========================================
exports.updatePackage = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;
    const {
      name,
      amount,
      durationDays,
      employeeLimit,
      maxFileSizeGB,
      badge,
      badgeClass,
      description,
      features,
      order,
      isActive,
    } = req.body;

    let pkg = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      pkg = await Package.findById(id);
    }
    if (!pkg) {
      pkg = await Package.findOne({ packageKey: id });
    }

    if (!pkg) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy gói bản quyền' });
      req.flash('error_msg', 'Không tìm thấy gói dịch vụ cần chỉnh sửa');
      return res.redirect('/payment/packages');
    }

    if (name) pkg.name = name.trim();
    if (amount !== undefined) pkg.amount = Number(amount);
    if (durationDays !== undefined) pkg.durationDays = Number(durationDays);
    if (employeeLimit !== undefined) pkg.employeeLimit = Number(employeeLimit);
    if (maxFileSizeGB !== undefined) pkg.maxFileSizeGB = Number(maxFileSizeGB);
    if (badge !== undefined) pkg.badge = badge.trim();
    if (badgeClass !== undefined) pkg.badgeClass = badgeClass.trim();
    if (description !== undefined) pkg.description = description.trim();
    if (order !== undefined) pkg.order = Number(order);

    if (features !== undefined) {
      if (Array.isArray(features)) {
        pkg.features = features;
      } else if (typeof features === 'string') {
        pkg.features = features
          .split('\n')
          .map((f) => f.trim())
          .filter((f) => f.length > 0);
      }
    }

    if (isActive !== undefined) {
      pkg.isActive = isActive === 'true' || isActive === true || isActive === 'on';
    }

    await pkg.save();

    if (isApi) {
      return res.status(200).json({ success: true, message: 'Cập nhật gói thành công', data: pkg });
    }

    req.flash('success_msg', `Đã cập nhật thành công gói dịch vụ: "${pkg.name}"!`);
    return res.redirect('/payment/packages');
  } catch (error) {
    console.error('[Update Package Error]', error);
    req.flash('error_msg', 'Lỗi cập nhật gói: ' + error.message);
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 7. QUẢN TRỊ VIÊN: BẬT / TẮT TRẠNG THÁI GÓI
// ==========================================
exports.togglePackageStatus = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;

    let pkg = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      pkg = await Package.findById(id);
    }
    if (!pkg) {
      pkg = await Package.findOne({ packageKey: id });
    }

    if (!pkg) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy gói' });
      req.flash('error_msg', 'Không tìm thấy gói dịch vụ');
      return res.redirect('/payment/packages');
    }

    pkg.isActive = !pkg.isActive;
    await pkg.save();

    const statusText = pkg.isActive ? 'MỞ BÁN' : 'TẠM ẨN';

    if (isApi) {
      return res.status(200).json({ success: true, message: `Đã ${statusText} gói ${pkg.name}`, data: pkg });
    }

    req.flash('success_msg', `Đã ${statusText} gói "${pkg.name}" thành công!`);
    return res.redirect('/payment/packages');
  } catch (error) {
    console.error('[Toggle Package Error]', error);
    req.flash('error_msg', 'Lỗi xử lý: ' + error.message);
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 8. QUẢN TRỊ VIÊN: XÓA GÓI BẢN QUYỀN
// ==========================================
exports.deletePackage = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;

    let pkg = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      pkg = await Package.findByIdAndDelete(id);
    }
    if (!pkg) {
      pkg = await Package.findOneAndDelete({ packageKey: id });
    }

    if (!pkg) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy gói' });
      req.flash('error_msg', 'Không tìm thấy gói dịch vụ');
      return res.redirect('/payment/packages');
    }

    if (isApi) {
      return res.status(200).json({ success: true, message: `Đã xóa gói ${pkg.name}` });
    }

    req.flash('success_msg', `Đã xóa gói dịch vụ "${pkg.name}" khỏi hệ thống!`);
    return res.redirect('/payment/packages');
  } catch (error) {
    console.error('[Delete Package Error]', error);
    req.flash('error_msg', 'Lỗi khi xóa gói: ' + error.message);
    return res.redirect('/payment/packages');
  }
};

// ==========================================
// 9. QUẢN TRỊ VIÊN: THỐNG KÊ DOANH THU & THU NHẬP CỦA WEB
// ==========================================
exports.getRevenueStats = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');

    // 1. Tổng doanh thu toàn sàn từ trước tới nay
    const totalPayments = await Payment.find({ status: 'success' }).lean();
    const totalRevenue = totalPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const totalOrders = totalPayments.length;

    // 2. Doanh thu tháng hiện tại
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthPayments = totalPayments.filter((p) => new Date(p.createdAt) >= startOfMonth);
    const thisMonthRevenue = thisMonthPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    // 3. Phân bổ doanh thu theo từng gói bản quyền
    const packageRevenue = {};
    totalPayments.forEach((p) => {
      const key = p.packageType || 'other';
      if (!packageRevenue[key]) {
        packageRevenue[key] = { key, count: 0, revenue: 0 };
      }
      packageRevenue[key].count += 1;
      packageRevenue[key].revenue += p.amount || 0;
    });

    // 4. Doanh thu theo 6 tháng gần nhất (để vẽ biểu đồ)
    const monthlyStats = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`;
      const rev = totalPayments
        .filter((p) => new Date(p.createdAt) >= d && new Date(p.createdAt) < nextD)
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      monthlyStats.push({ label, revenue: rev });
    }

    // 5. Giao dịch gần nhất
    const recentTransactions = await Payment.find()
      .populate('userId', 'username email role companyCode')
      .populate('companyId', 'companyName companyCode')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    const stats = {
      totalRevenue,
      totalOrders,
      thisMonthRevenue,
      thisMonthOrders: thisMonthPayments.length,
      monthlyStats,
      packageRevenue: Object.values(packageRevenue),
      recentTransactions,
    };

    if (isApi) {
      return res.status(200).json({ success: true, stats });
    }

    res.render('payment/revenue', {
      title: 'Thống Kê Doanh Thu & Thu Nhập Của Web',
      stats,
    });
  } catch (error) {
    console.error('[Get Revenue Stats Error]', error);
    req.flash('error_msg', 'Không thể tải thống kê doanh thu: ' + error.message);
    res.redirect('/dashboard');
  }
};
