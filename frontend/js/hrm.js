// ==========================================
// HRM SYSTEM FRONTEND SPA LOGIC (hrm.js)
// ==========================================

let allEmployees = [];
let allDepartments = [];
let currentTab = 'dashboard';

document.addEventListener('DOMContentLoaded', async () => {
  // Kiểm tra phiên đăng nhập
  await checkAuth();

  // Khởi chạy dữ liệu ban đầu
  await loadDashboard();
  await loadDepartments();
  await loadEmployees();

  // Đăng ký sự kiện chuyển tab
  setupTabEvents();

  // Đăng ký tìm kiếm nhân viên thời gian thực
  const searchInput = document.getElementById('hrmSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      filterEmployees(e.target.value);
    });
  }

  // Khởi tạo bảo mật phân quyền (HR không thể phân quyền Admin)
  setupRoleSecurityUI();
});

// Khởi tạo giao diện bảo mật phân quyền
function setupRoleSecurityUI() {
  const user = getCurrentUser();
  const isAdmin = user && user.role === 'admin';

  const addAdminOpt = document.querySelector('#addAccountRole .admin-role-option');
  if (addAdminOpt && !isAdmin) {
    addAdminOpt.remove();
  }
}

// Chuyển tab giao diện SPA
function switchHrmTab(tabName) {
  currentTab = tabName;
  document.querySelectorAll('.hrm-tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.hrm-nav-item').forEach(el => el.classList.remove('active'));

  const activeContent = document.getElementById(`tab-${tabName}`);
  const activeNav = document.getElementById(`nav-${tabName}`);

  if (activeContent) activeContent.style.display = 'block';
  if (activeNav) activeNav.classList.add('active');

  // Nạp dữ liệu tương ứng
  if (tabName === 'dashboard') loadDashboard();
  if (tabName === 'employees') loadEmployees();
  if (tabName === 'departments') loadDepartments();
  if (tabName === 'attendance') loadAttendance();
  if (tabName === 'leaves') loadLeaves();
  if (tabName === 'payroll') loadPayroll();
}

function setupTabEvents() {
  document.querySelectorAll('.hrm-nav-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const tab = btn.getAttribute('data-tab');
      if (tab) switchHrmTab(tab);
    });
  });
}

// 1. Nạp Dashboard
async function loadDashboard() {
  try {
    const res = await apiRequest('/dashboard');
    if (res.success) {
      const stats = res.stats;
      document.getElementById('statTotalEmp').textContent = stats.totalEmployees || 0;
      document.getElementById('statActiveEmp').textContent = `${stats.activeEmployees || 0} chính thức`;
      document.getElementById('statPresent').textContent = `${stats.presentToday || 0} / ${stats.totalEmployees || 0}`;
      document.getElementById('statAttRate').textContent = `${stats.attendanceRate || 0}% đi làm`;
      document.getElementById('statPendingLeave').textContent = stats.pendingLeaveCount || 0;
      document.getElementById('statPayroll').textContent = (stats.totalPayroll || 0).toLocaleString('vi-VN') + ' đ';

      // Render biểu đồ nếu có canvas
      renderDeptChart(res.deptChartData || []);
    }
  } catch (err) {
    console.error('Load dashboard error:', err);
  }
}

let deptChartInstance = null;
function renderDeptChart(data) {
  const canvas = document.getElementById('spaDeptChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  if (deptChartInstance) {
    deptChartInstance.destroy();
  }

  deptChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => d.name),
      datasets: [{
        data: data.map(d => d.count),
        backgroundColor: ['#4361ee', '#4cc9f0', '#2ec4b6', '#ff9f1c', '#7209b7', '#f72585'],
        borderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
}

// 2. Nạp Danh Sách Nhân Viên
async function loadEmployees() {
  const container = document.getElementById('employeeTableBody');
  if (!container) return;
  container.innerHTML = `<tr><td colspan="8" class="text-center py-4"><span class="spinner-border spinner-border-sm me-2"></span>Đang tải dữ liệu nhân sự...</td></tr>`;

  try {
    const res = await apiRequest('/employees?all=true');
    if (res.success) {
      allEmployees = res.data;
      renderEmployeeTable(allEmployees);
    }
  } catch (err) {
    container.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-4">Lỗi tải dữ liệu: ${err.message}</td></tr>`;
  }
}

function renderEmployeeTable(employees) {
  const container = document.getElementById('employeeTableBody');
  if (!container) return;

  if (employees.length === 0) {
    container.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-muted">Không tìm thấy nhân viên nào.</td></tr>`;
    return;
  }

  container.innerHTML = employees.map(emp => {
    let statusBadge = '<span class="badge bg-success">Chính Thức</span>';
    if (emp.status === 'probation') statusBadge = '<span class="badge bg-warning text-dark">Thử Việc</span>';
    if (emp.status === 'on_leave') statusBadge = '<span class="badge bg-info">Nghỉ Phép</span>';
    if (emp.status === 'resigned') statusBadge = '<span class="badge bg-danger">Đã Nghỉ</span>';

    const avatarHtml = emp.avatar
      ? `<img src="${emp.avatar}" class="rounded-circle me-2" style="width: 38px; height: 38px; object-fit: cover;">`
      : `<div class="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center me-2 fw-bold" style="width: 38px; height: 38px;">${emp.firstName.charAt(0)}</div>`;

    return `
      <tr>
        <td><span class="badge bg-light text-dark border font-monospace">${emp.employeeCode}</span></td>
        <td>
          <div class="d-flex align-items-center">
            ${avatarHtml}
            <div>
              <div class="fw-bold">${emp.lastName} ${emp.firstName}</div>
              <small class="text-muted">${emp.email}</small>
            </div>
          </div>
        </td>
        <td>${emp.tel}</td>
        <td><span class="badge bg-primary bg-opacity-10 text-primary">${emp.department}</span></td>
        <td>${emp.position}</td>
        <td class="fw-bold text-success">${(emp.baseSalary || 0).toLocaleString('vi-VN')} đ</td>
        <td>${statusBadge}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-info" onclick="showEmployeeDetail('${emp._id}')" title="Xem chi tiết"><i class="bi bi-eye"></i></button>
          <button class="btn btn-sm btn-outline-primary ms-1" onclick="openEditEmployeeModal('${emp._id}')" title="Chỉnh sửa"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger ms-1" onclick="deleteEmployee('${emp._id}', '${emp.lastName} ${emp.firstName}')" title="Xóa"><i class="bi bi-trash"></i></button>
        </td>
      </tr>
    `;
  }).join('');
}

function filterEmployees(term) {
  if (!term.trim()) {
    renderEmployeeTable(allEmployees);
    return;
  }
  const clean = term.toLowerCase().trim();
  const filtered = allEmployees.filter(e => 
    e.employeeCode.toLowerCase().includes(clean) ||
    `${e.lastName} ${e.firstName}`.toLowerCase().includes(clean) ||
    e.email.toLowerCase().includes(clean) ||
    e.tel.includes(clean) ||
    e.department.toLowerCase().includes(clean) ||
    e.position.toLowerCase().includes(clean)
  );
  renderEmployeeTable(filtered);
}

// 3. Thêm Nhân Viên Mới qua Modal
async function handleCreateEmployeeModal(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);

  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/employees`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${getAuthToken()}`,
      },
      body: formData,
    });
    const data = await res.json();

    if (data.success) {
      Swal.fire({
        icon: 'success',
        title: 'Thành công!',
        text: `Đã thêm nhân viên ${data.data.lastName} ${data.data.firstName} (Mã: ${data.data.employeeCode})`,
      });
      const modal = bootstrap.Modal.getInstance(document.getElementById('spaAddEmpModal'));
      if (modal) modal.hide();
      form.reset();
      await loadEmployees();
      await loadDashboard();
    } else {
      Swal.fire({ icon: 'error', title: 'Lỗi', text: data.message });
    }
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Lỗi kết nối', text: err.message });
  }
}

// 4. Nạp Danh Sách Phòng Ban
async function loadDepartments() {
  const container = document.getElementById('deptCardsContainer');
  const selectBox = document.getElementById('spaEmpDeptSelect');
  if (!container) return;

  try {
    const res = await apiRequest('/departments');
    if (res.success) {
      allDepartments = res.data;

      // Cập nhật thẻ hiển thị
      container.innerHTML = allDepartments.map(d => `
        <div class="col-md-4 mb-3">
          <div class="card h-100 shadow-sm border-0 p-3">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <span class="badge bg-primary">${d.deptCode}</span>
              <span class="badge bg-light text-dark border">${d.employeeCount || 0} nhân sự</span>
            </div>
            <h5 class="fw-bold mb-1">${d.deptName}</h5>
            <p class="text-muted small mb-2">${d.description || 'Chưa có mô tả'}</p>
            <div class="small text-muted"><i class="bi bi-person-badge me-1"></i>Trưởng phòng: <strong>${d.managerName || 'Chưa bổ nhiệm'}</strong></div>
          </div>
        </div>
      `).join('');

      // Cập nhật select box trong modal thêm và sửa nhân viên
      if (selectBox) {
        selectBox.innerHTML = allDepartments.map(d => `<option value="${d.deptName}">${d.deptName}</option>`).join('');
      }
      const editSelectBox = document.getElementById('editEmpDeptSelect');
      if (editSelectBox) {
        editSelectBox.innerHTML = allDepartments.map(d => `<option value="${d.deptName}">${d.deptName}</option>`).join('');
      }
    }
  } catch (err) {
    console.error('Load depts error:', err);
  }
}

// 5. Nạp Chấm Công & Điểm Danh
async function loadAttendance() {
  const container = document.getElementById('attendanceTableBody');
  const selectBox = document.getElementById('checkInEmpSelect');
  if (!container) return;

  container.innerHTML = `<tr><td colspan="7" class="text-center py-3"><span class="spinner-border spinner-border-sm me-2"></span>Đang tải bảng công...</td></tr>`;

  try {
    const res = await apiRequest('/attendance');
    if (res.success) {
      const records = res.data;
      if (records.length === 0) {
        container.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted">Chưa có ai điểm danh hôm nay.</td></tr>`;
      } else {
        container.innerHTML = records.map(item => `
          <tr>
            <td><span class="badge bg-light text-dark border font-monospace">${item.employeeCode}</span></td>
            <td class="fw-bold">${item.employeeName}</td>
            <td>${item.department}</td>
            <td><span class="badge bg-success bg-opacity-10 text-success">${new Date(item.checkIn).toLocaleTimeString('vi-VN')}</span></td>
            <td>${item.checkOut ? `<span class="badge bg-primary bg-opacity-10 text-primary">${new Date(item.checkOut).toLocaleTimeString('vi-VN')}</span>` : '<span class="badge bg-light text-muted">Đang làm việc</span>'}</td>
            <td><strong>${item.workHours || 8}</strong> giờ</td>
            <td>${item.status === 'on_time' ? '<span class="badge bg-success">Đúng Giờ</span>' : '<span class="badge bg-danger">Đi Muộn</span>'}</td>
          </tr>
        `).join('');
      }

      // Nạp dropdown nhân viên cho modal check-in
      if (selectBox && allEmployees.length > 0) {
        selectBox.innerHTML = allEmployees.map(e => `<option value="${e._id}">${e.employeeCode} - ${e.lastName} ${e.firstName}</option>`).join('');
      }
    }
  } catch (err) {
    container.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-3">Lỗi: ${err.message}</td></tr>`;
  }
}

// 6. Thực hiện Check-in nhanh
async function handleQuickCheckIn(e) {
  e.preventDefault();
  const employeeId = document.getElementById('checkInEmpSelect').value;
  const note = document.getElementById('checkInNote').value;

  try {
    const res = await apiRequest('/attendance/checkin', {
      method: 'POST',
      body: JSON.stringify({ employeeId, note }),
    });

    if (res.success) {
      Swal.fire({ icon: 'success', title: 'Check-in thành công!', text: res.message });
      const modal = bootstrap.Modal.getInstance(document.getElementById('spaCheckInModal'));
      if (modal) modal.hide();
      await loadAttendance();
      await loadDashboard();
    } else {
      Swal.fire({ icon: 'warning', title: 'Thông báo', text: res.message });
    }
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: err.message });
  }
}

// 7. Nạp Đơn Nghỉ Phép
async function loadLeaves() {
  const container = document.getElementById('leavesTableBody');
  const selectBox = document.getElementById('leaveEmpSelect');
  if (!container) return;

  container.innerHTML = `<tr><td colspan="7" class="text-center py-3"><span class="spinner-border spinner-border-sm me-2"></span>Đang tải đơn nghỉ phép...</td></tr>`;

  try {
    const res = await apiRequest('/leaves');
    if (res.success) {
      const leaves = res.data;
      if (leaves.length === 0) {
        container.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted">Không có đơn xin nghỉ phép nào.</td></tr>`;
      } else {
        container.innerHTML = leaves.map(l => {
          let statusBadge = '<span class="badge bg-warning text-dark">Chờ Duyệt</span>';
          if (l.status === 'approved') statusBadge = '<span class="badge bg-success">Đã Duyệt</span>';
          if (l.status === 'rejected') statusBadge = '<span class="badge bg-danger">Từ Chối</span>';

          const actionBtns = l.status === 'pending' ? `
            <button class="btn btn-sm btn-success py-0 px-2" onclick="approveLeave('${l._id}', 'approved')"><i class="bi bi-check-lg"></i> Duyệt</button>
            <button class="btn btn-sm btn-outline-danger py-0 px-2 ms-1" onclick="approveLeave('${l._id}', 'rejected')"><i class="bi bi-x-lg"></i></button>
          ` : '<span class="text-muted small">Đã xử lý</span>';

          return `
            <tr>
              <td><strong>${l.employeeName}</strong> (${l.employeeCode})</td>
              <td>${l.department}</td>
              <td><span class="badge bg-info bg-opacity-10 text-info">${l.leaveType}</span></td>
              <td>${new Date(l.startDate).toLocaleDateString('vi-VN')} - ${new Date(l.endDate).toLocaleDateString('vi-VN')}</td>
              <td><strong>${l.totalDays}</strong> ngày</td>
              <td><small class="text-muted">${l.reason}</small></td>
              <td>${statusBadge}</td>
              <td class="text-end">${actionBtns}</td>
            </tr>
          `;
        }).join('');
      }

      if (selectBox && allEmployees.length > 0) {
        selectBox.innerHTML = allEmployees.map(e => `<option value="${e._id}">${e.employeeCode} - ${e.lastName} ${e.firstName}</option>`).join('');
      }
    }
  } catch (err) {
    container.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-3">Lỗi: ${err.message}</td></tr>`;
  }
}

async function approveLeave(id, status) {
  try {
    const res = await apiRequest(`/leaves/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    if (res.success) {
      Swal.fire({ icon: 'success', title: 'Thành công', text: res.message, timer: 1500, showConfirmButton: false });
      await loadLeaves();
      await loadDashboard();
    }
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: err.message });
  }
}

// 8. Nạp Bảng Lương & Tự Động Tính Lương
async function loadPayroll() {
  const container = document.getElementById('payrollTableBody');
  if (!container) return;

  container.innerHTML = `<tr><td colspan="8" class="text-center py-3"><span class="spinner-border spinner-border-sm me-2"></span>Đang tải bảng lương...</td></tr>`;

  try {
    const res = await apiRequest('/payroll');
    if (res.success) {
      const payrolls = res.data;
      if (payrolls.length === 0) {
        container.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-muted">Chưa có bảng lương tháng này. Hãy bấm "Tự Động Tính Lương".</td></tr>`;
      } else {
        container.innerHTML = payrolls.map(p => `
          <tr>
            <td><span class="badge bg-light text-dark border font-monospace">${p.employeeCode}</span></td>
            <td class="fw-bold">${p.employeeName}</td>
            <td>${p.department}</td>
            <td>${p.baseSalary.toLocaleString('vi-VN')} đ</td>
            <td><strong>${p.actualDays}</strong> / ${p.standardDays} ngày</td>
            <td class="text-success">+${p.allowance.toLocaleString('vi-VN')} đ</td>
            <td class="fw-bold text-primary fs-6">${p.netSalary.toLocaleString('vi-VN')} đ</td>
            <td>${p.status === 'paid' ? '<span class="badge bg-success">Đã Chi Trả</span>' : '<span class="badge bg-warning text-dark">Bản Nháp</span>'}</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    container.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-3">Lỗi: ${err.message}</td></tr>`;
  }
}

async function autoCalculatePayroll() {
  try {
    Swal.fire({ title: 'Đang tính toán...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const res = await apiRequest('/payroll/generate', { method: 'POST' });
    if (res.success) {
      Swal.fire({ icon: 'success', title: 'Thành công!', text: res.message });
      await loadPayroll();
      await loadDashboard();
    }
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: err.message });
  }
}

// Xóa nhân viên
async function deleteEmployee(id, name) {
  const result = await Swal.fire({
    title: 'Xác nhận xóa?',
    text: `Bạn có chắc chắn muốn xóa nhân viên ${name} khỏi hệ thống?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#d33',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Đồng ý xóa',
    cancelButtonText: 'Hủy',
  });

  if (result.isConfirmed) {
    try {
      const res = await apiRequest(`/employees/${id}`, { method: 'DELETE' });
      if (res.success) {
        Swal.fire({ icon: 'success', title: 'Đã xóa!', text: res.message, timer: 1500, showConfirmButton: false });
        await loadEmployees();
        await loadDashboard();
      }
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Lỗi', text: err.message });
    }
  }
}

// Xem chi tiết nhân viên
function showEmployeeDetail(id) {
  const emp = allEmployees.find(e => e._id === id);
  if (!emp) return;

  Swal.fire({
    title: `<span class="fw-bold text-primary">${emp.lastName} ${emp.firstName}</span>`,
    html: `
      <div class="text-start p-2 small">
        <div class="text-center mb-3">
          ${emp.avatar ? `<img src="${emp.avatar}" style="width: 80px; height: 80px; border-radius: 50%; object-fit: cover;">` : `<div class="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold fs-3" style="width: 80px; height: 80px;">${emp.firstName.charAt(0)}</div>`}
          <div class="mt-2"><span class="badge bg-light text-dark border font-monospace">${emp.employeeCode}</span></div>
        </div>
        <div class="row g-2">
          <div class="col-6"><strong>Phòng ban:</strong> ${emp.department}</div>
          <div class="col-6"><strong>Chức vụ:</strong> ${emp.position}</div>
          <div class="col-6"><strong>Email:</strong> ${emp.email}</div>
          <div class="col-6"><strong>Điện thoại:</strong> ${emp.tel}</div>
          <div class="col-6"><strong>Giới tính:</strong> ${emp.gender}</div>
          <div class="col-6"><strong>Hợp đồng:</strong> ${emp.contractType}</div>
          <div class="col-6"><strong>Lương cơ bản:</strong> <span class="text-success fw-bold">${(emp.baseSalary || 0).toLocaleString('vi-VN')} đ</span></div>
          <div class="col-6"><strong>Phụ cấp:</strong> ${(emp.allowance || 0).toLocaleString('vi-VN')} đ</div>
          <div class="col-12 mt-2"><strong>Địa chỉ:</strong> ${emp.address || 'Chưa cập nhật'}</div>
        </div>
      </div>
    `,
    confirmButtonText: 'Đóng',
  });
}

// Mở modal chỉnh sửa nhân viên
function openEditEmployeeModal(id) {
  const emp = allEmployees.find(e => e._id === id);
  if (!emp) return;

  document.getElementById('editEmpId').value = emp._id;
  document.getElementById('editEmpCode').value = emp.employeeCode;
  document.getElementById('editLastName').value = emp.lastName;
  document.getElementById('editFirstName').value = emp.firstName;
  document.getElementById('editEmail').value = emp.email;
  document.getElementById('editTel').value = emp.tel;
  document.getElementById('editPosition').value = emp.position || '';
  document.getElementById('editStatus').value = emp.status || 'active';
  document.getElementById('editBaseSalary').value = emp.baseSalary || 10000000;
  document.getElementById('editAllowance').value = emp.allowance || 1500000;
  document.getElementById('editAddress').value = emp.address || '';
  document.getElementById('editBankAccount').value = emp.bankAccount || '';
  document.getElementById('editBankName').value = emp.bankName || 'Vietcombank';
  if (document.getElementById('editPassword')) {
    document.getElementById('editPassword').value = '';
  }

  const deptSelect = document.getElementById('editEmpDeptSelect');
  if (deptSelect && emp.department) {
    deptSelect.value = emp.department;
  }

  // Bảo mật phân quyền vai trò trên Modal Edit
  const user = getCurrentUser();
  const isAdmin = user && user.role === 'admin';
  const editRoleSelect = document.getElementById('editAccountRole');
  const editRoleNotice = document.getElementById('editRoleNotice');
  const editPasswordInput = document.getElementById('editPassword');

  const curRole = emp.account?.role || emp.role || 'employee';
  const isTargetAdmin = (curRole === 'admin');

  if (editRoleSelect) {
    const editAdminOpt = editRoleSelect.querySelector('.admin-role-option');
    if (!isAdmin) {
      if (isTargetAdmin) {
        if (editAdminOpt) editAdminOpt.selected = true;
        editRoleSelect.disabled = true;
        if (editPasswordInput) {
          editPasswordInput.disabled = true;
          editPasswordInput.placeholder = 'Chỉ Admin mới có quyền đổi mật khẩu Admin';
        }
        if (editRoleNotice) {
          editRoleNotice.innerHTML = '<span class="text-danger"><i class="bi bi-shield-lock-fill me-1"></i>Tài khoản Admin: HR không có quyền can thiệp quyền hạn hoặc mật khẩu.</span>';
        }
      } else {
        if (editAdminOpt) editAdminOpt.style.display = 'none';
        editRoleSelect.disabled = false;
        if (editPasswordInput) {
          editPasswordInput.disabled = false;
          editPasswordInput.placeholder = 'Để trống nếu giữ nguyên';
        }
        if (editRoleNotice) {
          editRoleNotice.textContent = 'Phân quyền đăng nhập theo các cấp độ.';
        }
        editRoleSelect.value = curRole;
      }
    } else {
      if (editAdminOpt) editAdminOpt.style.display = '';
      editRoleSelect.disabled = false;
      if (editPasswordInput) {
        editPasswordInput.disabled = false;
        editPasswordInput.placeholder = 'Để trống nếu giữ nguyên';
      }
      if (editRoleNotice) {
        editRoleNotice.textContent = 'Phân quyền đăng nhập theo 3 cấp độ menu.';
      }
      editRoleSelect.value = curRole;
    }
  }

  const modal = new bootstrap.Modal(document.getElementById('spaEditEmpModal'));
  modal.show();
}

// Xử lý gửi cập nhật nhân viên từ modal SPA
async function handleUpdateEmployee(e) {
  e.preventDefault();
  const form = e.target;
  const id = document.getElementById('editEmpId').value;
  const formData = new FormData(form);

  // Chuyển FormData sang JSON object
  const bodyObj = {};
  formData.forEach((value, key) => {
    bodyObj[key] = value;
  });

  try {
    const res = await apiRequest(`/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(bodyObj),
    });

    if (res.success) {
      Swal.fire({
        icon: 'success',
        title: 'Thành công!',
        text: `Đã cập nhật hồ sơ nhân viên ${res.data.lastName} ${res.data.firstName}`,
        timer: 1500,
        showConfirmButton: false,
      });

      const modalEl = document.getElementById('spaEditEmpModal');
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();

      await loadEmployees();
      await loadDashboard();
    } else {
      Swal.fire({ icon: 'error', title: 'Lỗi', text: res.message });
    }
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'Lỗi kết nối', text: err.message });
  }
}
