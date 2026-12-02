import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import { User, Admin, MemberTier } from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super_luxury_watch_secret_key_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h'; // Access token ngắn hạn (1 giờ)

const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'super_luxury_watch_refresh_secret_key_2026';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d'; // Refresh token dài hạn (7 ngày)

/**
 * Sinh cặp accessToken và refreshToken
 */
export const generateTokens = (account, userType = 'user') => {
  const payload = {
    id: account.id,
    email: account.email,
    role: account.role || (userType === 'admin' ? 'admin' : 'customer'),
    position: account.position || null,
    userType,
  };

  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  const refreshPayload = {
    id: account.id,
    email: account.email,
    userType,
    role: payload.role,
    position: payload.position,
    tokenType: 'refresh',
  };

  const refreshToken = jwt.sign(refreshPayload, JWT_REFRESH_SECRET, {
    expiresIn: JWT_REFRESH_EXPIRES_IN,
  });

  return {
    accessToken,
    refreshToken,
    token: accessToken, // Tương thích ngược với client cũ
  };
};

/**
 * Đăng ký tài khoản khách hàng mới vào MySQL
 */
export const register = async ({ name, fullName, email, password, phone }) => {
  const displayName = (name || fullName || '').trim();
  const trimmedEmail = (email || '').trim().toLowerCase();
  const trimmedPassword = (password || '').trim();
  let normalizedPhone = phone && phone.trim() ? normalizeVietnamPhone(phone) : null;
  if (normalizedPhone) {
    if (!isValidVietnamPhone(normalizedPhone)) {
      const error = new Error('Số điện thoại không hợp lệ (yêu cầu 10 chữ số thật của Việt Nam, ví dụ: 0918888888)');
      error.statusCode = 400;
      throw error;
    }
  }

  if (!displayName) {
    const error = new Error('Vui lòng nhập họ và tên');
    error.statusCode = 400;
    throw error;
  }

  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    const error = new Error('Email không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  if (!trimmedPassword || trimmedPassword.length < 6) {
    const error = new Error('Mật khẩu phải có ít nhất 6 ký tự');
    error.statusCode = 400;
    throw error;
  }

  try {
    const existingEmail = await User.findOne({ where: { email: trimmedEmail } });
    if (existingEmail) {
      const error = new Error('Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác.');
      error.statusCode = 400;
      throw error;
    }

    if (normalizedPhone) {
      const existingPhone = await User.findOne({ where: { phone: normalizedPhone } });
      if (existingPhone) {
        const error = new Error('Số điện thoại này đã được sử dụng');
        error.statusCode = 400;
        throw error;
      }
    }

    const user = await User.create({
      name: displayName,
      email: trimmedEmail,
      password: trimmedPassword,
      phone: normalizedPhone,
      status: 'active',
    });

    const tokens = generateTokens(user, 'user');
    return { user, ...tokens };
  } catch (dbErr) {
    if (dbErr.statusCode) throw dbErr;

    if (dbErr.name === 'SequelizeUniqueConstraintError') {
      const error = new Error('Email hoặc số điện thoại đã tồn tại trong hệ thống');
      error.statusCode = 400;
      throw error;
    }

    throw dbErr;
  }
};

/**
 * Đăng nhập tài khoản qua CSDL MySQL (Khách hàng hoặc Quản trị viên)
 * Hỗ trợ đăng nhập bằng Email, Số điện thoại hoặc Mã nhân viên
 */
export const login = async ({ email, identifier, password }) => {
  const rawInput = (identifier || email || '').trim();
  const trimmedPassword = (password || '').trim();

  if (!rawInput || !trimmedPassword) {
    const error = new Error('Vui lòng nhập email hoặc số điện thoại và mật khẩu');
    error.statusCode = 400;
    throw error;
  }

  try {
    // 1. Kiểm tra tài khoản Admin / Staff trước (email, phone hoặc staffCode)
    const adminConditions = [
      { email: rawInput.toLowerCase() },
      { phone: rawInput },
    ];
    if (rawInput) {
      adminConditions.push({ staffCode: rawInput.toUpperCase() }, { staffCode: rawInput });
    }

    const admin = await Admin.findOne({
      where: {
        [Op.or]: adminConditions,
      },
    });

    if (admin) {
      const isMatch = await admin.comparePassword(trimmedPassword);
      if (!isMatch) {
        const error = new Error('Tài khoản hoặc mật khẩu không chính xác');
        error.statusCode = 401;
        throw error;
      }

      if (!admin.isActive) {
        const error = new Error('Tài khoản nhân viên đã bị vô hiệu hóa');
        error.statusCode = 403;
        throw error;
      }

      const tokens = generateTokens(admin, 'admin');
      return {
        account: admin,
        ...tokens,
        role: admin.role,
        position: admin.position,
        userType: 'admin',
      };
    }

    // 2. Kiểm tra tài khoản User (Khách hàng) theo email hoặc số điện thoại
    const user = await User.findOne({
      where: {
        [Op.or]: [
          { email: rawInput.toLowerCase() },
          { phone: rawInput },
        ],
      },
      include: [{ model: MemberTier, as: 'tier' }],
    });

    if (!user) {
      const error = new Error('Tài khoản hoặc mật khẩu không chính xác');
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await user.comparePassword(trimmedPassword);
    if (!isMatch) {
      const error = new Error('Tài khoản hoặc mật khẩu không chính xác');
      error.statusCode = 401;
      throw error;
    }

    if (user.status !== 'active') {
      const error = new Error(`Tài khoản đang ở trạng thái '${user.status}'`);
      error.statusCode = 403;
      throw error;
    }

    const tokens = generateTokens(user, 'user');
    return { account: user, ...tokens, role: 'customer', userType: 'user' };
  } catch (dbErr) {
    if (dbErr.statusCode) throw dbErr;
    throw dbErr;
  }
};

/**
 * Xử lý refresh token cho cả Admin và User qua MySQL
 */
export const refreshTokenService = async (refreshTokenString) => {
  if (!refreshTokenString) {
    const error = new Error('Thiếu refresh token');
    error.statusCode = 400;
    throw error;
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshTokenString, JWT_REFRESH_SECRET);
  } catch (err) {
    const error = new Error('Refresh token không hợp lệ hoặc đã hết hạn');
    error.statusCode = 401;
    throw error;
  }

  const { id, userType } = decoded;
  let account = null;

  try {
    if (userType === 'admin') {
      account = await Admin.findByPk(id);
      if (!account) {
        const error = new Error('Không tìm thấy tài khoản quản trị');
        error.statusCode = 404;
        throw error;
      }
      if (!account.isActive) {
        const error = new Error('Tài khoản quản trị đã bị khóa');
        error.statusCode = 403;
        throw error;
      }
    } else {
      account = await User.findByPk(id);
      if (!account) {
        const error = new Error('Không tìm thấy tài khoản người dùng');
        error.statusCode = 404;
        throw error;
      }
      if (account.status !== 'active') {
        const error = new Error('Tài khoản người dùng đã bị khóa');
        error.statusCode = 403;
        throw error;
      }
    }
  } catch (err) {
    if (err.statusCode) throw err;
    throw err;
  }

  const tokens = generateTokens(account, userType);
  return {
    account,
    ...tokens,
    userType,
    role: account.role || (userType === 'admin' ? 'admin' : 'customer'),
    position: account.position || null,
  };
};

/**
 * Lấy hồ sơ tài khoản từ MySQL
 */
export const getProfile = async (userId, userType = 'user') => {
  let account = null;
  try {
    if (userType === 'admin') {
      account = await Admin.findByPk(userId);
    } else {
      account = await User.findByPk(userId, {
        include: [{ model: MemberTier, as: 'tier' }],
      });
    }
  } catch (err) {
    const error = new Error('Lỗi truy vấn cơ sở dữ liệu');
    error.statusCode = 500;
    throw error;
  }

  if (!account) {
    const error = new Error('Không tìm thấy thông tin tài khoản');
    error.statusCode = 404;
    throw error;
  }

  return account;
};

/**
 * Cập nhật thông tin hồ sơ tài khoản khách hàng (/auth/me)
 */
export const updateProfile = async (userId, userType = 'user', { name, phone } = {}) => {
  if (userType === 'admin') {
    const admin = await Admin.findByPk(userId);
    if (!admin) {
      const error = new Error('Không tìm thấy tài khoản quản trị');
      error.statusCode = 404;
      throw error;
    }
    if (name !== undefined && String(name).trim()) {
      admin.name = String(name).trim();
    }
    if (phone !== undefined && String(phone).trim()) {
      const cleanPhone = normalizeVietnamPhone(phone);
      if (!isValidVietnamPhone(cleanPhone)) {
        const error = new Error('Số điện thoại không hợp lệ (yêu cầu 10 chữ số Việt Nam)');
        error.statusCode = 400;
        throw error;
      }
      admin.phone = cleanPhone;
    }
    await admin.save();
    return admin;
  }

  const user = await User.findByPk(userId, {
    include: [{ model: MemberTier, as: 'tier' }],
  });
  if (!user) {
    const error = new Error('Không tìm thấy thông tin khách hàng');
    error.statusCode = 404;
    throw error;
  }

  if (name !== undefined && String(name).trim()) {
    user.name = String(name).trim();
  }
  if (phone !== undefined && String(phone).trim()) {
    const cleanPhone = normalizeVietnamPhone(phone);
    if (!isValidVietnamPhone(cleanPhone)) {
      const error = new Error('Số điện thoại không hợp lệ (yêu cầu 10 chữ số Việt Nam)');
      error.statusCode = 400;
      throw error;
    }
    const duplicate = await User.findOne({ where: { phone: cleanPhone, id: { [Op.ne]: user.id } } });
    if (duplicate) {
      const error = new Error('Số điện thoại này đã được đăng ký cho tài khoản khác');
      error.statusCode = 409;
      throw error;
    }
    user.phone = cleanPhone;
  }

  await user.save();
  return user;
};

/**
 * Đăng nhập hoặc Tự động đăng ký qua Google OAuth
 */
export const googleLogin = async ({ accessToken, idToken, credential }) => {
  let userEmail = '';
  let userName = '';

  // 1. Xác thực từ accessToken qua Google UserInfo API
  if (accessToken) {
    try {
      const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (googleRes.ok) {
        const googleUser = await googleRes.json();
        if (googleUser?.email && googleUser.email_verified !== false) {
          userEmail = googleUser.email.toLowerCase();
          userName = googleUser.name || googleUser.given_name || userEmail.split('@')[0];
        }
      }
    } catch (fetchErr) {
      console.warn('[Google UserInfo Fetch Warning]:', fetchErr.message);
    }
  }

  // 2. Xác thực ID Token với Google tokeninfo (không dùng jwt.decode chưa verify chữ ký)
  const rawIdToken = idToken || credential;
  if (!userEmail && rawIdToken) {
    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(rawIdToken)}`
      );
      if (verifyRes.ok) {
        const tokenInfo = await verifyRes.json();
        const aud = process.env.GOOGLE_CLIENT_ID;
        const audValid = !aud || tokenInfo.aud === aud;
        const emailVerified =
          tokenInfo.email_verified === true || tokenInfo.email_verified === 'true';
        if (tokenInfo?.email && emailVerified && audValid) {
          userEmail = tokenInfo.email.toLowerCase();
          userName = tokenInfo.name || tokenInfo.given_name || userEmail.split('@')[0];
        }
      }
    } catch (verifyErr) {
      console.warn('[Google IDToken Verify Warning]:', verifyErr.message);
    }
  }

  if (!userEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
    const error = new Error('Token Google không hợp lệ hoặc chưa xác thực email');
    error.statusCode = 401;
    throw error;
  }

  try {
    let user = await User.findOne({
      where: { email: userEmail },
      include: [{ model: MemberTier, as: 'tier' }],
    });

    if (!user) {
      // Tự động khởi tạo tài khoản thành viên mới từ Google
      user = await User.create({
        name: userName || userEmail.split('@')[0] || 'Quý Khách Google VIP',
        email: userEmail,
        password: null,
        phone: null,
        status: 'active',
      });
      user = await User.findByPk(user.id, {
        include: [{ model: MemberTier, as: 'tier' }],
      });
    } else {
      if (user.status !== 'active') {
        const error = new Error(`Tài khoản đang ở trạng thái '${user.status}'`);
        error.statusCode = 403;
        throw error;
      }
      // Cập nhật tên nếu trước đó chưa có tên đầy đủ
      if ((!user.name || user.name === user.email.split('@')[0]) && userName) {
        user.name = userName;
        await user.save();
      }
    }

    const tokens = generateTokens(user, 'user');
    return {
      account: user,
      user,
      ...tokens,
      role: 'customer',
      userType: 'user',
    };
  } catch (err) {
    if (err.statusCode) throw err;
    throw err;
  }
};

export default {
  register,
  login,
  googleLogin,
  refreshToken: refreshTokenService,
  getProfile,
  updateProfile,
};
