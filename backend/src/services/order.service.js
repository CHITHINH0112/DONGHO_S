import { Op } from 'sequelize';
import {
  sequelize,
  Order,
  OrderItem,
  ProductVariant,
  Product,
  UserAddress,
  User,
  Admin,
  Shipment,
  OrderReturn,
  SerialNumber,
  Voucher,
  UserVoucher,
  OrderVoucher,
  MemberTier,
  PaymentTransaction,
  CashierShift,
  OrderItemSerial,
  Warranty,
  ProductReview,
} from '../models/index.js';
import { checkAndRankUpUser, refundOrderVouchers } from './crm.service.js';
import vnpayService from './vnpay.service.js';
import ghnService from './ghn.service.js';
import emailService from './email.service.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';
import { requireConfirmedOpenShift } from './shift.service.js';

export const createOrder = async ({
  orderCode = null,
  userId,
  userAddressId,
  receiverName: bodyReceiverName,
  receiverPhone: bodyReceiverPhone,
  shippingAddress: bodyShippingAddress,
  items, // array of { variantId, quantity, price }
  totalAmount = null, // for quick POS sale or simulation
  tongTienBanDau: tongTienBanDauParam = null,
  paymentMethod = 'cod',
  payments = null, // array of { method, amount, referenceCode, note }
  banOnlineHoacOffline = 'online',
  saleStaffId = null,
  shiftId = null,
  voucherId = null,
  orderStatus = 'pending',
  paymentStatus = null,
  shippingFee = 0,
  ipAddr = '127.0.0.1',
}) => {
  // Xác thực và chuẩn hóa số điện thoại nếu là đơn hàng trực tuyến
  let checkPhone = bodyReceiverPhone ? normalizeVietnamPhone(bodyReceiverPhone) : '';
  if (userAddressId && userId) {
    const uAddr = await UserAddress.findOne({ where: { id: userAddressId, userId } });
    if (!uAddr) {
      const error = new Error('Địa chỉ nhận hàng không hợp lệ hoặc không thuộc tài khoản của bạn.');
      error.statusCode = 403;
      throw error;
    }
    if (!checkPhone) {
      checkPhone = uAddr?.phone ? normalizeVietnamPhone(uAddr.phone) : '';
    }
  }
  if (banOnlineHoacOffline === 'online') {
    if (!checkPhone) {
      const error = new Error('Quý khách vui lòng cung cấp số điện thoại liên hệ nhận hàng.');
      error.statusCode = 400;
      throw error;
    }
    if (!isValidVietnamPhone(checkPhone)) {
      const error = new Error(
        'Số điện thoại nhận hàng không hợp lệ. Quý khách vui lòng cung cấp số điện thoại thật của Việt Nam (10 chữ số, ví dụ: 0918888888).'
      );
      error.statusCode = 400;
      throw error;
    }
  } else if (checkPhone && !isValidVietnamPhone(checkPhone)) {
    const error = new Error(
      'Số điện thoại khách hàng không hợp lệ. Vui lòng nhập đúng 10 chữ số di động của Việt Nam (ví dụ: 0918888888).'
    );
    error.statusCode = 400;
    throw error;
  }

  const transaction = await sequelize.transaction();

  try {
    let tongTienBanDau = 0;
    const validatedItems = [];

    // Kiểm tra và tính giá từng sản phẩm, đồng thời kiểm tra tồn kho serial khả dụng
    if (items && Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        const variant = await ProductVariant.findByPk(item.variantId, {
          include: [{ model: Product, as: 'product' }],
          transaction,
        });
        if (!variant || variant.status !== 'active') {
          const error = new Error(`Biến thể sản phẩm #${item.variantId} không hợp lệ hoặc đã ngừng bán.`);
          error.statusCode = 400;
          throw error;
        }

        const quantity = Number(item.quantity);
        if (!Number.isInteger(quantity) || quantity <= 0) {
          const error = new Error('Số lượng sản phẩm đặt mua phải là số nguyên dương lớn hơn 0.');
          error.statusCode = 400;
          throw error;
        }

        // KIỂM TRA TỒN KHO SERIAL KHẢ DỤNG:
        if (banOnlineHoacOffline === 'offline' && item.serialIds && item.serialIds.length > 0) {
          if (item.serialIds.length !== quantity) {
            const error = new Error(`Số lượng Seri đã chọn (${item.serialIds.length}) không khớp số lượng mua (${quantity}) cho mẫu "${variant.sku || variant.id}".`);
            error.statusCode = 400;
            throw error;
          }
          // Tại quầy POS: Khóa dòng và chỉ cho phép 'available' hoặc 'reserved' đã đưa ra showroom (tránh cướp serial đơn online)
          const validSerials = await SerialNumber.findAll({
            where: {
              id: item.serialIds,
              variantId: variant.id,
              [Op.or]: [
                { status: 'available' },
                { status: 'reserved', location: 'showroom' },
              ],
            },
            lock: transaction.LOCK.UPDATE,
            transaction,
          });
          if (validSerials.length < item.serialIds.length) {
            const error = new Error(`Số Seri đã chọn cho mẫu "${variant.sku || variant.id}" không còn khả dụng hoặc đang giữ chỗ cho đơn khác.`);
            error.statusCode = 400;
            throw error;
          }
        } else {
          // Đơn Online: Đếm số lượng serial 'available' thực tế trong kho
          const availableCount = await SerialNumber.count({
            where: {
              variantId: variant.id,
              status: 'available',
            },
            transaction,
          });

          if (availableCount < quantity) {
            const productName = variant.product?.name
              ? `"${variant.product.name}${variant.mauMatSo ? ' - ' + variant.mauMatSo : ''}"`
              : `Mã SKU ${variant.sku || variant.id}`;
            const error = new Error(
              availableCount <= 0
                ? `Phiên bản sản phẩm ${productName} hiện đã hết hàng trong kho. Quý khách vui lòng chọn phiên bản khác.`
                : `Phiên bản ${productName} chỉ còn ${availableCount} chiếc khả dụng trong kho (Quý khách đang yêu cầu: ${quantity} chiếc).`
            );
            error.statusCode = 400;
            throw error;
          }
        }

        const itemPrice =
          banOnlineHoacOffline === 'offline' && item.price !== undefined && Number(item.price) > 0
            ? Number(item.price)
            : Number(variant.price);
        tongTienBanDau += itemPrice * quantity;

        validatedItems.push({
          variantId: variant.id,
          giaSanPhamTaiLucDo: itemPrice,
          quantity,
          serialIds: item.serialIds || (item.serialId ? [item.serialId] : []),
        });
      }
    } else if (banOnlineHoacOffline === 'offline' && (totalAmount || tongTienBanDauParam)) {
      // Đơn hàng nhanh tại quầy POS
      const defaultVariant = await ProductVariant.findOne({
        where: { status: 'active' },
        transaction,
      });
      if (!defaultVariant) {
        throw new Error('Chưa có sản phẩm nào hoạt động trong hệ thống');
      }
      tongTienBanDau = Number(totalAmount || tongTienBanDauParam || 0);
      validatedItems.push({
        variantId: defaultVariant.id,
        giaSanPhamTaiLucDo: tongTienBanDau,
        quantity: 1,
      });
    } else {
      throw new Error('Đơn hàng phải có ít nhất một sản phẩm hoặc tổng tiền hợp lệ');
    }

    // 1. Tự động áp dụng chiết khấu theo Hạng Thành Viên (MemberTier) của khách
    let tierDiscountPercent = 0;
    let tierDiscountAmount = 0;
    if (userId) {
      const buyer = await User.findByPk(userId, {
        include: [{ model: MemberTier, as: 'tier' }],
        transaction,
      });
      if (buyer?.tier && Number(buyer.tier.discountPercent) > 0) {
        tierDiscountPercent = Math.min(100, Math.max(0, Number(buyer.tier.discountPercent)));
        tierDiscountAmount = Math.round((tongTienBanDau * tierDiscountPercent) / 100);
      }
    }

    let discountAmount = 0;
    let appliedVoucher = null;

    // Xử lý áp dụng Voucher nếu có
    if (voucherId) {
      appliedVoucher = await Voucher.findByPk(voucherId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      });

      if (!appliedVoucher) {
        throw new Error('Mã giảm giá không tồn tại');
      }

      if (appliedVoucher.status !== 'active') {
        throw new Error('Mã giảm giá đang tạm khóa hoặc không hoạt động');
      }

      const now = new Date();
      if (new Date(appliedVoucher.startDate) > now || new Date(appliedVoucher.endDate) < now) {
        throw new Error('Mã giảm giá đã hết hạn sử dụng');
      }

      if (appliedVoucher.applicableChannel !== 'all' && appliedVoucher.applicableChannel !== banOnlineHoacOffline) {
        throw new Error(`Mã giảm giá chỉ áp dụng cho kênh ${appliedVoucher.applicableChannel}`);
      }

      if (tongTienBanDau < Number(appliedVoucher.minOrderValue)) {
        throw new Error(`Đơn hàng tối thiểu ${Number(appliedVoucher.minOrderValue).toLocaleString('vi-VN')}₫ mới được dùng mã này`);
      }

      if (appliedVoucher.usageLimit > 0 && appliedVoucher.usedCount >= appliedVoucher.usageLimit) {
        throw new Error('Mã giảm giá đã hết lượt sử dụng chung');
      }

      // Nghiệp vụ: Chống gian lận - Mỗi khách hàng chỉ được sử dụng một mã Voucher đúng 1 lần
      if (userId) {
        // 1. Kiểm tra xem khách hàng này đã từng dùng voucher này trong đơn hàng nào trước đó chưa (loại trừ các đơn đã huỷ 'cancelled')
        const existingOrderUsage = await OrderVoucher.findOne({
          where: { voucherId: appliedVoucher.id },
          include: [
            {
              model: Order,
              as: 'order',
              where: {
                userId,
                orderStatus: { [Op.ne]: 'cancelled' },
              },
            },
          ],
          transaction,
        });

        if (existingOrderUsage) {
          throw new Error(
            `Khách hàng này đã sử dụng mã giảm giá "${appliedVoucher.code}" trong đơn hàng #${existingOrderUsage.orderId}. Mỗi khách hàng chỉ được áp dụng mã này 1 lần duy nhất.`
          );
        }

        // 2. Đối với khách hàng Online: Kiểm tra ví voucher (user_vouchers) nếu trạng thái đã là used
        const userVoucher = await UserVoucher.findOne({
          where: {
            userId,
            voucherId: appliedVoucher.id,
          },
          transaction,
        });

        if (userVoucher && userVoucher.status === 'used') {
          throw new Error(
            `Mã giảm giá "${appliedVoucher.code}" trong ví của bạn đã được sử dụng trước đó.`
          );
        }
      }

      // Kiểm tra hạng nếu có userId
      if (userId && appliedVoucher.requiredTierId) {
        const user = await User.findByPk(userId, {
          include: [{ model: MemberTier, as: 'tier' }],
          transaction,
        });
        const userTierSpending = user && user.tier ? Number(user.tier.minSpending) : 0;
        const requiredTier = await MemberTier.findByPk(appliedVoucher.requiredTierId, { transaction });
        const reqSpending = requiredTier ? Number(requiredTier.minSpending) : 0;

        if (userTierSpending < reqSpending) {
          throw new Error(`Mã giảm giá này chỉ dành riêng cho thành viên đạt hạng ${requiredTier?.name || ''}`);
        }
      }

      // Tính số tiền chiết khấu Voucher trên phần còn lại sau ưu đãi Hạng thành viên
      const amountAfterTier = Math.max(0, tongTienBanDau - tierDiscountAmount);
      if (appliedVoucher.discountType === 'percent') {
        discountAmount = (amountAfterTier * Number(appliedVoucher.discountValue)) / 100;
        if (appliedVoucher.maxDiscountAmount && Number(appliedVoucher.maxDiscountAmount) > 0) {
          discountAmount = Math.min(discountAmount, Number(appliedVoucher.maxDiscountAmount));
        }
      } else {
        discountAmount = Math.min(amountAfterTier, Number(appliedVoucher.discountValue));
      }
      discountAmount = Math.round(discountAmount);
    }

    const finalShippingFee = Number(shippingFee || 0);
    if (!Number.isFinite(finalShippingFee) || finalShippingFee < 0) {
      const error = new Error('Phí vận chuyển không hợp lệ.');
      error.statusCode = 400;
      throw error;
    }
    const tongTienDonHang = Math.max(0, tongTienBanDau - tierDiscountAmount - discountAmount + finalShippingFee);
    const finalOrderCode = orderCode || `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // RÀNG BUỘC CHẶT CHẼ CA LÀM VIỆC (CASHIER SHIFT):
    // Đối với đơn hàng bán trực tiếp tại quầy Showroom (offline):
    // BẮT BUỘC phải có một ca làm việc đang mở (status: 'open').
    let resolvedShiftId = null;
    if (banOnlineHoacOffline === 'offline') {
      const openShift = await requireConfirmedOpenShift({
        shiftId,
        transaction,
        actionLabel: 'lập đơn hàng tại quầy',
      });
      resolvedShiftId = openShift.id;
    } else {
      // Đơn hàng online: Không bắt buộc ca showroom trực tiếp
      resolvedShiftId = shiftId ? Number(shiftId) : null;
    }

    // Xác định hình thức thanh toán (Hỗ trợ split / mixed payment)
    let finalPaymentMethod = paymentMethod;
    if (payments && Array.isArray(payments) && payments.length > 0) {
      for (const p of payments) {
        const amt = Number(p.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
          const error = new Error('Số tiền từng phương thức thanh toán phải lớn hơn 0.');
          error.statusCode = 400;
          throw error;
        }
      }
      finalPaymentMethod = payments.length > 1 ? 'mixed' : payments[0].method;
    }

    const resolvedPaymentStatus =
      paymentStatus ||
      (banOnlineHoacOffline === 'offline' &&
      (finalPaymentMethod === 'cash' || finalPaymentMethod === 'mixed')
        ? 'paid'
        : 'unpaid');

    // Xử lý liên kết địa chỉ & tạo bản ghi UserAddress nếu khách hàng nhập địa chỉ mới
    let resolvedUserAddressId = userAddressId ? Number(userAddressId) : null;
    if (resolvedUserAddressId) {
      const existingAddr = await UserAddress.findByPk(resolvedUserAddressId, { transaction });
      if (!existingAddr) {
        resolvedUserAddressId = null;
      }
    }

    if (!resolvedUserAddressId && userId) {
      if (bodyShippingAddress || bodyReceiverName || checkPhone) {
        try {
          const newAddr = await UserAddress.create(
            {
              userId,
              receiverName: bodyReceiverName || 'Khách Hàng',
              phone: checkPhone || '0964694715',
              address: typeof bodyShippingAddress === 'string' ? bodyShippingAddress : (bodyShippingAddress?.address || 'Showroom BRU WATCH'),
              isDefault: false,
            },
            { transaction }
          );
          resolvedUserAddressId = newAddr.id;
        } catch (addrErr) {
          console.warn('[CreateOrder UserAddress Warning]', addrErr?.message);
        }
      } else {
        const defaultUserAddr = await UserAddress.findOne({
          where: { userId },
          order: [['isDefault', 'DESC'], ['id', 'DESC']],
          transaction,
        });
        if (defaultUserAddr) {
          resolvedUserAddressId = defaultUserAddr.id;
        }
      }
    }

    // Đóng băng địa chỉ giao hàng lúc đặt đơn (dưới dạng JSON object chuẩn)
    let shippingSnapshot = null;
    if (bodyShippingAddress || bodyReceiverName || checkPhone) {
      const detailedAddress = typeof bodyShippingAddress === 'object'
        ? (bodyShippingAddress.address || '')
        : (bodyShippingAddress || 'Showroom BRU WATCH');

      shippingSnapshot = {
        receiverName: bodyReceiverName || (typeof bodyShippingAddress === 'object' ? bodyShippingAddress.receiverName : '') || 'Khách Hàng',
        phone: checkPhone || (typeof bodyShippingAddress === 'object' ? bodyShippingAddress.phone : '') || '0964694715',
        address: detailedAddress,
        shippingFee: Number(shippingFee) || 0,
      };
    } else if (resolvedUserAddressId) {
      const addrObj = await UserAddress.findByPk(resolvedUserAddressId, { transaction });
      if (addrObj) {
        shippingSnapshot = {
          receiverName: addrObj.receiverName,
          phone: addrObj.phone,
          address: addrObj.address,
          shippingFee: Number(shippingFee) || 0,
        };
      }
    }

    // Ràng buộc hạn mức thu hộ COD tối đa 50.000.000 VNĐ của GHN Express cho đơn giao tận nơi
    const snapshotAddrLower = String(shippingSnapshot?.address || '').toLowerCase();
    const isBoutiquePickup = snapshotAddrLower.includes('boutique') || snapshotAddrLower.includes('119 cao xuân dục');
    if (banOnlineHoacOffline === 'online' && finalPaymentMethod === 'cod' && !isBoutiquePickup && tongTienDonHang > 50000000) {
      const error = new Error('Đơn hàng giao tận nơi trên 50.000.000 VNĐ vượt hạn mức thu hộ COD của GHN. Vui lòng chọn thanh toán VNPay hoặc nhận hàng tại Boutique.');
      error.statusCode = 400;
      throw error;
    }

    const order = await Order.create(
      {
        orderCode: finalOrderCode,
        banOnlineHoacOffline,
        userId,
        userAddressId: resolvedUserAddressId,
        shippingAddressSnapshot: shippingSnapshot,
        saleStaffId,
        shiftId: resolvedShiftId,
        tongTienBanDau,
        tongTienDonHang,
        paymentMethod: finalPaymentMethod,
        paymentStatus: resolvedPaymentStatus,
        orderStatus,
      },
      { transaction }
    );

    // Tạo các chi tiết đơn hàng & gán Serial / Tạo thẻ bảo hành điện tử
    for (const item of validatedItems) {
      const createdItem = await OrderItem.create(
        {
          orderId: order.id,
          variantId: item.variantId,
          giaSanPhamTaiLucDo: item.giaSanPhamTaiLucDo,
          quantity: item.quantity,
        },
        { transaction }
      );

      // Nếu có danh sách Serial được chọn tại quầy POS:
      if (item.serialIds && Array.isArray(item.serialIds) && item.serialIds.length > 0) {
        for (const sId of item.serialIds) {
          const serial = await SerialNumber.findByPk(sId, {
            include: [
              {
                model: ProductVariant,
                as: 'variant',
                include: [{ model: Product, as: 'product' }],
              },
            ],
            transaction,
          });

          if (serial) {
            await OrderItemSerial.create(
              {
                orderItemId: createdItem.id,
                serialNumberId: serial.id,
                serialNumberSnapshot: serial.serialNumber,
                warehouseStaffId: serial.warehouseConfirmedById || null,
                handoverToSaleAt: serial.warehouseConfirmedAt || new Date(),
                saleConfirmedReceived: true,
                saleConfirmedByAdminId: saleStaffId,
                saleConfirmedAt: new Date(),
                itemStatus: 'normal',
              },
              { transaction }
            );

            serial.status = 'sold';
            serial.location = 'showroom';
            serial.note = `[ĐÃ BÁN TẠI QUẦY] Đơn hàng #${order.orderCode} - Thu ngân #${saleStaffId || 'POS'}`;
            await serial.save({ transaction });

            // Tự động tạo và kích hoạt Thẻ Bảo Hành Điện Tử cho tài khoản khách hàng ngay khi thanh toán tại quầy
            if (userId) {
              const prod = serial.variant?.product;
              const warrantyMonths = prod?.warrantyMonths || 60;
              const startDate = new Date();
              const endDate = new Date(startDate); endDate.setMonth(endDate.getMonth() + Number(warrantyMonths));
              const cardCode = `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

              await Warranty.create(
                {
                  serialNumberId: serial.id,
                  userId,
                  orderId: order.id,
                  cardCode,
                  startDate,
                  ngayHetBaoHanh: endDate,
                  status: 'active', // Tự động active luôn ngay khi thanh toán thành công tại quầy
                  activatedAt: new Date(),
                },
                { transaction }
              );
            }
          }
        }
      }
      // Đơn hàng Online: Tự động gắp số Seri khả dụng theo cơ chế FIFO (nhập trước xuất trước) & giữ chỗ (reserved)
      else if (banOnlineHoacOffline === 'online') {
        const availableSerials = await SerialNumber.findAll({
          where: {
            variantId: item.variantId,
            status: 'available',
          },
          order: [['createdAt', 'ASC']],
          limit: item.quantity,
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (availableSerials.length < item.quantity) {
          const error = new Error(
            `Rất tiếc, phiên bản này chỉ còn ${availableSerials.length} chiếc khả dụng trong kho.`
          );
          error.statusCode = 400;
          throw error;
        }

        for (const serial of availableSerials) {
          await OrderItemSerial.create(
            {
              orderItemId: createdItem.id,
              serialNumberId: serial.id,
              serialNumberSnapshot: serial.serialNumber,
              warehouseStaffId: null,
              handoverToSaleAt: null,
              saleConfirmedReceived: false,
              itemStatus: 'normal',
            },
            { transaction }
          );

          serial.status = 'reserved';
          serial.note = `[GIỮ CHỖ ONLINE FIFO] Đơn #${order.orderCode} - Chờ thủ kho đối chiếu nắp lưng`;
          await serial.save({ transaction });
        }
      }
    }

    // Nếu có mã giảm giá được áp dụng: ghi order_vouchers, tăng used_count, cập nhật user_vouchers
    if (appliedVoucher && discountAmount > 0) {
      await OrderVoucher.create(
        {
          orderId: order.id,
          voucherId: appliedVoucher.id,
          discountAmount,
        },
        { transaction }
      );

      appliedVoucher.usedCount = (appliedVoucher.usedCount || 0) + 1;
      await appliedVoucher.save({ transaction });

      if (userId) {
        const userVoucher = await UserVoucher.findOne({
          where: {
            userId,
            voucherId: appliedVoucher.id,
            status: 'saved',
          },
          transaction,
        });

        if (userVoucher) {
          userVoucher.status = 'used';
          userVoucher.usedAt = new Date();
          await userVoucher.save({ transaction });
        }
      }
    }

    // Ghi nhận dòng tiền thanh toán (Hỗ trợ Thanh toán hỗn hợp: 10tr Tiền mặt + 2tr Chuyển khoản)
    if (resolvedPaymentStatus === 'paid') {
      if (payments && Array.isArray(payments) && payments.length > 0) {
        const totalPaidAmount = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        if (Math.abs(totalPaidAmount - Number(order.tongTienDonHang)) > 100) {
          const error = new Error(
            `Tổng tiền thanh toán (${totalPaidAmount.toLocaleString('vi-VN')}₫) không khớp tổng đơn hàng (${Number(order.tongTienDonHang).toLocaleString('vi-VN')}₫).`
          );
          error.statusCode = 400;
          throw error;
        }
        for (const p of payments) {
          await PaymentTransaction.create(
            {
              orderId: order.id,
              shiftId: resolvedShiftId,
              processedByAdminId: saleStaffId,
              transactionType: 'in',
              paymentMethod: p.method,
              amount: Number(p.amount),
              referenceCode: p.referenceCode || null,
              note: p.note || `Thanh toán ${p.method} cho đơn hàng ${order.orderCode}`,
            },
            { transaction }
          );
        }
      } else {
        // Mặc định tạo 1 bản ghi payment_transaction theo finalPaymentMethod
        const methodForRecord = finalPaymentMethod === 'mixed' ? 'cash' : finalPaymentMethod;
        await PaymentTransaction.create(
          {
            orderId: order.id,
            shiftId: resolvedShiftId,
            processedByAdminId: saleStaffId,
            transactionType: 'in',
            paymentMethod: methodForRecord,
            amount: tongTienDonHang,
            note: `Thanh toán trọn gói cho đơn hàng ${order.orderCode}`,
          },
          { transaction }
        );
      }
    }

    // Nếu đơn hàng ngay lúc tạo đã là 'completed' (như đơn POS tại quầy thanh toán xong)
    if (order.orderStatus === 'completed' && order.userId) {
      await checkAndRankUpUser(order.userId, order.tongTienDonHang, transaction);
    }

    await transaction.commit();

    // Phát sự kiện Realtime sau khi transaction tạo đơn commit xong
    emitAdminEvent({
      topic: 'orders',
      action: 'created',
      entityId: order.id,
      summary: `Đơn hàng mới #${order.orderCode}`,
      positions: ['sales', 'warehouse'],
      actorAdminId: saleStaffId || null,
    });
    emitAdminEvent({
      topic: 'inventory',
      action: 'reserved',
      entityId: order.id,
      positions: ['warehouse'],
      actorAdminId: saleStaffId || null,
    });
    if (order.orderStatus === 'completed') {
      emitAdminEvent({
        topic: 'shifts',
        action: 'updated',
        entityId: order.shiftId || order.id,
        positions: ['sales'],
        actorAdminId: saleStaffId || null,
      });
    }

    // Ghi nhận nhật ký kiểm toán cho đơn hàng mới
    try {
      const isPos = banOnlineHoacOffline === 'offline';
      const typeTag = isPos ? '[ĐƠN POS TẠI QUẦY]' : '[ĐƠN ONLINE]';
      const methodLabelMap = {
        cash: 'Tiền mặt',
        bank_transfer: 'Chuyển khoản',
        cod: 'COD',
        vnpay: 'VNPay QR',
        credit_card: 'Quẹt POS thẻ',
        mixed: 'Hỗn hợp (Tiền mặt + CK)',
      };
      const methodText = methodLabelMap[finalPaymentMethod] || finalPaymentMethod;
      const amountFmt = new Intl.NumberFormat('vi-VN').format(tongTienDonHang) + '₫';
      const staffInfo = saleStaffId ? `Nhân viên #${saleStaffId}` : (userId ? `Khách hàng #${userId}` : 'Khách vãng lai');

      await recordAuditLog({
        actorType: saleStaffId ? 'admin' : (userId ? 'user' : 'system'),
        actorId: saleStaffId || userId || null,
        action: 'insert',
        tableName: 'orders',
        recordId: order.id,
        ipAddress: ipAddr,
        note: `${typeTag} Tạo đơn #${order.orderCode} - Tổng: ${amountFmt} - HTTT: ${methodText} - Trạng thái: ${orderStatus} (${staffInfo})`,
      });
    } catch (auditErr) {
      console.warn('[Audit Log Warning] Lỗi ghi audit log đơn hàng:', auditErr.message);
    }

    const savedOrder = await getOrderById(order.id);

    // 1. Tạo link thanh toán VNPay nếu khách chọn phương thức vnpay
    let paymentUrl = null;
    if (finalPaymentMethod === 'vnpay' && resolvedPaymentStatus !== 'paid') {
      try {
        paymentUrl = vnpayService.createPaymentUrl({
          orderId: order.id,
          amount: order.tongTienDonHang,
          orderInfo: `Thanh toan don hang ${order.orderCode} tai ChronoLuxe`,
          ipAddr,
          bankCode: '',
        });
      } catch (err) {
        console.warn('[VNPay Service Warning]:', err.message);
      }
    }

    // 2. Gửi email xác nhận đơn hàng không đồng bộ (an toàn tuyệt đối)
    try {
      if (savedOrder && savedOrder.user?.email) {
        emailService.sendOrderConfirmationEmail(savedOrder).catch((err) => {
          console.warn('[Email Warning]:', err.message);
        });
      }
    } catch (err) {
      console.warn('[Email Warning]:', err.message);
    }

    return {
      order: savedOrder,
      paymentUrl,
    };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Tự động gắp số Seri khả dụng trong tủ Vault theo cơ chế FIFO (nhập trước xuất trước)
 * và giữ chỗ (reserved) cho các sản phẩm trong đơn hàng online chưa có Seri
 */
export const allocateSerialsForOrder = async (orderId) => {
  try {
    const order = await Order.findByPk(orderId, {
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: SerialNumber, as: 'serials' }],
        },
      ],
    });

    if (!order || ['cancelled', 'completed', 'delivered'].includes(order.orderStatus)) return;

    for (const item of order.items || []) {
      const currentSerialsCount = (item.serials || []).length;
      const needed = (item.quantity || 1) - currentSerialsCount;
      if (needed > 0) {
        const availableSerials = await SerialNumber.findAll({
          where: {
            variantId: item.variantId,
            status: 'available',
          },
          order: [['createdAt', 'ASC']],
          limit: needed,
        });

        for (const serial of availableSerials) {
          await OrderItemSerial.create({
            orderItemId: item.id,
            serialNumberId: serial.id,
            serialNumberSnapshot: serial.serialNumber,
            warehouseStaffId: null,
            handoverToSaleAt: null,
            saleConfirmedReceived: false,
            itemStatus: 'normal',
          });

          serial.status = 'reserved';
          serial.note = `[GIỮ CHỖ ONLINE FIFO] Đơn #${order.orderCode} - Chờ thủ kho đối chiếu nắp lưng`;
          await serial.save();
        }
      }
    }
  } catch (err) {
    console.error(`[Allocate Serials Error] Đơn #${orderId}:`, err);
  }
};

export const getOrders = async (query = {}, reqUser = null) => {
  const {
    page = 1,
    limit = 20,
    status,
    paymentStatus,
    banOnlineHoacOffline,
    search,
    shiftId,
  } = query;

  const where = {};

  // BẢO MẬT ĐA NGƯỜI DÙNG: Khách hàng chỉ xem được đơn hàng của chính tài khoản mình
  const isStaffOrAdmin = reqUser && (
    reqUser.userType === 'admin' ||
    reqUser.role === 'admin' ||
    reqUser.role === 'staff' ||
    Boolean(reqUser.position)
  );

  if (!isStaffOrAdmin) {
    if (reqUser && reqUser.id) {
      where.userId = reqUser.id;
    } else {
      return {
        orders: [],
        pagination: {
          total: 0,
          page: Number(page),
          limit: Number(limit),
          totalPages: 0,
        },
      };
    }
  }

  if (status) {
    where.orderStatus = status;
  }

  if (paymentStatus) {
    where.paymentStatus = paymentStatus;
  }

  if (banOnlineHoacOffline) {
    where.banOnlineHoacOffline = banOnlineHoacOffline;
  }

  if (shiftId) {
    where.shiftId = shiftId;
  }

  if (search) {
    where.orderCode = { [Op.like]: `%${search}%` };
  }

  const offset = (Number(page) - 1) * Number(limit);

  const { count, rows } = await Order.findAndCountAll({
    where,
    limit: Number(limit),
    offset: Number(offset),
    order: [['id', 'DESC']],
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
        include: [{ model: MemberTier, as: 'tier' }],
      },
      {
        model: UserAddress,
        as: 'address',
      },
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl'],
              },
            ],
          },
          {
            model: SerialNumber,
            as: 'serials',
            attributes: ['id', 'serialNumber', 'status', 'location'],
          },
          {
            model: ProductReview,
            as: 'review',
            required: false,
          },
        ],
      },
      {
        model: OrderVoucher,
        as: 'orderVouchers',
        include: [
          {
            model: Voucher,
            as: 'voucher',
            attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
          },
        ],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
      },
      {
        model: Shipment,
        as: 'shipment',
      },
      {
        model: Warranty,
        as: 'warranties',
      },
    ],
  });

  // Tự động kiểm tra và liên kết địa chỉ cho các đơn hàng chưa có userAddressId
  for (const ord of rows) {
    if (!ord.userAddressId && ord.userId) {
      const uAddr = await UserAddress.findOne({
        where: { userId: ord.userId },
        order: [['isDefault', 'DESC'], ['id', 'DESC']],
      });
      if (uAddr) {
        ord.userAddressId = uAddr.id;
        if (!ord.shippingAddressSnapshot) {
          ord.shippingAddressSnapshot = {
            receiverName: uAddr.receiverName,
            phone: uAddr.phone,
            address: uAddr.address,
          };
        }
        await ord.save();
        ord.address = uAddr;
      }
    }
  }

  return {
    orders: rows,
    pagination: {
      totalItems: count,
      totalPages: Math.ceil(count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

export const getOrderById = async (orderId, reqUser = null) => {
  const where = { id: orderId };

  // Nếu có truyền thông tin người dùng (kiểm tra quyền truy cập)
  if (reqUser) {
    const isStaffOrAdmin = (
      reqUser.userType === 'admin' ||
      reqUser.role === 'admin' ||
      reqUser.role === 'staff' ||
      Boolean(reqUser.position)
    );

    // Khách hàng thông thường chỉ được xem đơn hàng của chính tài khoản mình
    if (!isStaffOrAdmin) {
      if (!reqUser.id) return null;
      where.userId = reqUser.id;
    }
  }

  const order = await Order.findOne({
    where,
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
        include: [{ model: MemberTier, as: 'tier' }],
      },
      {
        model: UserAddress,
        as: 'address',
      },
      {
        model: Admin,
        as: 'saleStaff',
        attributes: ['id', 'staffCode', 'name', 'email'],
      },
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl'],
              },
            ],
          },
          {
            model: SerialNumber,
            as: 'serials',
            attributes: ['id', 'serialNumber', 'status', 'location'],
          },
          {
            model: ProductReview,
            as: 'review',
            required: false,
          },
        ],
      },
      {
        model: OrderVoucher,
        as: 'orderVouchers',
        include: [
          {
            model: Voucher,
            as: 'voucher',
            attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
          },
        ],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
      },
      {
        model: Shipment,
        as: 'shipment',
      },
      {
        model: Warranty,
        as: 'warranties',
      },
      {
        model: OrderReturn,
        as: 'returns',
      },
    ],
  });

  // Tự động liên kết địa chỉ cho các đơn hàng chưa có userAddressId nếu user có sẵn địa chỉ
  if (order && !order.userAddressId && order.userId) {
    const userAddr = await UserAddress.findOne({
      where: { userId: order.userId },
      order: [['isDefault', 'DESC'], ['id', 'DESC']],
    });
    if (userAddr) {
      order.userAddressId = userAddr.id;
      if (!order.shippingAddressSnapshot) {
        order.shippingAddressSnapshot = {
          receiverName: userAddr.receiverName,
          phone: userAddr.phone,
          address: userAddr.address,
        };
      }
      await order.save();
      order.address = userAddr;
    }
  }

  // Tự động kiểm tra nếu đơn hàng online trả trước đã quá hạn 15 phút chưa thanh toán thì tự động hủy
  if (
    order &&
    order.banOnlineHoacOffline === 'online' &&
    order.orderStatus === 'pending' &&
    order.paymentStatus === 'unpaid' &&
    ['vnpay', 'bank_transfer', 'card', 'momo'].includes(order.paymentMethod) &&
    new Date(order.createdAt).getTime() <= Date.now() - 15 * 60 * 1000
  ) {
    try {
      await cancelOrder(order.id, { reason: 'Hệ thống tự động hủy do quá hạn thanh toán online (15 phút)' });
      order.orderStatus = 'cancelled';
    } catch (cancelErr) {
      console.warn('[AutoCancel OnDemand Warning]', cancelErr.message);
    }
  }

  // Tự động kiểm tra và gán số Seri giữ chỗ cho các đơn hàng chưa có Seri
  if (order && ['pending', 'confirmed', 'packing'].includes(order.orderStatus)) {
    let hasMissingSerial = false;
    for (const item of order.items || []) {
      if (!item.serials || item.serials.length < (item.quantity || 1)) {
        hasMissingSerial = true;
        break;
      }
    }
    if (hasMissingSerial) {
      await allocateSerialsForOrder(order.id);
      return await Order.findOne({
        where,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'phone', 'tierId', 'totalSpending'],
            include: [{ model: MemberTier, as: 'tier' }],
          },
          {
            model: UserAddress,
            as: 'address',
          },
          {
            model: Admin,
            as: 'saleStaff',
            attributes: ['id', 'staffCode', 'name', 'email'],
          },
          {
            model: OrderItem,
            as: 'items',
            include: [
              {
                model: ProductVariant,
                as: 'variant',
                include: [
                  {
                    model: Product,
                    as: 'product',
                    attributes: ['id', 'name', 'slug', 'imageUrl'],
                  },
                ],
              },
              {
                model: SerialNumber,
                as: 'serials',
                attributes: ['id', 'serialNumber', 'status', 'location'],
              },
              {
                model: ProductReview,
                as: 'review',
                required: false,
              },
            ],
          },
          {
            model: OrderVoucher,
            as: 'orderVouchers',
            include: [
              {
                model: Voucher,
                as: 'voucher',
                attributes: ['id', 'code', 'discountType', 'discountValue', 'applicableChannel'],
              },
            ],
          },
          {
            model: PaymentTransaction,
            as: 'paymentTransactions',
          },
          {
            model: Shipment,
            as: 'shipment',
          },
          {
            model: Warranty,
            as: 'warranties',
          },
          {
            model: OrderReturn,
            as: 'returns',
          },
        ],
      });
    }
  }

  return order;
};

export const updateOrderStatus = async (orderId, { orderStatus, paymentStatus }, reqUser = null) => {
  const order = await Order.findByPk(orderId);
  if (!order) return null;

  // PHÂN QUYỀN DUYỆT ĐƠN: Thủ kho KHÔNG được duyệt đơn tiếp nhận (confirmed)
  if (orderStatus === 'confirmed' && reqUser?.position === 'warehouse') {
    const error = new Error('Nhân viên kho không có thẩm quyền duyệt đơn. Vui lòng để Quản lý hoặc Thu ngân/Sales duyệt tiếp nhận.');
    error.statusCode = 403;
    throw error;
  }

  // PHÂN QUYỀN ĐÓNG GÓI & VẬN CHUYỂN: Thu ngân / Sales KHÔNG được chuyển đơn sang 'packing' hoặc 'shipping'
  if ((orderStatus === 'packing' || orderStatus === 'shipping') && reqUser?.position === 'sales') {
    const error = new Error('Thu ngân không có thẩm quyền đóng gói hoặc xuất vận chuyển. Khâu này do Bộ phận Kho phụ trách.');
    error.statusCode = 403;
    throw error;
  }

  // PHÂN QUYỀN THU TIỀN: Thủ kho KHÔNG được xác nhận đã thu tiền
  if (paymentStatus === 'paid' && reqUser?.position === 'warehouse') {
    const error = new Error('Nhân viên kho không có thẩm quyền xác nhận thu tiền đơn hàng.');
    error.statusCode = 403;
    throw error;
  }

  // CHẶN CHUYỂN TRẠNG THÁI NGƯỢC / BẤT HỢP LỆ
  if (orderStatus && orderStatus !== order.orderStatus) {
    if (['cancelled', 'returned'].includes(order.orderStatus)) {
      const error = new Error(`Đơn hàng đã ở trạng thái '${order.orderStatus}', không thể chuyển sang '${orderStatus}'.`);
      error.statusCode = 400;
      throw error;
    }
    if (order.orderStatus === 'completed' && orderStatus === 'cancelled') {
      const error = new Error('Đơn hàng đã hoàn tất bàn giao, không thể chuyển sang hủy. Vui lòng lập phiếu đổi trả.');
      error.statusCode = 400;
      throw error;
    }
  }

  // BẢO VỆ TÀI SẢN BOUTIQUE: Đối với đơn trả trước trực tuyến (VNPay, Thẻ, Chuyển khoản, MoMo), BẮT BUỘC phải thanh toán xong ('paid') mới được phép duyệt hoặc xuất kho
  const isPrepaid = ['vnpay', 'card', 'credit_card', 'bank_transfer', 'momo'].includes(order.paymentMethod);
  const targetPaymentStatus = paymentStatus || order.paymentStatus;
  if (['confirmed', 'packing', 'shipping'].includes(orderStatus) && isPrepaid && targetPaymentStatus !== 'paid') {
    const error = new Error('Đơn hàng thanh toán trực tuyến chưa hoàn tất thanh toán (hoặc khách đã hủy giao dịch). Không thể duyệt đơn xuất kho.');
    error.statusCode = 400;
    throw error;
  }

  const previousStatus = order.orderStatus;
  const previousPaymentStatus = order.paymentStatus;

  if (orderStatus) {
    order.orderStatus = orderStatus;
    // Ghi lại ID của nhân viên duyệt đơn (Quản lý hoặc Thu ngân/Sales)
    if (orderStatus === 'confirmed' && reqUser?.id) {
      if (!order.saleStaffId) order.saleStaffId = reqUser.id;
    }
  }
  if (paymentStatus) order.paymentStatus = paymentStatus;

  await order.save();

  // Luồng 5: Kích hoạt thăng hạng khi trạng thái chuyển sang 'completed'
  if (orderStatus === 'completed' && previousStatus !== 'completed' && order.userId) {
    try {
      await checkAndRankUpUser(order.userId, order.tongTienDonHang);
    } catch (crmErr) {
      console.error('[CRM Rank-up Error]', crmErr);
    }
  }

  // Luồng 6: Tự động kích hoạt thẻ bảo hành điện tử chính hãng khi đơn hàng bàn giao hoàn tất (completed)
  if (orderStatus === 'completed' && previousStatus !== 'completed') {
    try {
      await autoActivateOrderWarranties(order.id);
    } catch (wrtErr) {
      console.error('[Warranty Auto-Activation Error]', wrtErr);
    }
  }

  // Luồng 4: Nếu chuyển sang cancelled, giải phóng serial giữ chỗ, hủy vận đơn & hoàn mã voucher
  if (orderStatus === 'cancelled' && previousStatus !== 'cancelled') {
    try {
      await Shipment.update({ status: 'cancelled' }, { where: { orderId: order.id } });
      const itemsToRelease = await OrderItem.findAll({
        where: { orderId: order.id },
        include: [{ model: SerialNumber, as: 'serials' }],
      });
      for (const item of itemsToRelease) {
        for (const s of item.serials || []) {
          if (s.status === 'reserved') {
            await SerialNumber.update(
              { status: 'available', note: `[GIẢI PHÓNG HÀNG] Đơn #${order.orderCode} bị hủy` },
              { where: { id: s.id, status: 'reserved' } }
            );
          }
        }
      }
      await refundOrderVouchers(order.id);
    } catch (refundErr) {
      console.error('[Cancel Release/Voucher Refund Error]', refundErr);
    }
  }

  // Ghi nhận nhật ký kiểm toán cập nhật đơn hàng
  try {
    const changes = [];
    if (orderStatus && orderStatus !== previousStatus) {
      changes.push(`Trạng thái: ${previousStatus} ➔ ${orderStatus}`);
    }
    if (paymentStatus && paymentStatus !== previousPaymentStatus) {
      changes.push(`Thanh toán: ${previousPaymentStatus} ➔ ${paymentStatus}`);
    }
    if (changes.length > 0) {
      const staffName = reqUser?.name || (reqUser?.id ? `Nhân viên #${reqUser.id}` : 'Hệ thống');
      const posTag = reqUser?.position ? ` [${reqUser.position}]` : '';
      await recordAuditLog({
        actorType: reqUser?.userType === 'admin' || reqUser?.position ? 'admin' : (reqUser?.id ? 'user' : 'system'),
        actorId: reqUser?.id || null,
        action: 'update',
        tableName: 'orders',
        recordId: order.id,
        note: `Cập nhật đơn #${order.orderCode}: ${changes.join(' | ')} bởi ${staffName}${posTag}`,
      });
    }
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log cập nhật đơn hàng:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'orders',
    action: 'status_updated',
    entityId: order.id,
    summary: `Cập nhật đơn #${order.orderCode} (${order.orderStatus})`,
    positions: ['sales', 'warehouse'],
    actorAdminId: reqUser?.id || null,
  });
  if (orderStatus === 'packing' || orderStatus === 'cancelled') {
    emitAdminEvent({
      topic: 'inventory',
      action: orderStatus,
      entityId: order.id,
      positions: ['warehouse'],
      actorAdminId: reqUser?.id || null,
    });
  }

  return await getOrderById(order.id, reqUser);
};

export const createOrderReturn = async (
  {
    orderId,
    oldSerialNumberId,
    newSerialNumberId,
    reason,
    phanTramKhauTru = 20.0,
    returnType = 'exchange',
  },
  reqUser = null
) => {
  const order = await Order.findByPk(orderId);
  if (!order) {
    const error = new Error('Đơn hàng không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  const isStaffOrAdmin =
    reqUser &&
    (reqUser.userType === 'admin' ||
      reqUser.role === 'admin' ||
      reqUser.role === 'staff' ||
      Boolean(reqUser.position));

  if (!isStaffOrAdmin && Number(order.userId) !== Number(reqUser?.id)) {
    const error = new Error('Bạn không có quyền gửi yêu cầu đổi/trả cho đơn hàng này');
    error.statusCode = 403;
    throw error;
  }

  if (order.orderStatus !== 'completed') {
    const error = new Error('Chỉ đơn hàng đã bàn giao hoàn tất mới có thể yêu cầu đổi/trả');
    error.statusCode = 400;
    throw error;
  }

  if (!['exchange', 'refund'].includes(returnType)) {
    const error = new Error('Loại yêu cầu đổi/trả không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const orderItemMatch = await OrderItemSerial.findOne({
    where: { serialNumberId: oldSerialNumberId },
    include: [
      {
        model: OrderItem,
        as: 'orderItem',
        where: { orderId: order.id },
        required: true,
      },
    ],
  });
  if (!orderItemMatch) {
    const error = new Error('Số serial sản phẩm không thuộc đơn hàng này');
    error.statusCode = 400;
    throw error;
  }

  const existingReturn = await OrderReturn.findOne({
    where: {
      oldSerialNumberId,
      status: { [Op.in]: ['pending_inspection', 'pending_admin_approval', 'approved', 'completed'] },
    },
  });
  if (existingReturn) {
    const error = new Error(`Số serial này đã có yêu cầu đổi trả #${existingReturn.id} (${existingReturn.status})`);
    error.statusCode = 400;
    throw error;
  }

  const orderReturn = await OrderReturn.create({
    orderId: order.id,
    oldSerialNumberId,
    newSerialNumberId: newSerialNumberId || null,
    reason,
    phanTramKhauTru: isStaffOrAdmin ? phanTramKhauTru : 20.0,
    returnType,
    status: 'pending_inspection',
  });

  emitAdminEvent({
    topic: 'returns',
    action: 'created',
    entityId: orderReturn.id,
    summary: `Yêu cầu đổi trả mới #${orderReturn.id} từ đơn #${order.orderCode}`,
    positions: ['technician', 'sales'],
  });

  return orderReturn;
};

export const createOrUpdateShipment = async (orderId, shipmentData) => {
  const existing = await Shipment.findOne({ where: { orderId } });
  if (existing) {
    await existing.update(shipmentData);
    return existing;
  }
  return await Shipment.create({
    ...shipmentData,
    orderId,
  });
};

export const retryOrderPayment = async (orderId, { paymentMethod, ipAddr = '127.0.0.1' }, reqUser = null) => {
  const order = await getOrderById(orderId, reqUser);
  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }
  if (order.orderStatus === 'cancelled' || order.orderStatus === 'returned') {
    const error = new Error('Đơn hàng đã hủy hoặc đã trả hàng, không thể thanh toán lại');
    error.statusCode = 400;
    throw error;
  }
  if (order.paymentStatus === 'paid') {
    const error = new Error('Đơn hàng đã được thanh toán thành công, không thể thanh toán lại');
    error.statusCode = 400;
    throw error;
  }

  const chosenMethod = String(paymentMethod || order.paymentMethod).toLowerCase();
  if (!['vnpay', 'cod'].includes(chosenMethod)) {
    const error = new Error('Phương thức thanh toán lại không hợp lệ (chỉ hỗ trợ VNPay hoặc COD)');
    error.statusCode = 400;
    throw error;
  }
  const orderAddrLower = String(order.shippingAddressSnapshot?.address || '').toLowerCase();
  const isBoutiquePickup = orderAddrLower.includes('boutique') || orderAddrLower.includes('119 cao xuân dục');
  if (order.banOnlineHoacOffline === 'online' && chosenMethod === 'cod' && !isBoutiquePickup && Number(order.tongTienDonHang || 0) > 50000000) {
    const error = new Error('Đơn hàng giao tận nơi trên 50.000.000 VNĐ vượt hạn mức thu hộ COD của GHN. Vui lòng chọn thanh toán qua VNPay.');
    error.statusCode = 400;
    throw error;
  }
  if (chosenMethod !== order.paymentMethod) {
    order.paymentMethod = chosenMethod;
    await order.save();
  }

  let paymentUrl = null;
  if (chosenMethod === 'vnpay') {
    paymentUrl = vnpayService.createPaymentUrl({
      orderId: order.id,
      amount: order.tongTienDonHang,
      orderInfo: `Thanh toan lai don hang luxury ${order.orderCode}`,
      ipAddr,
      bankCode: '',
    });
  }

  return {
    order,
    paymentMethod: chosenMethod,
    paymentUrl,
  };
};

export const cancelOrder = async (orderId, { reason = '' } = {}, reqUser = null) => {
  return await sequelize.transaction(async (transaction) => {
    const where = { id: orderId };
    const isStaffOrAdmin = reqUser && (
      reqUser.userType === 'admin' ||
      reqUser.role === 'admin' ||
      reqUser.role === 'staff' ||
      Boolean(reqUser.position)
    );

    if (!isStaffOrAdmin) {
      if (!reqUser || !reqUser.id) {
        const error = new Error('Không tìm thấy đơn hàng hoặc Quý khách không có quyền hủy đơn này');
        error.statusCode = 404;
        throw error;
      }
      where.userId = reqUser.id;
    }

    const order = await Order.findOne({
      where,
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!order) {
      const error = new Error('Không tìm thấy đơn hàng hoặc Quý khách không có quyền hủy đơn này');
      error.statusCode = 404;
      throw error;
    }

    // Điều kiện: Đơn hàng chưa giao cho shipper (phải ở trạng thái pending)
    if (order.orderStatus !== 'pending') {
      const error = new Error(
        `Không thể hủy đơn hàng này vì đơn đã được chuyển sang trạng thái '${order.orderStatus}' (đã duyệt hoặc bàn giao đóng gói/vận chuyển). Vui lòng liên hệ Hotline Concierge để được hỗ trợ.`
      );
      error.statusCode = 400;
      throw error;
    }

    // Khách hàng không thể tự hủy đơn trực tuyến nếu đơn đã thanh toán thành công
    if (!isStaffOrAdmin && order.paymentStatus === 'paid') {
      const error = new Error(
        'Đơn hàng đã được thanh toán thành công. Để hủy đơn và yêu cầu hoàn tiền, Quý khách vui lòng liên hệ Hotline Concierge để được bộ phận Kế toán đối soát hỗ trợ hoàn tiền.'
      );
      error.statusCode = 400;
      throw error;
    }

    order.orderStatus = 'cancelled';
    await order.save({ transaction });

    // Cập nhật shipment status sang cancelled nếu có
    await Shipment.update({ status: 'cancelled' }, { where: { orderId: order.id }, transaction });

    // Giải phóng số Seri đang giữ chỗ (reserved) nếu đơn hàng bị hủy
    const cancelledItems = await OrderItem.findAll({
      where: { orderId: order.id },
      include: [{ model: SerialNumber, as: 'serials' }],
      transaction,
    });
    for (const itm of cancelledItems) {
      for (const s of itm.serials || []) {
        if (s.status === 'reserved') {
          s.status = 'available';
          s.note = `[GIẢI PHÓNG HÀNG] Đơn #${order.orderCode} bị hủy`;
          await s.save({ transaction });
        }
      }
    }

    // Hoàn trả voucher & bật lại UserVoucher trong ví khách nếu có sử dụng
    await refundOrderVouchers(order.id, transaction).catch((err) => {
      console.warn('[CancelOrder Voucher Refund Warning]:', err.message);
    });

    // Ghi Audit Log hệ thống chuẩn
    try {
      const actorName = reqUser?.name || (isStaffOrAdmin ? `Nhân viên #${reqUser.id}` : `Khách hàng #${reqUser?.id || 'N/A'}`);
      await recordAuditLog({
        actorType: isStaffOrAdmin ? 'admin' : 'user',
        actorId: reqUser?.id || null,
        action: 'update',
        tableName: 'orders',
        recordId: order.id,
        note: `${actorName} đã hủy đơn hàng #${order.orderCode}. Lý do: ${reason || 'Không cung cấp'}`,
      });
    } catch (auditErr) {
      console.warn('[Audit Log Warning] Lỗi ghi audit log hủy đơn hàng:', auditErr.message);
    }

    emitAdminEvent({
      topic: 'orders',
      action: 'cancelled',
      entityId: order.id,
      summary: `Hủy đơn #${order.orderCode}`,
      positions: ['sales', 'warehouse'],
      actorAdminId: reqUser?.id || null,
    });
    emitAdminEvent({
      topic: 'inventory',
      action: 'released',
      entityId: order.id,
      positions: ['warehouse'],
      actorAdminId: reqUser?.id || null,
    });

    return order;
  });
};

/**
 * Tự động kích hoạt thẻ bảo hành điện tử chính hãng khi đơn hàng bàn giao hoàn tất (completed)
 */
export const autoActivateOrderWarranties = async (orderId) => {
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
          {
            model: SerialNumber,
            as: 'serials',
            through: { attributes: [] },
          },
        ],
      },
      { model: User, as: 'user' },
    ],
  });

  if (!order) return [];

  const activatedWarranties = [];

  for (const item of order.items || []) {
    const prod = item.variant?.product;
    const warrantyMonths = prod?.warrantyMonths || 60; // 5 năm bảo hành chính hãng BRU_WATCH
    const startDate = new Date();
    const endDate = new Date(startDate); endDate.setMonth(endDate.getMonth() + Number(warrantyMonths));

    for (const serial of item.serials || []) {
      let warranty = await Warranty.findOne({
        where: {
          serialNumberId: serial.id,
          orderId: order.id,
        },
      });

      if (!warranty) {
        warranty = await Warranty.create({
          serialNumberId: serial.id,
          userId: order.userId || null,
          orderId: order.id,
          cardCode: `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`,
          startDate,
          ngayHetBaoHanh: endDate,
          status: 'active',
          activatedAt: new Date(),
        });
      } else {
        warranty.status = 'active';
        warranty.startDate = startDate;
        warranty.ngayHetBaoHanh = endDate;
        warranty.activatedAt = new Date();
        await warranty.save();
      }

      activatedWarranties.push(warranty);
    }
  }

  return activatedWarranties;
};

/**
 * Kho đóng gói đơn hàng & gán số Seri thực tế kiểm định niêm phong
 */
export const warehousePackOrder = async (orderId, { itemSerials }, warehouseStaffId = null, reqUser = null) => {
  if (reqUser?.position === 'sales') {
    const error = new Error('Thu ngân không có thẩm quyền đóng gói đơn hàng. Khâu này do Bộ phận Kho phụ trách.');
    error.statusCode = 403;
    throw error;
  }
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
      },
    ],
  });

  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  // BẢO VỆ TÀI SẢN BOUTIQUE: Đơn trả trước trực tuyến bắt buộc phải thanh toán thành công mới được gắp số seri xuất kho
  const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(order.paymentMethod);
  if (isPrepaid && order.paymentStatus !== 'paid') {
    const error = new Error('Đơn hàng thanh toán trực tuyến chưa hoàn tất thanh toán (hoặc đã bị hủy). Không thể gắp số seri đóng gói xuất kho!');
    error.statusCode = 400;
    throw error;
  }

  if (!Array.isArray(itemSerials) || itemSerials.length === 0) {
    const error = new Error('Vui lòng chọn mã số Serial đồng hồ để đóng gói');
    error.statusCode = 400;
    throw error;
  }

  // Nhóm các số serial theo từng orderItemId để hỗ trợ trường hợp 1 sản phẩm mua nhiều số lượng (quantity > 1)
  const submittedByItem = {};
  for (const { orderItemId, serialId } of itemSerials) {
    const oId = Number(orderItemId);
    const sId = Number(serialId);
    if (!oId || !sId) continue;
    if (!submittedByItem[oId]) {
      submittedByItem[oId] = [];
    }
    if (!submittedByItem[oId].includes(sId)) {
      submittedByItem[oId].push(sId);
    }
  }

  for (const [orderItemIdStr, newSerialIds] of Object.entries(submittedByItem)) {
    const orderItemId = Number(orderItemIdStr);
    const orderItem = order.items?.find((i) => i.id === orderItemId);
    if (!orderItem) continue;

    // 1. Kiểm tra các serial hiện tại của orderItem này:
    // Nếu có serial cũ không nằm trong danh sách mới (thủ kho đổi sang mã khác), giải phóng số Seri cũ
    const existingSerials = await OrderItemSerial.findAll({
      where: { orderItemId: orderItem.id },
    });

    for (const es of existingSerials) {
      if (!newSerialIds.includes(es.serialNumberId)) {
        const oldSerial = await SerialNumber.findByPk(es.serialNumberId);
        if (oldSerial && oldSerial.status === 'reserved') {
          oldSerial.status = 'available';
          oldSerial.note = `[HỦY GIỮ CHỖ] Thay thế bởi thủ kho đơn #${order.orderCode}`;
          await oldSerial.save();
        }
        await es.destroy();
      }
    }

    // 2. Xác nhận và gắn từng số serial mới
    for (const serialId of newSerialIds) {
      const serial = await SerialNumber.findByPk(serialId);
      if (!serial) {
        const error = new Error(`Không tìm thấy số Serial ID '${serialId}'`);
        error.statusCode = 404;
        throw error;
      }

      if (serial.status !== 'available' && serial.status !== 'sold' && serial.status !== 'reserved') {
        const error = new Error(`Số Serial ${serial.serialNumber} không ở trạng thái sẵn sàng để xuất kho`);
        error.statusCode = 400;
        throw error;
      }

      // Gắn vào OrderItemSerial hoặc cập nhật
      const [itemSerial] = await OrderItemSerial.findOrCreate({
        where: {
          orderItemId: orderItem.id,
          serialNumberId: serial.id,
        },
        defaults: {
          orderItemId: orderItem.id,
          serialNumberId: serial.id,
          serialNumberSnapshot: serial.serialNumber,
          warehouseStaffId,
          handoverToSaleAt: new Date(),
          saleConfirmedReceived: true,
          itemStatus: 'normal',
        },
      });

      itemSerial.warehouseStaffId = warehouseStaffId;
      itemSerial.handoverToSaleAt = new Date();
      itemSerial.saleConfirmedReceived = true;
      await itemSerial.save();

      // Cập nhật trạng thái Serial
      serial.status = 'sold';
      serial.location = 'warehouse';
      serial.warehouseConfirmedById = warehouseStaffId;
      serial.warehouseConfirmedAt = new Date();
      serial.note = `[ĐÃ ĐÓNG GÓI NIÊM PHONG XUẤT KHO] Đơn #${order.orderCode} - Thủ kho #${warehouseStaffId || 'Vault'}`;
      await serial.save();

      // Tạo sẵn thẻ bảo hành ở trạng thái pending_activation (sẽ tự active khi giao hàng thành công)
      if (order.userId) {
        const prod = orderItem.variant?.product;
        const warrantyMonths = prod?.warrantyMonths || 60;
        const startDate = new Date();
        const endDate = new Date(startDate); endDate.setMonth(endDate.getMonth() + Number(warrantyMonths));
        const cardCode = `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

        await Warranty.findOrCreate({
          where: {
            serialNumberId: serial.id,
            orderId: order.id,
          },
          defaults: {
            serialNumberId: serial.id,
            userId: order.userId,
            orderId: order.id,
            cardCode,
            startDate,
            ngayHetBaoHanh: endDate,
            status: 'pending_activation',
          },
        });
      }
    }
  }

  // Cập nhật trạng thái đơn hàng là packing
  order.orderStatus = 'packing';
  await order.save();

  emitAdminEvent({
    topic: 'orders',
    action: 'packed',
    entityId: order.id,
    summary: `Kho đã đóng gói đơn #${order.orderCode}`,
    positions: ['sales', 'warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });
  emitAdminEvent({
    topic: 'inventory',
    action: 'packed',
    entityId: order.id,
    positions: ['warehouse', 'sales'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });

  return await getOrderById(order.id);
};

/**
 * Kho xác nhận nắp lưng cho 1 chiếc máy đơn lẻ trong đơn hàng
 */
export const confirmSingleSerial = async (orderId, { orderItemId, serialId, oldSerialId }, warehouseStaffId = null, reqUser = null) => {
  if (reqUser?.position === 'sales') {
    const error = new Error('Thu ngân không có thẩm quyền đóng gói đơn hàng. Khâu này do Bộ phận Kho phụ trách.');
    error.statusCode = 403;
    throw error;
  }
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
      },
    ],
  });
  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  // BẢO VỆ TÀI SẢN BOUTIQUE: Đơn trả trước trực tuyến bắt buộc phải thanh toán thành công mới được gắp số seri
  const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(order.paymentMethod);
  if (isPrepaid && order.paymentStatus !== 'paid') {
    const error = new Error('Đơn hàng thanh toán trực tuyến chưa hoàn tất thanh toán. Không thể gắp số seri xuất kho!');
    error.statusCode = 400;
    throw error;
  }

  const orderItem = order.items?.find((i) => i.id === Number(orderItemId));
  if (!orderItem) {
    const error = new Error(`Không tìm thấy sản phẩm trong đơn hàng`);
    error.statusCode = 404;
    throw error;
  }

  // Nếu có oldSerialId khác serialId được chỉ định thay thế, giải phóng oldSerial
  if (oldSerialId && Number(oldSerialId) !== Number(serialId)) {
    const oldEs = await OrderItemSerial.findOne({
      where: { orderItemId: orderItem.id, serialNumberId: oldSerialId },
    });
    if (oldEs) {
      const oldSerial = await SerialNumber.findByPk(oldSerialId);
      if (oldSerial && (oldSerial.status === 'reserved' || oldSerial.status === 'sold')) {
        oldSerial.status = 'available';
        oldSerial.note = `[HỦY GIỮ CHỖ] Đổi sang Seri mới cho đơn #${order.orderCode}`;
        await oldSerial.save();
      }
      await oldEs.destroy();
    }
  }

  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) {
    const error = new Error(`Không tìm thấy số Serial ID '${serialId}'`);
    error.statusCode = 404;
    throw error;
  }

  if (serial.status !== 'available' && serial.status !== 'sold' && serial.status !== 'reserved') {
    const error = new Error(`Số Serial ${serial.serialNumber} không ở trạng thái sẵn sàng để xuất kho`);
    error.statusCode = 400;
    throw error;
  }

  const [itemSerial] = await OrderItemSerial.findOrCreate({
    where: {
      orderItemId: orderItem.id,
      serialNumberId: serial.id,
    },
    defaults: {
      orderItemId: orderItem.id,
      serialNumberId: serial.id,
      serialNumberSnapshot: serial.serialNumber,
      warehouseStaffId,
      handoverToSaleAt: new Date(),
      saleConfirmedReceived: true,
      itemStatus: 'normal',
    },
  });

  itemSerial.warehouseStaffId = warehouseStaffId;
  itemSerial.handoverToSaleAt = new Date();
  itemSerial.saleConfirmedReceived = true;
  await itemSerial.save();

  serial.status = 'sold';
  serial.location = 'warehouse';
  serial.warehouseConfirmedById = warehouseStaffId;
  serial.warehouseConfirmedAt = new Date();
  serial.note = `[ĐÃ ĐỐI CHIẾU KIỂM ĐỊNH NẮP LƯNG] Đơn #${order.orderCode} - Thủ kho #${warehouseStaffId || 'Vault'}`;
  await serial.save();

  // Tạo Warranty pending_activation nếu có userId
  if (order.userId) {
    const prod = orderItem.variant?.product;
    const warrantyMonths = prod?.warrantyMonths || 60;
    const startDate = new Date();
    const endDate = new Date(startDate); endDate.setMonth(endDate.getMonth() + Number(warrantyMonths));
    const cardCode = `WRT-${serial.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

    await Warranty.findOrCreate({
      where: {
        serialNumberId: serial.id,
        orderId: order.id,
      },
      defaults: {
        serialNumberId: serial.id,
        userId: order.userId,
        orderId: order.id,
        cardCode,
        startDate,
        ngayHetBaoHanh: endDate,
        status: 'pending_activation',
      },
    });
  }

  return await getOrderById(order.id);
};

/**
 * Kho xác nhận tổng kết toàn bộ số Seri máy và khóa đơn hàng sẵn sàng xuất GHN
 */
export const finalizeOrderPacking = async (orderId, warehouseStaffId = null, reqUser = null) => {
  if (reqUser?.position === 'sales') {
    const error = new Error('Thu ngân không có thẩm quyền đóng gói đơn hàng. Khâu này do Bộ phận Kho phụ trách.');
    error.statusCode = 403;
    throw error;
  }
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [{ model: SerialNumber, as: 'serials' }],
      },
    ],
  });
  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  // BẢO VỆ TÀI SẢN BOUTIQUE: Đơn trả trước trực tuyến bắt buộc phải thanh toán thành công mới được đóng gói
  const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(order.paymentMethod);
  if (isPrepaid && order.paymentStatus !== 'paid') {
    const error = new Error('Đơn hàng thanh toán trực tuyến chưa hoàn tất thanh toán. Không thể đóng gói xuất kho!');
    error.statusCode = 400;
    throw error;
  }

  // Kiểm tra đã đủ 100% serials xác nhận chưa
  let totalRequiredQty = 0;
  let totalConfirmedSerials = 0;
  for (const item of order.items || []) {
    totalRequiredQty += item.quantity || 1;
    const confirmedList = (item.serials || []).filter(
      (s) => s.status === 'sold' || s.OrderItemSerial?.saleConfirmedReceived
    );
    totalConfirmedSerials += confirmedList.length;
  }

  if (totalConfirmedSerials < totalRequiredQty) {
    const error = new Error(
      `Chưa đối chiếu đủ toàn bộ số Seri cỗ máy (${totalConfirmedSerials}/${totalRequiredQty}). Vui lòng xác nhận từng chiếc trước khi chốt tổng kết đóng gói.`
    );
    error.statusCode = 400;
    throw error;
  }

  order.orderStatus = 'packing';
  await order.save();

  emitAdminEvent({
    topic: 'orders',
    action: 'packing_finalized',
    entityId: order.id,
    positions: ['sales', 'warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });
  emitAdminEvent({
    topic: 'inventory',
    action: 'packing_finalized',
    entityId: order.id,
    positions: ['warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });

  return await getOrderById(order.id);
};

/**
 * Kho bấm "Xuất Sang GHN Express" (Tự động lấy thông tin địa chỉ & tiền COD đẩy sang GHN API)
 */
export const dispatchOrderToGHN = async (orderId, warehouseStaffId = null, approvedByAdminId = null, reqUser = null) => {
  if (reqUser?.position === 'sales') {
    const error = new Error('Thu ngân không có quyền xuất đơn sang GHN Express. Khâu này do Bộ phận Kho phụ trách.');
    error.statusCode = 403;
    throw error;
  }
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderItem,
        as: 'items',
        include: [
          {
            model: SerialNumber,
            as: 'serials',
            through: { attributes: [] },
          },
        ],
      },
      { model: UserAddress, as: 'address' },
      { model: User, as: 'user' },
      { model: Shipment, as: 'shipment' },
    ],
  });

  if (!order) {
    const error = new Error(`Không tìm thấy đơn hàng ID '${orderId}'`);
    error.statusCode = 404;
    throw error;
  }

  // BẢO VỆ TÀI SẢN BOUTIQUE: Đơn trả trước trực tuyến bắt buộc phải thanh toán thành công mới được xuất giao GHN
  const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(order.paymentMethod);
  if (isPrepaid && order.paymentStatus !== 'paid') {
    const error = new Error('Đơn hàng thanh toán trực tuyến chưa hoàn tất thanh toán (hoặc đã bị hủy). Tuyệt đối không thể xuất giao cho bưu cục GHN!');
    error.statusCode = 400;
    throw error;
  }

  // Kiểm tra số serial đã được gắn đủ cho các món hàng và ĐÃ ĐƯỢC THỦ KHO XÁC NHẬN CHƯA (status === 'sold')
  let totalRequiredQty = 0;
  let totalConfirmedSerials = 0;
  for (const item of order.items || []) {
    totalRequiredQty += item.quantity || 1;
    const confirmedList = (item.serials || []).filter(
      (s) => s.status === 'sold'
    );
    totalConfirmedSerials += confirmedList.length;
  }

  if (totalConfirmedSerials < totalRequiredQty) {
    const error = new Error(
      `Đơn hàng chưa được thủ kho kiểm tra & xác nhận đúng số Seri máy (${totalConfirmedSerials}/${totalRequiredQty}). Vui lòng bấm "Xác Nhận Đúng Seri" trước khi xuất sang bưu cục GHN.`
    );
    error.statusCode = 400;
    throw error;
  }

  // Lấy thông tin người nhận (Ưu tiên: UserAddress -> shippingAddressSnapshot -> Địa chỉ user gần nhất -> Showroom)
  let receiverName = order.address?.receiverName;
  let phone = order.address?.phone;
  let address = order.address?.address;

  if (order.shippingAddressSnapshot) {
    let snap = order.shippingAddressSnapshot;
    if (typeof snap === 'string') {
      try {
        snap = JSON.parse(snap);
      } catch {}
    }
    if (typeof snap === 'object' && snap !== null) {
      if (!receiverName) receiverName = snap.receiverName;
      if (!phone) phone = snap.phone;
      if (!address) address = snap.address;
    } else if (typeof snap === 'string') {
      if (!address) address = snap;
    }
  }

  if ((!address || !receiverName || !phone) && order.userId) {
    const userDefaultAddr = await UserAddress.findOne({
      where: { userId: order.userId },
      order: [['isDefault', 'DESC'], ['id', 'DESC']],
    });
    if (userDefaultAddr) {
      if (!receiverName) receiverName = userDefaultAddr.receiverName;
      if (!phone) phone = userDefaultAddr.phone;
      if (!address) address = userDefaultAddr.address;
      if (!order.userAddressId) {
        order.userAddressId = userDefaultAddr.id;
        order.shippingAddressSnapshot = {
          receiverName: userDefaultAddr.receiverName,
          phone: userDefaultAddr.phone,
          address: userDefaultAddr.address,
        };
        await order.save();
      }
    }
  }

  receiverName = receiverName || order.user?.name || 'Khách Hàng Luxury';
  phone = phone || order.user?.phone || '0964694715';
  address = address || 'Showroom Tràng Tiền Plaza, Hà Nội';

  // Tính tiền thu hộ COD
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid';
  const codAmount = isCod ? Number(order.tongTienDonHang) : 0;

  // Xác định nhân viên kho đóng gói & admin duyệt lệnh xuất
  let resolvedWarehouseStaffId = warehouseStaffId;
  if (!resolvedWarehouseStaffId) {
    for (const item of order.items || []) {
      for (const s of item.serials || []) {
        if (s.OrderItemSerial?.warehouseStaffId) {
          resolvedWarehouseStaffId = s.OrderItemSerial.warehouseStaffId;
          break;
        }
      }
    }
  }
  if (!resolvedWarehouseStaffId) {
    const warehouseAdmin = await Admin.findOne({ where: { position: 'warehouse' } });
    resolvedWarehouseStaffId = warehouseAdmin?.id || 15;
  }

  const resolvedApprovedByAdminId = approvedByAdminId || order.saleStaffId || 1;

  // Lấy cước vận chuyển thực tế từ đơn hàng hoặc tính động qua GHN
  const snapshotFee = order.shippingAddressSnapshot?.shippingFee;
  let dynamicShippingFee = order.shipment?.shippingFee
    ? Number(order.shipment.shippingFee)
    : (snapshotFee ? Number(snapshotFee) : 0);

  if (!dynamicShippingFee || dynamicShippingFee <= 0) {
    try {
      const feeRes = await ghnService.calculateShippingFee({
        address,
        province: address,
        district: address,
        weight: 500,
        value: order.tongTienDonHang,
      });
      if (feeRes && feeRes.fee) {
        dynamicShippingFee = feeRes.fee;
      }
    } catch (feeErr) {
      console.warn('[dispatchOrderToGHN] Dynamic fee fallback:', feeErr.message);
      dynamicShippingFee = 32000;
    }
  }

  // Gọi ghnService.createGHNOrder để tự động chuẩn hóa địa chỉ và đẩy sang GHN
  const ghnResult = await ghnService.createGHNOrder({
    orderId: order.id,
    orderCode: order.orderCode,
    address,
    receiverName,
    phone,
    codAmount,
    shippingFee: dynamicShippingFee || 32000,
    note: `[BRU_WATCH KẸP CHÌ NIÊM PHONG] Đồng hồ Thụy Sĩ bảo hiểm 100% - Đơn #${order.orderCode}`,
    warehouseStaffId: resolvedWarehouseStaffId,
    approvedByAdminId: resolvedApprovedByAdminId,
  });

  // Cập nhật trạng thái đơn sang shipping
  order.orderStatus = 'shipping';
  await order.save();

  emitAdminEvent({
    topic: 'orders',
    action: 'dispatched_ghn',
    entityId: order.id,
    summary: `Đơn #${order.orderCode} đã xuất sang GHN Express (${ghnResult.trackingCode})`,
    positions: ['sales', 'warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });
  emitAdminEvent({
    topic: 'shipments',
    action: 'created',
    entityId: ghnResult.shipment?.id || order.id,
    positions: ['sales', 'warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });
  emitAdminEvent({
    topic: 'inventory',
    action: 'dispatched',
    entityId: order.id,
    positions: ['warehouse'],
    actorAdminId: warehouseStaffId || reqUser?.id || null,
  });

  return {
    order: await getOrderById(order.id),
    shipment: ghnResult.shipment,
    trackingCode: ghnResult.trackingCode,
  };
};

export default {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  createOrderReturn,
  createOrUpdateShipment,
  retryOrderPayment,
  cancelOrder,
  autoActivateOrderWarranties,
  warehousePackOrder,
  confirmSingleSerial,
  finalizeOrderPacking,
  dispatchOrderToGHN,
};
