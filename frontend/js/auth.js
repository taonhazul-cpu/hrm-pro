// Quản lý nghiệp vụ Xác thực & Người dùng (Authentication)

// 1. Kiểm tra phiên làm việc khi vào Dashboard
async function checkAuth() {
  const token = getAuthToken();
  if (!token) {
    window.location.href = 'login.html';
    return;
  }

  try {
    const res = await apiRequest('/auth/me');
    if (res.success && res.data) {
      localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(res.data));
      renderUserInfo(res.data);
    }
  } catch (error) {
    console.error('Lỗi kiểm tra xác thực:', error);
  }
}

// 2. Hiển thị thông tin người dùng lên Header & Phân quyền UI
function renderUserInfo(user) {
  const userNameEls = document.querySelectorAll('.current-username');
  userNameEls.forEach(el => el.textContent = user.username);

  const vipBadgeEls = document.querySelectorAll('.vip-badge-container');
  vipBadgeEls.forEach(el => {
    let roleBadge = user.role === 'admin' 
      ? `<span class="badge bg-danger small me-1"><i class="bi bi-shield-lock-fill"></i> Admin</span>`
      : `<span class="badge bg-info text-dark small me-1"><i class="bi bi-person"></i> Khách Hàng</span>`;

    let vipBadge = user.vipStatus 
      ? `<span class="badge-vip-pill small"><i class="bi bi-star-fill me-1"></i>VIP</span>`
      : '';

    el.innerHTML = `${roleBadge}${vipBadge}`;
  });

  const avatarEls = document.querySelectorAll('.current-user-avatar');
  avatarEls.forEach(el => {
    if (user.avatar) {
      el.src = `${CONFIG.SERVER_URL}${user.avatar}`;
    }
  });

  // PHÂN QUYỀN UI: Admin và Tài Khoản VIP có quyền thấy danh sách user khác
  const isVip = user.role === 'vip' || (user.vipStatus === true && (!user.vipExpiresAt || new Date(user.vipExpiresAt) > new Date()));
  const canView = user.role === 'admin' || isVip;
  const menuCustomers = document.getElementById('menuCustomers');
  const searchInputGroup = document.getElementById('searchInput')?.closest('.input-group');

  if (!canView) {
    if (menuCustomers) menuCustomers.style.display = 'none';
    if (searchInputGroup) searchInputGroup.style.display = 'none';
    // Người dùng thường chưa VIP chuyển sang tab Hồ Sơ Của Tôi
    if (typeof switchTab === 'function') {
      switchTab('profile');
    }
  } else {
    if (menuCustomers) menuCustomers.style.display = 'flex';
    if (searchInputGroup) searchInputGroup.style.display = 'flex';
  }
}

// 3. Xử lý Đăng Nhập (Login)
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const btnSubmit = document.getElementById('btnLoginSubmit');

  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang xác thực...`;

  try {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (res.success) {
      setSession(res.token, res.user);
      Swal.fire({
        icon: 'success',
        title: 'Đăng nhập thành công!',
        text: `Chào mừng bạn trở lại, ${res.user.username}!`,
        timer: 1500,
        showConfirmButton: false,
      }).then(() => {
        window.location.href = 'index.html';
      });
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Đăng nhập thất bại',
      text: error.message || 'Email hoặc mật khẩu không chính xác!',
    });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="bi bi-box-arrow-in-right me-2"></i>Đăng Nhập`;
  }
}

// 4. Xử lý Đăng Ký (Register)
async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('regUsername').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirmPassword').value;
  const btnSubmit = document.getElementById('btnRegSubmit');

  if (password !== confirmPassword) {
    Swal.fire({
      icon: 'warning',
      title: 'Mật khẩu không khớp',
      text: 'Mật khẩu xác nhận phải trùng khớp với mật khẩu!',
    });
    return;
  }

  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang tạo tài khoản...`;

  try {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ registrationType: 'personal', username, email, password, confirmPassword }),
    });

    if (res.success) {
      const emailParam = encodeURIComponent(email);
      const tokenParam = encodeURIComponent(res.data?.verificationToken || '');
      const previewParam = encodeURIComponent(res.data?.previewUrl || '');

      // Chuyển ngay tới trang xác nhận email của SPA
      window.location.href = `check-email.html?email=${emailParam}&token=${tokenParam}&previewUrl=${previewParam}`;
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Đăng ký thất bại',
      text: error.message || 'Đã có lỗi xảy ra trong quá trình đăng ký!',
    });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="bi bi-person-plus-fill me-2"></i>Tạo Tài Khoản`;
  }
}

// 5. Xử lý Quên Mật Khẩu (Forgot Password)
async function handleForgotPassword(e) {
  e.preventDefault();
  const email = document.getElementById('forgotEmail').value.trim();
  const btnSubmit = document.getElementById('btnForgotSubmit');

  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang gửi yêu cầu...`;

  try {
    const res = await apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });

    if (res.success) {
      let linkHtml = '';
      if (res.data?.previewUrl) {
        linkHtml = `
          <div class="mt-3 p-3 bg-light rounded text-start">
            <small class="text-muted d-block mb-1">🔗 Link xem email khôi phục (Ethereal Email):</small>
            <a href="${res.data.previewUrl}" target="_blank" class="small text-break">${res.data.previewUrl}</a>
          </div>
        `;
      }

      Swal.fire({
        icon: 'success',
        title: 'Đã gửi hướng dẫn!',
        html: `Liên kết đặt lại mật khẩu đã được gửi tới email của bạn.${linkHtml}`,
        confirmButtonText: 'Đồng ý',
      });
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Không thể gửi email',
      text: error.message || 'Email không tồn tại trong hệ thống!',
    });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="bi bi-send-fill me-2"></i>Gửi Email Khôi Phục`;
  }
}

// 6. Xử lý Đặt Lại Mật Khẩu (Reset Password)
async function handleResetPassword(e) {
  e.preventDefault();
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('token');

  if (!token) {
    Swal.fire({
      icon: 'error',
      title: 'Thiếu mã xác thực',
      text: 'Liên kết không chứa mã token hợp lệ!',
    });
    return;
  }

  const password = document.getElementById('resetPassword').value;
  const confirmPassword = document.getElementById('resetConfirmPassword').value;
  const btnSubmit = document.getElementById('btnResetSubmit');

  if (password !== confirmPassword) {
    Swal.fire({
      icon: 'warning',
      title: 'Mật khẩu không khớp',
      text: 'Vui lòng xác nhận mật khẩu chính xác!',
    });
    return;
  }

  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang lưu...`;

  try {
    const res = await apiRequest(`/auth/reset-password/${token}`, {
      method: 'POST',
      body: JSON.stringify({ password, confirmPassword }),
    });

    if (res.success) {
      Swal.fire({
        icon: 'success',
        title: 'Thành công!',
        text: 'Mật khẩu đã được thay đổi. Vui lòng đăng nhập với mật khẩu mới.',
        confirmButtonText: 'Đăng nhập ngay',
      }).then(() => {
        window.location.href = 'login.html';
      });
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Thất bại',
      text: error.message || 'Mã khôi phục không hợp lệ hoặc đã hết hạn!',
    });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="bi bi-check-lg me-2"></i>Lưu Mật Khẩu Mới`;
  }
}

// 7. Đăng xuất
function logout() {
  Swal.fire({
    title: 'Xác nhận đăng xuất?',
    text: 'Bạn có chắc chắn muốn kết thúc phiên làm việc?',
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#4361ee',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Đăng xuất',
    cancelButtonText: 'Hủy',
  }).then((result) => {
    if (result.isConfirmed) {
      clearSession();
      window.location.href = 'login.html';
    }
  });
}

// Hàm đồng bộ cho nút đăng xuất trên giao diện
function handleLogout() {
  logout();
}
