// Quản lý nghiệp vụ Khách hàng / Người dùng (Customer CRUD)

let currentPage = 1;
let totalPages = 1;
let canEditCustomers = false;
let currentSearchTerm = '';

// 1. Tải danh sách khách hàng theo phân trang và bộ lọc tìm kiếm
async function loadCustomers(page = 1, search = currentSearchTerm) {
  const tableBody = document.getElementById('customerTableBody');
  if (!tableBody) return;

  currentSearchTerm = (typeof search === 'string') ? search.trim() : '';

  // Đồng bộ ô tìm kiếm & nút xóa tìm kiếm
  const searchInput = document.getElementById('searchInput');
  const btnClearSearch = document.getElementById('btnClearSearch');
  const searchFilterBadge = document.getElementById('searchFilterBadge');
  const searchFilterKeyword = document.getElementById('searchFilterKeyword');

  if (searchInput && searchInput.value !== currentSearchTerm) {
    searchInput.value = currentSearchTerm;
  }
  if (btnClearSearch) {
    btnClearSearch.style.display = currentSearchTerm ? 'inline-block' : 'none';
  }
  if (searchFilterBadge && searchFilterKeyword) {
    if (currentSearchTerm) {
      searchFilterKeyword.textContent = currentSearchTerm;
      searchFilterBadge.style.setProperty('display', 'flex', 'important');
    } else {
      searchFilterBadge.style.setProperty('display', 'none', 'important');
    }
  }

  tableBody.innerHTML = `
    <tr>
      <td colspan="7" class="text-center py-5">
        <div class="spinner-border text-primary" role="status"></div>
        <div class="text-muted mt-2 small">${currentSearchTerm ? 'Đang tìm kiếm khách hàng...' : 'Đang tải dữ liệu khách hàng...'}</div>
      </td>
    </tr>
  `;

  try {
    const url = currentSearchTerm
      ? `/customers?page=${page}&search=${encodeURIComponent(currentSearchTerm)}`
      : `/customers?page=${page}`;

    const res = await apiRequest(url);
    if (res.success) {
      currentPage = res.pagination.current;
      totalPages = res.pagination.pages;
      canEditCustomers = res.canEdit === true;
      document.getElementById('totalCustomerCount').textContent = res.pagination.total;

      const addBtn = document.getElementById('btnAddCustomerTrigger');
      const vipNotice = document.getElementById('vipViewNotice');
      if (addBtn && vipNotice) {
        if (canEditCustomers) {
          addBtn.style.display = 'inline-block';
          vipNotice.style.display = 'none';
        } else {
          addBtn.style.display = 'none';
          vipNotice.style.display = 'inline-block';
        }
      }

      renderCustomerTable(res.data);
      renderPagination(res.pagination);
    }
  } catch (error) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-4 text-danger">
          <i class="bi bi-exclamation-circle fs-3 d-block mb-2"></i>
          Không thể tải danh sách: ${error.message}
        </td>
      </tr>
    `;
  }
}

// 2. Render danh sách khách hàng ra bảng
function renderCustomerTable(customers) {
  const tableBody = document.getElementById('customerTableBody');
  if (!customers || customers.length === 0) {
    if (currentSearchTerm) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-5 text-muted">
            <i class="bi bi-search fs-1 d-block mb-2 text-secondary opacity-50"></i>
            <p class="mb-2">Không tìm thấy người dùng nào phù hợp với từ khóa "<strong>${currentSearchTerm}</strong>".</p>
            <button class="btn btn-sm btn-outline-primary" onclick="clearSearch()">
              <i class="bi bi-arrow-left me-1"></i> Xem tất cả người dùng
            </button>
          </td>
        </tr>
      `;
    } else {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-5 text-muted">
            <i class="bi bi-inbox fs-1 d-block mb-2 text-secondary opacity-50"></i>
            Chưa có hồ sơ người dùng nào.
          </td>
        </tr>
      `;
    }
    return;
  }

  tableBody.innerHTML = customers.map(c => {
    const avatarHtml = c.avatar 
      ? `<img src="${CONFIG.SERVER_URL}${c.avatar}" alt="${c.firstName}" class="avatar-circle">`
      : `<div class="avatar-initials">${(c.lastName.charAt(0) + c.firstName.charAt(0)).toUpperCase()}</div>`;

    const dateStr = new Date(c.createdAt).toLocaleDateString('vi-VN');

    // Phân quyền tài khoản
    const r = (c.userId && c.userId.role) ? c.userId.role : 'user';
    const isVipAcc = c.userId && (c.userId.role === 'vip' || c.userId.vipStatus === true);
    let roleBadge = `<span class="badge bg-secondary shadow-sm"><i class="bi bi-person me-1"></i> Khách hàng</span>`;
    if (r === 'admin') {
      roleBadge = `<span class="badge bg-danger shadow-sm"><i class="bi bi-shield-lock-fill me-1"></i> Admin</span>`;
    } else if (isVipAcc) {
      roleBadge = `<span class="badge bg-warning text-dark shadow-sm"><i class="bi bi-gem me-1"></i> VIP</span>`;
    }

    const actionsHtml = canEditCustomers ? `
      <div class="btn-group">
        <button class="btn btn-sm btn-outline-info" onclick="viewCustomer('${c._id}')" title="Xem chi tiết">
          <i class="bi bi-eye"></i>
        </button>
        <button class="btn btn-sm btn-outline-warning" onclick="openEditModal('${c._id}')" title="Chỉnh sửa & Phân quyền">
          <i class="bi bi-pencil-square"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteCustomer('${c._id}', '${c.lastName} ${c.firstName}')" title="Xóa">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    ` : `
      <button class="btn btn-sm btn-outline-info" onclick="viewCustomer('${c._id}')" title="Xem chi tiết">
        <i class="bi bi-eye me-1"></i> Xem
      </button>
    `;

    return `
      <tr>
        <td style="width: 70px;">${avatarHtml}</td>
        <td>
          <div class="fw-bold text-dark">${c.lastName} ${c.firstName}</div>
          <small class="text-muted">${c.details ? c.details.substring(0, 30) + '...' : 'Không có ghi chú'}</small>
        </td>
        <td><a href="tel:${c.tel}" class="text-decoration-none text-secondary"><i class="bi bi-telephone text-primary me-1"></i>${c.tel}</a></td>
        <td><a href="mailto:${c.email}" class="text-decoration-none text-secondary"><i class="bi bi-envelope text-info me-1"></i>${c.email}</a></td>
        <td>${roleBadge}</td>
        <td><small class="text-muted">${dateStr}</small></td>
        <td class="text-end">${actionsHtml}</td>
      </tr>
    `;
  }).join('');
}

// 3. Phân trang
function renderPagination(pagination) {
  const container = document.getElementById('paginationContainer');
  if (!container) return;

  if (pagination.pages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = `<ul class="pagination justify-content-center mb-0">`;
  html += `<li class="page-item ${pagination.current === 1 ? 'disabled' : ''}">
    <a class="page-link" href="#" onclick="loadCustomers(${pagination.current - 1}, currentSearchTerm); return false;">Trước</a>
  </li>`;

  for (let i = 1; i <= pagination.pages; i++) {
    html += `<li class="page-item ${pagination.current === i ? 'active' : ''}">
      <a class="page-link" href="#" onclick="loadCustomers(${i}, currentSearchTerm); return false;">${i}</a>
    </li>`;
  }

  html += `<li class="page-item ${pagination.current === pagination.pages ? 'disabled' : ''}">
    <a class="page-link" href="#" onclick="loadCustomers(${pagination.current + 1}, currentSearchTerm); return false;">Sau</a>
  </li>`;
  html += `</ul>`;

  container.innerHTML = html;
}

// 4. Tìm kiếm khách hàng (Search)
function searchCustomers() {
  const searchInput = document.getElementById('searchInput');
  const searchTerm = searchInput ? searchInput.value.trim() : '';
  closeSpaSearchDropdown();
  loadCustomers(1, searchTerm);
}

// Xóa tìm kiếm và quay lại danh sách toàn bộ
function clearSearch() {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.value = '';
  closeSpaSearchDropdown();
  loadCustomers(1, '');
}

// Đóng menu gợi ý tìm kiếm SPA
function closeSpaSearchDropdown() {
  const dropdown = document.getElementById('spaSearchSuggestions');
  if (dropdown) {
    dropdown.style.display = 'none';
    dropdown.innerHTML = '';
  }
}

// Khởi tạo tính năng gợi ý tìm kiếm trực tiếp cho giao diện SPA
function initSpaSearchAutocomplete() {
  const searchInput = document.getElementById('searchInput');
  const dropdown = document.getElementById('spaSearchSuggestions');
  if (!searchInput || !dropdown) return;

  let debounceTimer = null;
  let selectedIndex = -1;
  let currentResults = [];

  const highlightMatch = (text, query) => {
    if (!query || !text) return text || '';
    try {
      const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(${safeQuery})`, 'gi');
      return text.replace(regex, '<span class="search-suggestion-highlight">$1</span>');
    } catch {
      return text;
    }
  };

  const renderSuggestions = (customers, query) => {
    if (!customers || customers.length === 0) {
      dropdown.innerHTML = `
        <div class="p-3 text-center text-muted small">
          <i class="bi bi-search me-1 text-secondary"></i>
          Không tìm thấy người dùng nào phù hợp với "<strong>${escapeHtml(query)}</strong>"
        </div>
      `;
      dropdown.style.display = 'block';
      return;
    }

    currentResults = customers;
    selectedIndex = -1;

    let html = customers.slice(0, 6).map((c, idx) => {
      const fullName = `${c.lastName} ${c.firstName}`;
      const highlightedName = highlightMatch(fullName, query);
      const highlightedTel = highlightMatch(c.tel || '', query);
      const highlightedEmail = highlightMatch(c.email || '', query);

      const r = (c.userId && c.userId.role) ? c.userId.role : 'user';
      const isVip = c.userId && (c.userId.role === 'vip' || c.userId.vipStatus === true);
      let badgeHtml = '<span class="badge bg-secondary">Khách hàng</span>';
      if (r === 'admin') badgeHtml = '<span class="badge bg-danger"><i class="bi bi-shield-lock-fill me-1"></i>Admin</span>';
      else if (isVip) badgeHtml = '<span class="badge bg-warning text-dark"><i class="bi bi-gem me-1"></i>VIP</span>';

      const avatarHtml = c.avatar 
        ? `<img src="${CONFIG.SERVER_URL}${c.avatar}" alt="${c.firstName}" class="search-suggestion-avatar">`
        : `<div class="search-suggestion-initials">${((c.lastName ? c.lastName.charAt(0) : '') + (c.firstName ? c.firstName.charAt(0) : '')).toUpperCase() || 'U'}</div>`;

      return `
        <div class="search-suggestion-item" data-index="${idx}" data-id="${c._id}">
          ${avatarHtml}
          <div class="search-suggestion-info">
            <div class="search-suggestion-name">${highlightedName}</div>
            <div class="search-suggestion-sub">
              <i class="bi bi-telephone me-1 text-primary"></i>${highlightedTel} &bull; <i class="bi bi-envelope me-1 text-info"></i>${highlightedEmail}
            </div>
          </div>
          <div class="search-suggestion-badge">${badgeHtml}</div>
        </div>
      `;
    }).join('');

    html += `
      <div class="search-suggestion-footer" data-action="filter-table">
        <i class="bi bi-filter-circle me-1"></i> Lọc trên bảng (${customers.length} kết quả) cho "<strong>${escapeHtml(query)}</strong>" &rarr;
      </div>
    `;

    dropdown.innerHTML = html;
    dropdown.style.display = 'block';

    dropdown.querySelectorAll('.search-suggestion-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.getAttribute('data-id');
        closeSpaSearchDropdown();
        if (id) viewCustomer(id);
      });
    });

    const footer = dropdown.querySelector('.search-suggestion-footer');
    if (footer) {
      footer.addEventListener('click', () => {
        closeSpaSearchDropdown();
        searchCustomers();
      });
    }
  };

  searchInput.addEventListener('input', function () {
    const query = this.value.trim();
    clearTimeout(debounceTimer);

    const btnClearSearch = document.getElementById('btnClearSearch');
    if (btnClearSearch) {
      btnClearSearch.style.display = query ? 'inline-block' : 'none';
    }

    if (!query) {
      closeSpaSearchDropdown();
      return;
    }

    dropdown.innerHTML = `
      <div class="p-3 text-center text-muted small">
        <span class="spinner-border spinner-border-sm me-2 text-primary" role="status"></span> Đang tìm kiếm gợi ý...
      </div>
    `;
    dropdown.style.display = 'block';

    debounceTimer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/customers/search?searchTerm=${encodeURIComponent(query)}`);
        if (res && res.success) {
          renderSuggestions(res.data, query);
        }
      } catch (err) {
        console.error('[SPA Autocomplete Error]', err);
      }
    }, 200);
  });

  searchInput.addEventListener('keydown', function (e) {
    const items = dropdown.querySelectorAll('.search-suggestion-item');
    if (!items.length || dropdown.style.display === 'none') {
      if (e.key === 'Enter') {
        searchCustomers();
      } else if (e.key === 'Escape') {
        clearSearch();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % items.length;
      updateActiveItem(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + items.length) % items.length;
      updateActiveItem(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && items[selectedIndex]) {
        const id = items[selectedIndex].getAttribute('data-id');
        closeSpaSearchDropdown();
        if (id) viewCustomer(id);
      } else {
        searchCustomers();
      }
    } else if (e.key === 'Escape') {
      closeSpaSearchDropdown();
    }
  });

  const updateActiveItem = (items) => {
    items.forEach((item, idx) => {
      if (idx === selectedIndex) {
        item.classList.add('active');
        item.scrollIntoView({ block: 'nearest' });
      } else {
        item.classList.remove('active');
      }
    });
  };

  document.addEventListener('click', function (e) {
    const wrapper = searchInput.closest('.search-autocomplete-wrapper');
    if (!wrapper || !wrapper.contains(e.target)) {
      closeSpaSearchDropdown();
    }
  });
}

// Khởi chạy tự động
document.addEventListener('DOMContentLoaded', () => {
  initSpaSearchAutocomplete();
});

// 5. Thêm mới khách hàng (Submit Form)
async function handleCreateCustomer(e) {
  e.preventDefault();
  const form = document.getElementById('addCustomerForm');
  const formData = new FormData(form);

  const btnSubmit = document.getElementById('btnAddCustomerSubmit');
  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang lưu...`;

  try {
    const res = await apiRequest('/customers', {
      method: 'POST',
      body: formData,
    });

    if (res.success) {
      const modalEl = document.getElementById('addCustomerModal');
      const modal = bootstrap.Modal.getInstance(modalEl);
      modal.hide();
      form.reset();
      document.getElementById('addAvatarPreview').style.display = 'none';

      Swal.fire({
        icon: 'success',
        title: 'Thành công!',
        text: 'Thêm hồ sơ người dùng mới thành công.',
        timer: 1500,
        showConfirmButton: false,
      });

      loadCustomers(1);
    }
  } catch (error) {
    Swal.fire({
      icon: 'error',
      title: 'Lỗi',
      text: error.message,
    });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `Lưu Hồ Sơ`;
  }
}

// 6. Xem chi tiết hồ sơ
async function viewCustomer(id) {
  try {
    const res = await apiRequest(`/customers/${id}`);
    if (res.success && res.data) {
      const c = res.data;
      const avatarHtml = c.avatar 
        ? `<img src="${CONFIG.SERVER_URL}${c.avatar}" class="rounded-circle mb-3 border shadow-sm" width="90" height="90" style="object-fit:cover;">`
        : `<div class="avatar-initials mx-auto mb-3" style="width: 80px; height: 80px; font-size: 2rem;">${(c.lastName.charAt(0) + c.firstName.charAt(0)).toUpperCase()}</div>`;

      const r = (c.userId && c.userId.role) ? c.userId.role : 'user';
      const isVipAcc = c.userId && (c.userId.role === 'vip' || c.userId.vipStatus === true);
      let roleBadgeHtml = `<span class="badge bg-secondary"><i class="bi bi-person me-1"></i> Khách Hàng (User)</span>`;
      if (r === 'admin') {
        roleBadgeHtml = `<span class="badge bg-danger"><i class="bi bi-shield-lock-fill me-1"></i> Quản Trị Viên (Admin)</span>`;
      } else if (isVipAcc) {
        roleBadgeHtml = `<span class="badge bg-warning text-dark"><i class="bi bi-gem me-1"></i> Thành Viên VIP</span>`;
      }

      Swal.fire({
        title: `Hồ sơ: ${c.lastName} ${c.firstName}`,
        html: `
          <div class="text-center">
            ${avatarHtml}
            <div class="text-start p-3 bg-light rounded mt-2">
              <p class="mb-2"><strong><i class="bi bi-shield-check me-2 text-danger"></i>Phân quyền:</strong> ${roleBadgeHtml}</p>
              <p class="mb-2"><strong><i class="bi bi-envelope me-2 text-primary"></i>Email:</strong> ${c.email}</p>
              <p class="mb-2"><strong><i class="bi bi-telephone me-2 text-success"></i>Số điện thoại:</strong> ${c.tel}</p>
              <p class="mb-2"><strong><i class="bi bi-calendar-event me-2 text-warning"></i>Ngày tạo:</strong> ${new Date(c.createdAt).toLocaleString('vi-VN')}</p>
              <p class="mb-0"><strong><i class="bi bi-card-text me-2 text-info"></i>Ghi chú:</strong><br><span class="text-muted small">${c.details || 'Không có ghi chú.'}</span></p>
            </div>
          </div>
        `,
        confirmButtonText: 'Đóng',
        confirmButtonColor: '#4361ee',
      });
    }
  } catch (error) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: error.message });
  }
}

// 7. Mở Modal Chỉnh Sửa
async function openEditModal(id) {
  try {
    const res = await apiRequest(`/customers/${id}`);
    if (res.success && res.data) {
      const c = res.data;
      document.getElementById('editCustomerId').value = c._id;
      document.getElementById('editLastName').value = c.lastName;
      document.getElementById('editFirstName').value = c.firstName;
      document.getElementById('editTel').value = c.tel;
      document.getElementById('editEmail').value = c.email;
      document.getElementById('editDetails').value = c.details || '';

      // Thiết lập giá trị Phân quyền hiện tại
      const r = (c.userId && c.userId.role) ? c.userId.role : 'user';
      const isVipAcc = c.userId && (c.userId.role === 'vip' || c.userId.vipStatus === true);
      const roleVal = r === 'admin' ? 'admin' : (isVipAcc ? 'vip' : 'user');
      const editRoleEl = document.getElementById('editRole');
      if (editRoleEl) {
        editRoleEl.value = roleVal;
      }

      const preview = document.getElementById('editAvatarPreview');
      if (c.avatar) {
        preview.src = `${CONFIG.SERVER_URL}${c.avatar}`;
        preview.style.display = 'block';
      } else {
        preview.style.display = 'none';
      }

      const modal = new bootstrap.Modal(document.getElementById('editCustomerModal'));
      modal.show();
    }
  } catch (error) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: error.message });
  }
}

// 8. Lưu Cập Nhật Khách Hàng
async function handleUpdateCustomer(e) {
  e.preventDefault();
  const id = document.getElementById('editCustomerId').value;
  const form = document.getElementById('editCustomerForm');
  const formData = new FormData(form);

  const btnSubmit = document.getElementById('btnEditCustomerSubmit');
  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Đang cập nhật...`;

  try {
    const res = await apiRequest(`/customers/${id}`, {
      method: 'PUT',
      body: formData,
    });

    if (res.success) {
      const modalEl = document.getElementById('editCustomerModal');
      const modal = bootstrap.Modal.getInstance(modalEl);
      modal.hide();

      Swal.fire({
        icon: 'success',
        title: 'Thành công!',
        text: 'Cập nhật thông tin khách hàng thành công.',
        timer: 1500,
        showConfirmButton: false,
      });

      loadCustomers(currentPage);
    }
  } catch (error) {
    Swal.fire({ icon: 'error', title: 'Lỗi', text: error.message });
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `Lưu Cập Nhật`;
  }
}

// 9. Xóa khách hàng với hộp thoại xác nhận
function deleteCustomer(id, fullName) {
  Swal.fire({
    title: 'Xác nhận xóa?',
    html: `Bạn có chắc chắn muốn xóa hồ sơ của <strong>${fullName}</strong>?<br><small class="text-danger">Dữ liệu sẽ bị xóa vĩnh viễn khỏi CSDL!</small>`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#e63946',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Đồng ý xóa',
    cancelButtonText: 'Hủy bỏ',
  }).then(async (result) => {
    if (result.isConfirmed) {
      try {
        const res = await apiRequest(`/customers/${id}`, { method: 'DELETE' });
        if (res.success) {
          Swal.fire({
            icon: 'success',
            title: 'Đã xóa!',
            text: 'Hồ sơ người dùng đã được xóa thành công.',
            timer: 1500,
            showConfirmButton: false,
          });
          loadCustomers(currentPage);
        }
      } catch (error) {
        Swal.fire({ icon: 'error', title: 'Xóa thất bại', text: error.message });
      }
    }
  });
}
