// Cấu hình URL kết nối với máy chủ Backend RESTful API linh hoạt theo môi trường
const isHttpProtocol = typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http');
const isLiveServer = isHttpProtocol && (window.location.port === '5500' || window.location.port === '3000' && !window.location.pathname.startsWith('/app'));
const resolvedOrigin = (isHttpProtocol && !isLiveServer) ? window.location.origin : 'http://localhost:5000';

const CONFIG = {
  API_BASE_URL: `${resolvedOrigin}/api`,
  SERVER_URL: resolvedOrigin,
  TOKEN_KEY: 'user_management_jwt_token',
  USER_KEY: 'user_management_current_user',
};

// Hàm trợ giúp lấy Bearer Token từ localStorage
function getAuthToken() {
  return localStorage.getItem(CONFIG.TOKEN_KEY);
}

// Hàm trợ giúp lấy thông tin người dùng đã lưu
function getCurrentUser() {
  const userStr = localStorage.getItem(CONFIG.USER_KEY);
  try {
    return userStr ? JSON.parse(userStr) : null;
  } catch {
    return null;
  }
}

// Hàm trợ giúp lưu phiên đăng nhập
function setSession(token, user) {
  localStorage.setItem(CONFIG.TOKEN_KEY, token);
  localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
}

// Hàm xóa phiên đăng nhập
function clearSession() {
  localStorage.removeItem(CONFIG.TOKEN_KEY);
  localStorage.removeItem(CONFIG.USER_KEY);
}

// Hàm tiện ích gọi API (Fetch Wrapper tự động gắn JWT Bearer Header)
async function apiRequest(endpoint, options = {}) {
  const url = `${CONFIG.API_BASE_URL}${endpoint}`;
  const headers = options.headers || {};

  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Nếu body không phải FormData thì thêm Content-Type JSON
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json();

    // Nếu mã lỗi 401 (Hết hạn token hoặc chưa đăng nhập)
    if (response.status === 401) {
      clearSession();
      if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('register.html')) {
        Swal.fire({
          icon: 'warning',
          title: 'Phiên làm việc kết thúc',
          text: data.message || 'Vui lòng đăng nhập lại để tiếp tục.',
          confirmButtonText: 'Đăng nhập',
        }).then(() => {
          window.location.href = 'login.html';
        });
      }
      throw new Error(data.message || 'Unauthorized');
    }

    if (!response.ok) {
      throw new Error(data.message || `Lỗi yêu cầu: ${response.status}`);
    }

    return data;
  } catch (error) {
    throw error;
  }
}
