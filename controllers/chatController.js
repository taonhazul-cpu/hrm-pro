const fs = require('fs');
const ChatMessage = require('../models/ChatMessage');
const User = require('../models/User');
const Company = require('../models/Company');
const Employee = require('../models/Employee');
const Payment = require('../models/Payment');

/**
 * Helper: Tính hạn mức dung lượng tệp tin gửi qua Chat (GB)
 * - Lớn nhất: 10 GB (Admin hoặc Doanh nghiệp dùng Gói Toàn Diện 1 Năm / Enterprise)
 * - Trung bình: 5 GB (Doanh nghiệp dùng Gói Tăng Trưởng 6 Tháng / Professional)
 * - Bé nhất: 1 GB (Doanh nghiệp dùng Gói Khởi Nghiệp 1 Tháng / Starter / Dùng thử)
 * - Nhân viên được thừa hưởng hạn mức tương ứng theo gói của Doanh nghiệp mình làm việc.
 */
async function getUserMaxFileSizeGB(user) {
  if (!user) return 1;

  // 1. Quản trị viên Web: Quyền tối đa 10 GB
  if (user.role === 'admin') {
    return 10;
  }

  // 2. Tra cứu Công ty của Quản lý HR hoặc Nhân viên
  let comp = null;
  if (user.companyId) {
    comp = await Company.findById(user.companyId).lean();
  }
  if (!comp && user.companyCode) {
    comp = await Company.findOne({ companyCode: user.companyCode }).lean();
  }
  if (!comp && (user.role === 'hr' || user.role === 'manager')) {
    comp = await Company.findOne({
      $or: [
        { adminEmail: user.email.toLowerCase() },
        { adminUserId: user._id },
        { companyCode: user.companyCode },
      ],
    }).lean();
  }
  // Tra cứu qua liên kết hồ sơ nhân viên nếu User chưa trực tiếp lưu companyId
  if (!comp) {
    let myEmp = null;
    if (user.employeeId) {
      myEmp = await Employee.findById(user.employeeId).lean();
    }
    if (!myEmp) {
      myEmp = await Employee.findOne({
        $or: [{ userId: user._id }, { email: user.email.toLowerCase() }],
      }).lean();
    }
    if (myEmp) {
      if (myEmp.companyId) comp = await Company.findById(myEmp.companyId).lean();
      if (!comp && myEmp.companyCode) comp = await Company.findOne({ companyCode: myEmp.companyCode }).lean();
    }
  }

  // 3. Nếu tìm thấy doanh nghiệp, xác định hạn mức theo gói
  if (comp) {
    if (comp.maxFileSizeGB && comp.maxFileSizeGB >= 1) {
      return comp.maxFileSizeGB;
    }
    if (comp.plan === 'enterprise') return 10;
    if (comp.plan === 'professional') return 5;
    return 1;
  }

  // 4. Nếu có thanh toán bản quyền thành công gần nhất
  const lastPayment = await Payment.findOne({
    userId: user._id,
    status: 'success',
  })
    .sort({ createdAt: -1 })
    .lean();

  if (lastPayment) {
    if (lastPayment.packageType === 'vip_1_year') return 10;
    if (lastPayment.packageType === 'vip_6_months') return 5;
    return 1;
  }

  // Mặc định gói tối thiểu: 1 GB
  return 1;
}

exports.getUserMaxFileSizeGB = getUserMaxFileSizeGB;

/**
 * Hiển thị trang giao diện Chat nội bộ đa vai trò:
 * 1. Nhân viên: Chat với Quản lý HR & Chat với Đồng nghiệp cùng phòng
 * 2. Quản lý HR: Chat với các Nhân viên trong cty & Chat với Admin Web
 * 3. Super Admin: Chat với các Quản lý công ty
 */
exports.getChatPage = async (req, res) => {
  try {
    const currentUser = req.user;
    let rawPartners = [];
    let activePartner = null;

    // ==========================================
    // TRƯỜNG HỢP 1: WEB SUPER ADMIN
    // Admin thì có thể chat với HR của từng công ty
    // ==========================================
    if (currentUser.role === 'admin') {
      const managers = await User.find({ role: { $in: ['hr', 'manager'] } })
        .populate('companyId')
        .populate('employeeId')
        .select('-password')
        .lean();

      rawPartners = await Promise.all(
        managers.map(async (m) => {
          let comp = m.companyId;
          if (!comp && (m.companyCode || m.email)) {
            comp = await Company.findOne({
              $or: [
                { companyCode: m.companyCode },
                { adminEmail: m.email },
                { adminUserId: m._id },
              ],
            }).lean();
          }

          const compName = comp?.companyName || m.companyCode || 'Doanh Nghiệp Đăng Ký';
          const compCode = comp?.companyCode || m.companyCode || 'SME';

          return {
            ...m,
            companyId: comp,
            companyName: compName,
            companyCode: compCode,
            category: 'manager',
            categoryLabel: `Quản Lý HR - ${compName}`,
            partnerRoleBadge: `HR Đại Diện [${compCode}]`,
            partnerRoleClass: 'bg-primary text-white fw-bold',
            departmentBadge: compName,
            departmentCode: compCode,
          };
        })
      );
    }

    // ==========================================
    // TRƯỜNG HỢP 2: QUẢN LÝ NHÂN SỰ (HR / MANAGER)
    // HR là chat được với tất cả nhân viên của cty và admin quản lý web
    // ==========================================
    else if (currentUser.role === 'hr' || currentUser.role === 'manager') {
      // 1. Admin Quản Lý Web
      const admins = await User.find({ role: 'admin' })
        .select('-password')
        .lean();

      const adminPartners = admins.map((a) => ({
        ...a,
        category: 'admin',
        categoryLabel: 'Admin Web Quản Trị Hệ Thống',
        partnerRoleBadge: 'Admin Web Quản Trị',
        partnerRoleClass: 'bg-warning text-dark fw-bold',
        departmentBadge: 'Hỗ Trợ Nền Tảng Web',
        departmentCode: 'ADMIN',
        companyName: 'Ban Quản Trị Sàn',
      }));

      // 2. Tất cả nhân viên của công ty (kèm kí hiệu phòng ban)
      let company = null;
      if (currentUser.companyId || currentUser.companyCode) {
        company = await Company.findOne(
          currentUser.companyId ? { _id: currentUser.companyId } : { companyCode: currentUser.companyCode }
        ).lean();
      }
      if (!company && currentUser.email) {
        company = await Company.findOne({ adminEmail: currentUser.email }).lean();
      }

      const compId = company?._id || currentUser.companyId;
      const compCode = company?.companyCode || currentUser.companyCode;

      const empFilterConditions = [];
      if (compId) empFilterConditions.push({ companyId: compId });
      if (compCode) empFilterConditions.push({ companyCode: compCode });

      const allEmps = await Employee.find(
        empFilterConditions.length > 0 ? { $or: empFilterConditions } : {}
      ).lean();

      const empEmails = allEmps.map((e) => e.email.toLowerCase().trim());
      const empUserIds = allEmps.map((e) => e.userId).filter(Boolean);

      const userQueryConditions = [
        ...(empFilterConditions.length > 0 ? empFilterConditions : []),
        ...(empEmails.length > 0 ? [{ email: { $in: empEmails } }] : []),
        ...(empUserIds.length > 0 ? [{ _id: { $in: empUserIds } }] : []),
      ];

      const employeesInCompany = await User.find({
        role: 'employee',
        _id: { $ne: currentUser._id },
        ...(userQueryConditions.length > 0 ? { $or: userQueryConditions } : {}),
      })
        .populate('companyId')
        .populate('employeeId')
        .select('-password')
        .lean();

      const employeePartners = employeesInCompany.map((e) => {
        const empDoc = e.employeeId || allEmps.find((x) => x.email.toLowerCase() === e.email.toLowerCase());
        const dept = empDoc?.department || 'Chưa phân phòng';
        const position = empDoc?.position || 'Nhân Viên';
        const empCode = empDoc?.employeeCode || 'NV';

        return {
          ...e,
          employeeId: empDoc,
          category: 'employee',
          categoryLabel: `Nhân Viên Cty [${dept}]`,
          partnerRoleBadge: position,
          partnerRoleClass: 'bg-light text-dark border',
          departmentBadge: dept,
          departmentCode: empCode,
          companyName: company?.companyName || 'Công ty',
        };
      });

      rawPartners = [...adminPartners, ...employeePartners];
    }

    // ==========================================
    // TRƯỜNG HỢP 3: NHÂN VIÊN (EMPLOYEE)
    // Nhân viên là chat được với HR và nhân viên trong công ty đó, có kí hiệu phòng ban của mỗi nhân viên
    // ==========================================
    else {
      // Xác định công ty & phòng ban của nhân viên này
      let myEmp = null;
      if (currentUser.employeeId) {
        myEmp = await Employee.findById(currentUser.employeeId).lean();
      }
      if (!myEmp) {
        myEmp = await Employee.findOne({
          $or: [{ userId: currentUser._id }, { email: currentUser.email.toLowerCase() }],
        }).lean();
      }

      const compId = myEmp?.companyId || currentUser.companyId;
      const compCode = myEmp?.companyCode || currentUser.companyCode;

      let company = null;
      if (compId || compCode) {
        company = await Company.findOne(
          compId ? { _id: compId } : { companyCode: compCode }
        ).lean();
      }

      // 1. Quản lý HR của công ty đó
      const hrConditions = [];
      if (company?._id) hrConditions.push({ companyId: company._id }, { _id: company.adminUserId }, { email: company.adminEmail });
      if (company?.companyCode) hrConditions.push({ companyCode: company.companyCode });
      if (compId) hrConditions.push({ companyId: compId });
      if (compCode) hrConditions.push({ companyCode: compCode });

      let hrManagers = await User.find({
        role: { $in: ['hr', 'manager'] },
        ...(hrConditions.length > 0 ? { $or: hrConditions } : {}),
      })
        .populate('companyId')
        .populate('employeeId')
        .select('-password')
        .lean();

      // Fallback nếu chưa gán HR công ty
      if (hrManagers.length === 0) {
        hrManagers = await User.find({ role: { $in: ['hr', 'manager', 'admin'] } })
          .limit(2)
          .select('-password')
          .lean();
      }

      const hrPartners = hrManagers.map((h) => ({
        ...h,
        category: 'hr',
        categoryLabel: `Quản Lý HR - ${company?.companyName || 'Công Ty'}`,
        partnerRoleBadge: 'Quản Lý HR Cty',
        partnerRoleClass: 'bg-primary text-white fw-bold',
        departmentBadge: 'Phòng Quản Trị & Nhân Sự (HR)',
        departmentCode: 'HR',
        companyName: company?.companyName || 'Công Ty',
      }));

      // 2. Tất cả nhân viên trong công ty đó (kèm kí hiệu phòng ban của mỗi nhân viên)
      const empQueryConditions = [];
      if (company?._id) empQueryConditions.push({ companyId: company._id });
      if (company?.companyCode) empQueryConditions.push({ companyCode: company.companyCode });
      if (compId) empQueryConditions.push({ companyId: compId });
      if (compCode) empQueryConditions.push({ companyCode: compCode });

      const allCompanyEmployees = await Employee.find({
        email: { $ne: currentUser.email.toLowerCase() },
        ...(empQueryConditions.length > 0 ? { $or: empQueryConditions } : {}),
      }).lean();

      const otherEmpEmails = allCompanyEmployees.map((e) => e.email.toLowerCase().trim());
      const otherEmpUserIds = allCompanyEmployees.map((e) => e.userId).filter(Boolean);

      const userConditions = [
        ...(empQueryConditions.length > 0 ? empQueryConditions : []),
        ...(otherEmpEmails.length > 0 ? [{ email: { $in: otherEmpEmails } }] : []),
        ...(otherEmpUserIds.length > 0 ? [{ _id: { $in: otherEmpUserIds } }] : []),
      ];

      const colleagueUsers = await User.find({
        role: 'employee',
        _id: { $ne: currentUser._id },
        ...(userConditions.length > 0 ? { $or: userConditions } : {}),
      })
        .populate('employeeId')
        .select('-password')
        .lean();

      const employeePartners = colleagueUsers.map((c) => {
        const empDoc = c.employeeId || allCompanyEmployees.find((e) => e.email.toLowerCase() === c.email.toLowerCase());
        const dept = empDoc?.department || 'Chưa phân phòng';
        const position = empDoc?.position || 'Nhân Viên';
        const empCode = empDoc?.employeeCode || 'NV';
        const isSameDept = myEmp && empDoc && myEmp.department === empDoc.department;

        return {
          ...c,
          employeeId: empDoc,
          category: 'employee',
          categoryLabel: `Nhân Viên Cty [${dept}]`,
          partnerRoleBadge: isSameDept ? `Cùng Phòng: ${position}` : position,
          partnerRoleClass: isSameDept ? 'bg-success-subtle text-success border border-success-subtle fw-semibold' : 'bg-light text-dark border',
          departmentBadge: dept,
          departmentCode: empCode,
          isSameDept,
          companyName: company?.companyName || 'Công Ty',
        };
      });

      rawPartners = [...hrPartners, ...employeePartners];
    }

    // Đếm số tin nhắn chưa đọc & lấy tin nhắn cuối cùng cho từng đối tác
    const partners = await Promise.all(
      rawPartners.map(async (p) => {
        const unreadCount = await ChatMessage.countDocuments({
          sender: p._id,
          recipient: currentUser._id,
          isRead: false,
        });

        const lastMsg = await ChatMessage.findOne({
          $or: [
            { sender: currentUser._id, recipient: p._id },
            { sender: p._id, recipient: currentUser._id },
          ],
        })
          .sort({ createdAt: -1 })
          .lean();

        const now = Date.now();
        const isOnline = Boolean(
          p.isOnline &&
          p.lastActiveAt &&
          (now - new Date(p.lastActiveAt).getTime() < 5 * 60 * 1000)
        );

        return {
          ...p,
          isOnline,
          unreadCount,
          lastMessage: lastMsg ? lastMsg.message : null,
          lastMessageTime: lastMsg ? lastMsg.createdAt : null,
        };
      })
    );

    // Sắp xếp: đối tác có tin nhắn mới nhất lên trước
    partners.sort((a, b) => {
      if (!a.lastMessageTime) return 1;
      if (!b.lastMessageTime) return -1;
      return new Date(b.lastMessageTime) - new Date(a.lastMessageTime);
    });

    // Chuẩn hóa bộ lọc tab
    let currentTab = (req.query.role || req.query.tab || 'all').toLowerCase();
    if (currentTab === 'employees' || currentTab === 'employee') currentTab = 'employee';
    if (currentTab === 'colleagues' || currentTab === 'colleague' || currentTab === 'team') currentTab = 'colleague';
    if (currentTab === 'managers' || currentTab === 'manager') currentTab = 'manager';

    // Lựa chọn active partner
    const selectedId = req.query.with;
    if (selectedId) {
      activePartner = partners.find((p) => p._id.toString() === selectedId);
    }
    // Hoặc chọn theo tab filter
    if (!activePartner && currentTab && currentTab !== 'all') {
      activePartner = partners.find((p) => p.category === currentTab);
    }
    if (!activePartner && partners.length > 0) {
      activePartner = partners[0];
    }

    // TỰ ĐỘNG ĐÁNH DẤU ĐÃ ĐỌC NGAY KHI MỞ TRANG CHO ĐỐI TÁC ĐANG CHAT
    if (activePartner) {
      await ChatMessage.updateMany(
        {
          sender: activePartner._id,
          recipient: currentUser._id,
          isRead: false,
        },
        { isRead: true }
      );

      // Đặt số tin nhắn chưa đọc của đối tác này về 0 ngay trên giao diện danh sách
      activePartner.unreadCount = 0;
      const foundInList = partners.find((p) => p._id.toString() === activePartner._id.toString());
      if (foundInList) {
        foundInList.unreadCount = 0;
        activePartner.isOnline = foundInList.isOnline;
      } else {
        const now = Date.now();
        activePartner.isOnline = Boolean(
          activePartner.isOnline &&
          activePartner.lastActiveAt &&
          (now - new Date(activePartner.lastActiveAt).getTime() < 5 * 60 * 1000)
        );
      }
    }

    let chatTitle = 'Hộp Thoại Trao Đổi Nội Bộ';
    if (currentUser.role === 'admin') chatTitle = 'Hộp Thoại Quản Lý & Admin Web';
    else if (currentUser.role === 'hr' || currentUser.role === 'manager') chatTitle = 'Kênh Trao Đổi Nhân Viên & Admin Web';
    else chatTitle = 'Kênh Chat HR & Đồng Nghiệp Cùng Phòng';

    // Xác định hạn mức dung lượng gửi file theo gói bản quyền
    const userMaxFileSizeGB = await getUserMaxFileSizeGB(currentUser);

    res.render('chat/index', {
      title: chatTitle,
      currentUser,
      partners,
      activePartner,
      currentTab,
      userMaxFileSizeGB,
    });
  } catch (error) {
    console.error('Lỗi khi tải trang Chat:', error);
    req.flash('error_msg', 'Không thể mở hộp thoại chat lúc này');
    res.redirect('/portal');
  }
};

/**
 * Lấy lịch sử hội thoại giữa người dùng hiện tại và một đối tác
 */
exports.getMessages = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { partnerId } = req.params;

    if (!partnerId) {
      return res.status(400).json({ success: false, message: 'Thiếu mã đối tác trò chuyện' });
    }

    const messages = await ChatMessage.find({
      $or: [
        { sender: currentUserId, recipient: partnerId },
        { sender: partnerId, recipient: currentUserId },
      ],
    })
      .sort({ createdAt: 1 })
      .populate('sender', 'username fullName email role')
      .populate('recipient', 'username fullName email role')
      .lean();

    // Đánh dấu đã đọc các tin nhắn gửi đến tôi
    await ChatMessage.updateMany(
      {
        sender: partnerId,
        recipient: currentUserId,
        isRead: false,
      },
      { isRead: true }
    );

    // Lấy trạng thái hoạt động trực tuyến (Online / Offline) của đối tác
    const partnerUser = await User.findById(partnerId).select('isOnline lastActiveAt').lean();
    let partnerOnline = false;
    if (partnerUser) {
      const now = Date.now();
      partnerOnline = Boolean(
        partnerUser.isOnline &&
        partnerUser.lastActiveAt &&
        (now - new Date(partnerUser.lastActiveAt).getTime() < 5 * 60 * 1000)
      );
    }

    res.json({
      success: true,
      data: messages,
      partnerOnline,
    });
  } catch (error) {
    console.error('Lỗi khi lấy tin nhắn:', error);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ khi lấy tin nhắn' });
  }
};

/**
 * API Lấy hạn mức dung lượng tệp tin của người dùng hiện tại
 */
exports.getFileQuota = async (req, res) => {
  try {
    const maxGB = await getUserMaxFileSizeGB(req.user);
    res.json({
      success: true,
      maxFileSizeGB: maxGB,
      maxFileSizeBytes: maxGB * 1024 * 1024 * 1024,
      role: req.user.role,
    });
  } catch (error) {
    console.error('Lỗi khi lấy hạn mức gửi file:', error);
    res.status(500).json({ success: false, maxFileSizeGB: 1, maxFileSizeBytes: 1024 * 1024 * 1024 });
  }
};

/**
 * Gửi tin nhắn mới (hỗ trợ văn bản và tệp tin đính kèm từ máy)
 */
exports.sendMessage = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { recipientId, message } = req.body;
    const uploadedFile = req.file;

    if (!recipientId) {
      if (uploadedFile && fs.existsSync(uploadedFile.path)) {
        try { fs.unlinkSync(uploadedFile.path); } catch (e) {}
      }
      return res.status(400).json({ success: false, message: 'Vui lòng chọn người nhận tin nhắn' });
    }

    if ((!message || !message.trim()) && !uploadedFile) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tin nhắn hoặc chọn tệp tin đính kèm' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      if (uploadedFile && fs.existsSync(uploadedFile.path)) {
        try { fs.unlinkSync(uploadedFile.path); } catch (e) {}
      }
      return res.status(404).json({ success: false, message: 'Người nhận không tồn tại trên hệ thống' });
    }

    let fileUrl = '';
    let fileName = '';
    let fileSize = 0;
    let fileType = '';

    if (uploadedFile) {
      // 1. Kiểm tra hạn mức gói của người gửi (1GB, 5GB, 10GB)
      const maxGB = await getUserMaxFileSizeGB(req.user);
      const maxBytes = maxGB * 1024 * 1024 * 1024;

      if (uploadedFile.size > maxBytes) {
        if (fs.existsSync(uploadedFile.path)) {
          try { fs.unlinkSync(uploadedFile.path); } catch (e) {}
        }
        const uploadedSizeFormatted = (uploadedFile.size / (1024 * 1024 * 1024)).toFixed(2);
        return res.status(400).json({
          success: false,
          message: `Dung lượng tệp (${uploadedSizeFormatted} GB) vượt quá hạn mức tối đa của gói hiện tại (${maxGB} GB). Vui lòng nâng cấp gói bản quyền để gửi tệp lên đến 5GB / 10GB!`,
        });
      }

      fileUrl = `/uploads/chat/${uploadedFile.filename}`;
      // Giải mã ký tự UTF-8 cho tên file tiếng Việt
      try {
        fileName = Buffer.from(uploadedFile.originalname, 'latin1').toString('utf8');
      } catch (err) {
        fileName = uploadedFile.originalname;
      }
      fileSize = uploadedFile.size;
      fileType = uploadedFile.mimetype || 'application/octet-stream';
    }

    const newMsg = await ChatMessage.create({
      sender: currentUserId,
      recipient: recipientId,
      message: message ? message.trim() : (fileName ? `[Tệp đính kèm: ${fileName}]` : ''),
      fileUrl,
      fileName,
      fileSize,
      fileType,
      companyId: req.user.companyId || null,
    });

    const populatedMsg = await ChatMessage.findById(newMsg._id)
      .populate('sender', 'username fullName email role')
      .populate('recipient', 'username fullName email role')
      .lean();

    res.status(201).json({
      success: true,
      message: 'Gửi tin nhắn thành công',
      data: populatedMsg,
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }
    console.error('Lỗi khi gửi tin nhắn:', error);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ khi gửi tin nhắn: ' + error.message });
  }
};



/**
 * Lấy tổng số lượng tin nhắn chưa đọc
 */
exports.getUnreadCount = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const count = await ChatMessage.countDocuments({
      recipient: currentUserId,
      isRead: false,
    });

    res.json({ success: true, count });
  } catch (error) {
    console.error('Lỗi khi đếm tin nhắn chưa đọc:', error);
    res.status(500).json({ success: false, count: 0 });
  }
};
