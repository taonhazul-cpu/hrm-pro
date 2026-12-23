// Xử lý xem trước ảnh tải lên (Image Preview)
document.addEventListener('DOMContentLoaded', () => {
  const avatarInput = document.getElementById('avatarInput');
  const avatarPreview = document.getElementById('avatarPreview');

  if (avatarInput && avatarPreview) {
    avatarInput.addEventListener('change', function () {
      const file = this.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = function (e) {
          avatarPreview.src = e.target.result;
          avatarPreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // Tự động ẩn thông báo flash sau 5 giây
  const alerts = document.querySelectorAll('.alert-dismissible');
  alerts.forEach((alert) => {
    setTimeout(() => {
      try {
        const bsAlert = new bootstrap.Alert(alert);
        bsAlert.close();
      } catch {
        alert.style.display = 'none';
      }
    }, 5000);
  });

  // Khởi tạo tính năng gợi ý tìm kiếm trực tiếp
  initSearchAutocomplete();
});

// ==========================================
// TÍNH NĂNG GỢI Ý TÌM KIẾM THỜI GIAN THỰC (LIVE SEARCH AUTOCOMPLETE)
// ==========================================
function initSearchAutocomplete() {
  const wrappers = document.querySelectorAll('.search-autocomplete-wrapper');
  if (!wrappers.length) return;

  wrappers.forEach(wrapper => {
    const input = wrapper.querySelector('.live-search-input');
    const dropdown = wrapper.querySelector('.search-suggestions-dropdown');
    if (!input || !dropdown) return;

    let debounceTimer = null;
    let selectedIndex = -1;
    let currentResults = [];

    // Helper: Tô sáng phần chữ trùng khớp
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

    // Đóng danh sách gợi ý
    const closeDropdown = () => {
      dropdown.style.display = 'none';
      dropdown.innerHTML = '';
      selectedIndex = -1;
      currentResults = [];
    };

    // Render danh sách gợi ý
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
          ? `<img src="${c.avatar}" alt="${c.firstName}" class="search-suggestion-avatar">`
          : `<div class="search-suggestion-initials">${((c.lastName ? c.lastName.charAt(0) : '') + (c.firstName ? c.firstName.charAt(0) : '')).toUpperCase() || 'U'}</div>`;

        return `
          <div class="search-suggestion-item" data-index="${idx}" data-url="/customers/view/${c._id}">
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

      // Thêm dòng chân trang "Xem tất cả kết quả..."
      html += `
        <div class="search-suggestion-footer" data-action="submit">
          <i class="bi bi-arrow-right-circle me-1"></i> Xem tất cả ${customers.length} kết quả cho "<strong>${escapeHtml(query)}</strong>" &rarr;
        </div>
      `;

      dropdown.innerHTML = html;
      dropdown.style.display = 'block';

      // Gắn sự kiện click cho từng item
      dropdown.querySelectorAll('.search-suggestion-item').forEach(item => {
        item.addEventListener('click', () => {
          const url = item.getAttribute('data-url');
          if (url) window.location.href = url;
        });
      });

      // Click footer -> submit form
      const footer = dropdown.querySelector('.search-suggestion-footer');
      if (footer) {
        footer.addEventListener('click', () => {
          const form = input.closest('form');
          if (form) form.submit();
        });
      }
    };

    // Bắt sự kiện người dùng gõ phím (input)
    input.addEventListener('input', function () {
      const query = this.value.trim();
      clearTimeout(debounceTimer);

      if (!query) {
        closeDropdown();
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
          const res = await fetch(`/api/customers/search?searchTerm=${encodeURIComponent(query)}`, {
            headers: { 'Accept': 'application/json' }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success) {
              renderSuggestions(data.data, query);
            }
          }
        } catch (err) {
          console.error('[Autocomplete Error]', err);
        }
      }, 200);
    });

    // Điều hướng bằng bàn phím (ArrowUp, ArrowDown, Enter, Escape)
    input.addEventListener('keydown', function (e) {
      const items = dropdown.querySelectorAll('.search-suggestion-item');
      if (!items.length || dropdown.style.display === 'none') {
        if (e.key === 'Escape') closeDropdown();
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
        if (selectedIndex >= 0 && items[selectedIndex]) {
          e.preventDefault();
          const url = items[selectedIndex].getAttribute('data-url');
          if (url) window.location.href = url;
        }
      } else if (e.key === 'Escape') {
        closeDropdown();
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

    // Đóng dropdown khi click ra bên ngoài
    document.addEventListener('click', function (e) {
      if (!wrapper.contains(e.target)) {
        closeDropdown();
      }
    });
  });
}

function escapeHtml(text) {
  if (!text) return '';
  return text.replace(/[&<>"']/g, function(m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
  });
}
