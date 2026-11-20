import { Op } from 'sequelize';
import { User, UserAddress, MemberTier } from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';

/**
 * Lấy toàn bộ danh sách khách hàng kèm địa chỉ giao hàng và hạng thành viên
 */
export const getAllUserServices = async () => {
  const users = await User.findAll({
    attributes: { exclude: ['password'] },
    include: [
      {
        model: MemberTier,
        as: 'tier',
      },
      {
        model: UserAddress,
        as: 'addresses',
      },
    ],
    order: [['id', 'DESC']],
  });

  // Hạng thành viên mặc định nếu khách hàng chưa có tier
  let defaultTier = null;
  try {
    defaultTier = await MemberTier.findOne({ order: [['id', 'ASC']] });
  } catch (err) {
    // fallback nếu query lỗi
  }
  if (!defaultTier) {
    defaultTier = {
      id: 1,
      name: 'Thành Viên Mới',
      minSpending: 0,
      discountPercent: 0,
    };
  }

  return users.map((u) => {
    const userJson = u.toJSON ? u.toJSON() : u;
    if (!userJson.tier) {
      userJson.tier = defaultTier;
    }
    return userJson;
  });
};

/**
 * Tìm kiếm nhanh khách hàng theo SĐT, Tên hoặc Email phục vụ quầy POS
 */
export const searchCustomersService = async (keyword) => {
  if (!keyword || !keyword.trim()) return [];
  const term = keyword.trim();
  return await User.findAll({
    where: {
      [Op.or]: [
        { phone: { [Op.like]: `%${term}%` } },
        { name: { [Op.like]: `%${term}%` } },
        { email: { [Op.like]: `%${term}%` } },
      ],
    },
    attributes: { exclude: ['password'] },
    include: [
      { model: MemberTier, as: 'tier' },
      { model: UserAddress, as: 'addresses' },
    ],
    limit: 20,
    order: [['id', 'DESC']],
  });
};

/**
 * Tạo nhanh tài khoản khách hàng tại quầy POS (nếu đã có SĐT thì lấy luôn thông tin khách cũ)
 */
export const quickCreateCustomerService = async ({ name, phone, email, address }) => {
  if (!name || !name.trim()) {
    const error = new Error('Vui lòng nhập họ và tên khách hàng');
    error.statusCode = 400;
    throw error;
  }

  const rawPhone = phone ? phone.trim() : null;
  if (!rawPhone) {
    const error = new Error('Vui lòng nhập số điện thoại khách hàng (dùng làm tài khoản và mật khẩu bảo hành online)');
    error.statusCode = 400;
    throw error;
  }
  const cleanPhone = normalizeVietnamPhone(rawPhone);
  if (!isValidVietnamPhone(cleanPhone)) {
    const error = new Error('Số điện thoại khách hàng không hợp lệ theo chuẩn di động Việt Nam (10 chữ số, ví dụ: 0918888888)');
    error.statusCode = 400;
    throw error;
  }
  const cleanName = name.trim();

  // 1. Kiểm tra nếu khách đã tồn tại theo số điện thoại
  if (cleanPhone) {
    const existingUser = await User.findOne({
      where: { phone: cleanPhone },
      include: [
        { model: MemberTier, as: 'tier' },
        { model: UserAddress, as: 'addresses' },
      ],
    });

    if (existingUser) {
      if (address && address.trim()) {
        const hasAddress =
          existingUser.addresses &&
          existingUser.addresses.some(
            (a) => a.address.toLowerCase() === address.trim().toLowerCase()
          );
        if (!hasAddress) {
          await UserAddress.create({
            userId: existingUser.id,
            receiverName: existingUser.name,
            phone: cleanPhone,
            address: address.trim(),
            isDefault: existingUser.addresses?.length === 0,
          });
        }
      }

      const refreshedUser = await User.findByPk(existingUser.id, {
        attributes: { exclude: ['password'] },
        include: [
          { model: MemberTier, as: 'tier' },
          { model: UserAddress, as: 'addresses' },
        ],
      });

      return {
        user: refreshedUser,
        isNew: false,
        message: `Khách hàng "${existingUser.name}" (${cleanPhone}) đã có trong hệ thống`,
      };
    }
  }

  // 2. Lấy Hạng thành viên mặc định
  const defaultTier = await MemberTier.findOne({
    order: [['minSpending', 'ASC']],
  });
  const defaultTierId = defaultTier ? defaultTier.id : 1;

  // 3. Chuẩn hóa Email
  const finalEmail =
    email && email.trim()
      ? email.trim()
      : `khach_${cleanPhone ? cleanPhone.replace(/\D/g, '') : Date.now()}@boutique.local`;

  const existingEmail = await User.findOne({ where: { email: finalEmail } });
  const uniqueEmail = existingEmail
    ? `khach_${Date.now()}_${Math.floor(Math.random() * 1000)}@boutique.local`
    : finalEmail;

  // 4. Tạo bản ghi User mới (Mật khẩu mặc định là số điện thoại lúc sale tạo)
  const defaultPassword = cleanPhone ? cleanPhone : '123456';
  const newUser = await User.create({
    name: cleanName,
    phone: cleanPhone,
    email: uniqueEmail,
    password: defaultPassword,
    tierId: defaultTierId,
    totalSpending: 0,
    status: 'active',
  });

  // 5. Thêm địa chỉ nếu có
  if (address && address.trim()) {
    await UserAddress.create({
      userId: newUser.id,
      receiverName: cleanName,
      phone: cleanPhone || '0900000000',
      address: address.trim(),
      isDefault: true,
    });
  }

  const createdUser = await User.findByPk(newUser.id, {
    attributes: { exclude: ['password'] },
    include: [
      { model: MemberTier, as: 'tier' },
      { model: UserAddress, as: 'addresses' },
    ],
  });

  return {
    user: createdUser,
    isNew: true,
    message: `Đã tạo tài khoản khách hàng thành công cho "${cleanName}"`,
  };
};

/**
 * Cập nhật trạng thái người dùng (active / inactive / banned)
 */
export const updateUserStatus = async (id, status) => {
  const user = await User.findByPk(id);
  if (!user) return null;
  await user.update({ status });
  return user;
};
