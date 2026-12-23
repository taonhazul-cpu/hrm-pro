require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const Department = require('./models/Department');
const Employee = require('./models/Employee');
const Company = require('./models/Company');
const Attendance = require('./models/Attendance');
const LeaveRequest = require('./models/LeaveRequest');
const Payroll = require('./models/Payroll');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hrm_employee_db';

async function seedData() {
  try {
    console.log('[Seed HRM] Đang kết nối tới MongoDB:', MONGODB_URI);
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Đã kết nối MongoDB thành công!');

    // 1. Tạo tài khoản Admin & Nhân viên (để pre('save') tự hash mật khẩu)
    await User.deleteMany({ email: { $in: ['admin@gmail.com', 'nhanvien@gmail.com', 'huyen@gmail.com', 'nha@gmail.com', 'hr@gmail.com', 'nv1@gmail.com', 'nv2@gmail.com'] } });

    // Tài khoản Admin theo yêu cầu
    const nhaAdmin = await User.create({
      username: 'nha_admin',
      email: 'nha@gmail.com',
      password: '123123',
      role: 'admin',
      fullName: 'Nguyễn Tấn Nhã',
      isVerified: true,
      vipStatus: true,
    });

    const adminUser = await User.create({
      username: 'admin',
      email: 'admin@gmail.com',
      password: '123456',
      role: 'admin',
      isVerified: true,
      vipStatus: true,
    });

    // Tài khoản HR & Nhân viên theo yêu cầu
    const hrUser = await User.create({
      username: 'hr_huyen',
      email: 'hr@gmail.com',
      password: '123123',
      role: 'hr',
      fullName: 'Huỳnh Thị Nhật Huyền',
      isVerified: true,
      vipStatus: true,
    });

    const nv1User = await User.create({
      username: 'nhanvien1',
      email: 'nv1@gmail.com',
      password: '123123',
      role: 'employee',
      fullName: 'Nguyễn Minh Quân',
      isVerified: true,
    });

    const nv2User = await User.create({
      username: 'nhanvien2',
      email: 'nv2@gmail.com',
      password: '123123',
      role: 'employee',
      fullName: 'Phạm Hải Yến',
      isVerified: true,
    });

    const staffUser = await User.create({
      username: 'nhanvien',
      email: 'nhanvien@gmail.com',
      password: '123456',
      role: 'employee',
      isVerified: true,
    });

    const huyenUser = await User.create({
      username: 'huyen_huynh',
      email: 'huyen@gmail.com',
      password: '123456',
      role: 'hr',
      isVerified: true,
    });

    console.log('✅ Đã tạo tài khoản Admin: nha@gmail.com / 123123');
    console.log('✅ Đã tạo tài khoản HR: hr@gmail.com / 123123');
    console.log('✅ Đã tạo tài khoản Nhân viên 1: nv1@gmail.com / 123123');
    console.log('✅ Đã tạo tài khoản Nhân viên 2: nv2@gmail.com / 123123');

    // 1.1 Tạo các Doanh nghiệp & Tổ chức đăng ký SaaS (Multi-Tenant)
    await Company.deleteMany({});
    const sampleCompanies = await Company.insertMany([
      {
        companyCode: 'FPT-CORP',
        companyName: 'Tập Đoàn Công Nghệ FPT',
        taxCode: '0101234567',
        email: 'contact@fpt.com.vn',
        phone: '024.7300.7300',
        address: 'Tòa nhà FPT, Phố Duy Tân, Cầu Giấy, Hà Nội',
        plan: 'enterprise',
        employeeLimit: 500,
        adminEmail: 'admin@gmail.com',
        adminUserId: adminUser._id,
        status: 'active',
      },
      {
        companyCode: 'VNG-GROUP',
        companyName: 'Công Ty Cổ Phần VNG',
        taxCode: '0309876543',
        email: 'hr@vng.com.vn',
        phone: '028.3962.3888',
        address: 'Khu chế xuất Tân Thuận, Quận 7, TP.HCM',
        plan: 'professional',
        employeeLimit: 100,
        adminEmail: 'huyen@gmail.com',
        adminUserId: huyenUser._id,
        status: 'active',
      },
      {
        companyCode: 'VINTECH',
        companyName: 'Công Ty CP Giải Pháp Công Nghệ VinTech',
        taxCode: '0105556667',
        email: 'info@vintech.vn',
        phone: '024.3974.9999',
        address: 'Khu đô thị Vinhomes Riverside, Long Biên, Hà Nội',
        plan: 'starter',
        employeeLimit: 30,
        adminEmail: 'nhanvien@gmail.com',
        adminUserId: staffUser._id,
        status: 'active',
      },
    ]);
    console.log('✅ Đã khởi tạo 3 Doanh nghiệp SaaS mẫu (FPT-CORP, VNG-GROUP, VINTECH)');

    // 2. Tạo 5 Phòng ban
    await Department.deleteMany({});
    const departments = await Department.insertMany([
      {
        deptCode: 'PB_IT',
        deptName: 'Phòng Kỹ Thuật (IT)',
        description: 'Phát triển phần mềm, vận hành hạ tầng đám mây và an toàn thông tin.',
        managerName: 'Nguyễn Minh Quân',
        budget: 500000000,
        location: 'Tầng 4 - Khu Công Nghệ',
        color: 'primary',
      },
      {
        deptCode: 'PB_HR',
        deptName: 'Phòng Nhân Sự',
        description: 'Tuyển dụng, đào tạo, chế độ phúc lợi và văn hóa doanh nghiệp.',
        managerName: 'Trần Thị Mai Lan',
        budget: 200000000,
        location: 'Tầng 2 - Khối Văn Phòng',
        color: 'success',
      },
      {
        deptCode: 'PB_ACC',
        deptName: 'Phòng Kế Toán & Tài Chính',
        description: 'Quản trị dòng tiền, hạch toán tiền lương, thuế và ngân sách.',
        managerName: 'Lê Hoàng Long',
        budget: 150000000,
        location: 'Tầng 2 - Phòng 204',
        color: 'warning',
      },
      {
        deptCode: 'PB_MKT',
        deptName: 'Phòng Marketing',
        description: 'Xây dựng thương hiệu, chiến dịch truyền thông và sự kiện số.',
        managerName: 'Phạm Hải Yến',
        budget: 350000000,
        location: 'Tầng 3 - Creative Space',
        color: 'info',
      },
      {
        deptCode: 'PB_SALES',
        deptName: 'Phòng Kinh Doanh',
        description: 'Tư vấn giải pháp, đàm phán hợp đồng và phát triển khách hàng.',
        managerName: 'Vũ Quốc Toàn',
        budget: 400000000,
        location: 'Tầng 1 - Sảnh Tiếp Khách',
        color: 'danger',
      },
    ]);
    console.log(`✅ Đã tạo ${departments.length} phòng ban.`);

    // 3. Tạo 10 Nhân viên mẫu
    await Employee.deleteMany({});
    const employeeData = [
      {
        employeeCode: 'NV-001',
        lastName: 'Nguyễn Minh',
        firstName: 'Quân',
        gender: 'Nam',
        tel: '0901234561',
        email: 'quan.nguyen@company.com',
        address: 'Quận 1, TP. Hồ Chí Minh',
        department: 'Phòng Kỹ Thuật (IT)',
        position: 'Trưởng Phòng IT',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 28000000,
        allowance: 2500000,
        bankName: 'Vietcombank',
        bankAccount: '1029384751',
      },
      {
        employeeCode: 'NV-002',
        lastName: 'Trần Thị Mai',
        firstName: 'Lan',
        gender: 'Nữ',
        tel: '0901234562',
        email: 'lan.tran@company.com',
        address: 'Quận Bình Thạnh, TP. Hồ Chí Minh',
        department: 'Phòng Nhân Sự',
        position: 'Trưởng Phòng HR',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 22000000,
        allowance: 2000000,
        bankName: 'Techcombank',
        bankAccount: '1903847562',
      },
      {
        employeeCode: 'NV-003',
        lastName: 'Lê Hoàng',
        firstName: 'Long',
        gender: 'Nam',
        tel: '0901234563',
        email: 'long.le@company.com',
        address: 'Quận 3, TP. Hồ Chí Minh',
        department: 'Phòng Kế Toán & Tài Chính',
        position: 'Kế Toán Trưởng',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 24000000,
        allowance: 2000000,
        bankName: 'MB Bank',
        bankAccount: '0983746251',
      },
      {
        employeeCode: 'NV-004',
        lastName: 'Phạm Hải',
        firstName: 'Yến',
        gender: 'Nữ',
        tel: '0901234564',
        email: 'yen.pham@company.com',
        address: 'Quận 7, TP. Hồ Chí Minh',
        department: 'Phòng Marketing',
        position: 'Trưởng Phòng Marketing',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 20000000,
        allowance: 1800000,
        bankName: 'VietinBank',
        bankAccount: '1078492018',
      },
      {
        employeeCode: 'NV-005',
        lastName: 'Vũ Quốc',
        firstName: 'Toàn',
        gender: 'Nam',
        tel: '0901234565',
        email: 'toan.vu@company.com',
        address: 'Quận Tân Bình, TP. Hồ Chí Minh',
        department: 'Phòng Kinh Doanh',
        position: 'Trưởng Phòng Kinh Doanh',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 21000000,
        allowance: 2000000,
        bankName: 'ACB',
        bankAccount: '2093847561',
      },
      {
        employeeCode: 'NV-006',
        lastName: 'Nguyễn Tấn',
        firstName: 'Nhã',
        gender: 'Nam',
        tel: '0901234566',
        email: 'nha.nguyen@company.com',
        address: 'Quận 10, TP. Hồ Chí Minh',
        department: 'Phòng Kỹ Thuật (IT)',
        position: 'Senior Back-End Developer',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 20000000,
        allowance: 1500000,
        bankName: 'Vietcombank',
        bankAccount: '10501250002',
      },
      {
        employeeCode: 'NV-007',
        lastName: 'Huỳnh Thị Nhật',
        firstName: 'Huyền',
        gender: 'Nữ',
        tel: '0901234567',
        email: 'huyen.huynh@company.com',
        address: 'Quận Phú Nhuận, TP. Hồ Chí Minh',
        department: 'Phòng Kỹ Thuật (IT)',
        position: 'Senior UI/UX & Frontend Engineer',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 19500000,
        allowance: 1500000,
        bankName: 'Vietcombank',
        bankAccount: '10501250420',
      },
      {
        employeeCode: 'NV-008',
        lastName: 'Đặng Đình',
        firstName: 'Khoa',
        gender: 'Nam',
        tel: '0901234568',
        email: 'khoa.dang@company.com',
        address: 'Quận Gò Vấp, TP. Hồ Chí Minh',
        department: 'Phòng Marketing',
        position: 'Content Creator & SEO Specialist',
        contractType: 'Hợp đồng 1 năm',
        status: 'active',
        baseSalary: 13000000,
        allowance: 1200000,
        bankName: 'VPBank',
        bankAccount: '8392019482',
      },
      {
        employeeCode: 'NV-009',
        lastName: 'Lý Gia',
        firstName: 'Hân',
        gender: 'Nữ',
        tel: '0901234569',
        email: 'han.ly@company.com',
        address: 'Quận Thủ Đức, TP. Hồ Chí Minh',
        department: 'Phòng Nhân Sự',
        position: 'Chuyên Viên Tuyển Dụng',
        contractType: 'Thử việc',
        status: 'probation',
        baseSalary: 10000000,
        allowance: 1000000,
        bankName: 'TPBank',
        bankAccount: '9302847192',
      },
      {
        employeeCode: 'NV-010',
        lastName: 'Bùi Tuấn',
        firstName: 'Kiệt',
        gender: 'Nam',
        tel: '0901234570',
        email: 'kiet.bui@company.com',
        address: 'Quận 5, TP. Hồ Chí Minh',
        department: 'Phòng Kinh Doanh',
        position: 'Chuyên Viên Kinh Doanh B2B',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 14000000,
        allowance: 1500000,
        bankName: 'Techcombank',
        bankAccount: '1904839201',
      },
    ];

    const employees = await Employee.insertMany(employeeData);
    console.log(`✅ Đã tạo ${employees.length} nhân viên thực tế.`);

    // 3.1. Liên kết tài khoản User với Hồ sơ Nhân sự
    await Employee.findByIdAndUpdate(employees[0]._id, { userId: adminUser._id, email: 'admin@gmail.com' });
    await User.findByIdAndUpdate(adminUser._id, { employeeId: employees[0]._id });

    await Employee.findByIdAndUpdate(employees[5]._id, { userId: staffUser._id, email: 'nhanvien@gmail.com' });
    await User.findByIdAndUpdate(staffUser._id, { employeeId: employees[5]._id });

    await Employee.findByIdAndUpdate(employees[6]._id, { userId: huyenUser._id, email: 'huyen@gmail.com' });
    await User.findByIdAndUpdate(huyenUser._id, { employeeId: employees[6]._id });

    console.log('✅ Đã liên kết tài khoản đăng nhập với hồ sơ nhân sự thành công!');

    // 4. Tạo dữ liệu Chấm công hôm nay
    await Attendance.deleteMany({});
    const today = new Date().toISOString().split('T')[0];

    const attendanceRecords = employees
      .filter((emp, idx) => idx !== 5) // Để nhân viên NV-006 (nhanvien@gmail.com) chưa điểm danh hôm nay để thử nghiệm nút Check-in
      .map((emp, idx) => {
        const isLate = idx === 3 || idx === 7; // Một vài nhân viên đi muộn mẫu
        const checkInHour = isLate ? 8 : 7;
        const checkInMin = isLate ? 45 : Math.floor(Math.random() * 25) + 30;

        const checkInTime = new Date();
        checkInTime.setHours(checkInHour, checkInMin, 0);

        const checkOutTime = new Date();
        checkOutTime.setHours(17, 30, 0);

        // Với nhân viên NV-007 (huyen@gmail.com), đã Check-in nhưng chưa Check-out để thử nghiệm nút Check-out
        const isHuyen = emp.employeeCode === 'NV-007';

        return {
          employeeId: emp._id,
          employeeCode: emp.employeeCode,
          employeeName: `${emp.lastName} ${emp.firstName}`,
          department: emp.department,
          date: today,
          checkIn: checkInTime,
          checkOut: isHuyen ? undefined : (idx % 2 === 0 ? checkOutTime : undefined),
          workHours: isHuyen ? 0 : (idx % 2 === 0 ? 8.5 : 8),
          status: isLate ? 'late' : 'on_time',
          note: isLate ? 'Đi muộn sau 08:30 AM' : 'Đúng giờ',
        };
      });

    await Attendance.insertMany(attendanceRecords);
    console.log(`✅ Đã tạo ${attendanceRecords.length} lượt điểm danh hôm nay.`);

    // 5. Tạo dữ liệu Nghỉ phép mẫu
    await LeaveRequest.deleteMany({});
    const sampleLeaves = [
      {
        employeeId: employees[8]._id,
        employeeCode: employees[8].employeeCode,
        employeeName: `${employees[8].lastName} ${employees[8].firstName}`,
        department: employees[8].department,
        leaveType: 'Nghỉ phép năm',
        startDate: new Date('2026-10-25'),
        endDate: new Date('2026-10-26'),
        totalDays: 2,
        reason: 'Có việc gia đình ở quê cần giải quyết.',
        status: 'pending',
      },
      {
        employeeId: employees[7]._id,
        employeeCode: employees[7].employeeCode,
        employeeName: `${employees[7].lastName} ${employees[7].firstName}`,
        department: employees[7].department,
        leaveType: 'Làm việc từ xa (WFH)',
        startDate: new Date('2026-10-23'),
        endDate: new Date('2026-10-23'),
        totalDays: 1,
        reason: 'Chờ giao nhận thiết bị kỹ thuật tại nhà.',
        status: 'approved',
        approverNote: 'Đã phê duyệt WFH',
      },
    ];
    await LeaveRequest.insertMany(sampleLeaves);
    console.log(`✅ Đã tạo ${sampleLeaves.length} đơn nghỉ phép mẫu.`);

    // 6. Tạo Bảng lương tháng hiện tại
    await Payroll.deleteMany({});
    const currentMonth = new Date().toISOString().slice(0, 7);
    const payrollRecords = employees.map((emp) => {
      const standardDays = 22;
      const actualDays = 22;
      const baseSalary = emp.baseSalary;
      const allowance = emp.allowance;
      const insuranceDeduction = Math.round(baseSalary * 0.105);
      const netSalary = baseSalary + allowance - insuranceDeduction;

      return {
        employeeId: emp._id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.lastName} ${emp.firstName}`,
        department: emp.department,
        month: currentMonth,
        baseSalary,
        standardDays,
        actualDays,
        allowance,
        insuranceDeduction,
        netSalary,
        status: 'approved',
      };
    });
    await Payroll.insertMany(payrollRecords);
    console.log(`✅ Đã tạo ${payrollRecords.length} phiếu lương tháng ${currentMonth}.`);

    console.log('\n🎉 KHỞI TẠO DỮ LIỆU HRM THÀNH CÔNG RỰC RỠ!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Lỗi seed HRM:', error);
    process.exit(1);
  }
}

seedData();
