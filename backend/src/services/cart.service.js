import {
  Cart,
  CartItem,
  ProductVariant,
  Product,
  ProductVariantImage,
  SerialNumber,
} from '../models/index.js';

export const getOrCreateCart = async (userId) => {
  const [cart] = await Cart.findOrCreate({
    where: { userId },
  });

  const fullCart = await Cart.findByPk(cart.id, {
    include: [
      {
        model: CartItem,
        as: 'items',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'basePrice', 'imageUrl'],
              },
              {
                model: ProductVariantImage,
                as: 'images',
              },
              {
                model: SerialNumber,
                as: 'serialNumbers',
                attributes: ['id', 'status'],
              },
            ],
          },
        ],
      },
    ],
  });

  // Tính toán tổng tiền
  let totalAmount = 0;
  let totalQuantity = 0;

  if (fullCart && fullCart.items) {
    fullCart.items.forEach((item) => {
      const price = Number(item.variant?.price || 0);
      totalAmount += price * item.quantity;
      totalQuantity += item.quantity;
    });
  }

  return {
    cart: fullCart,
    totalQuantity,
    totalAmount,
  };
};

export const addItemToCart = async (userId, variantId, quantity = 1) => {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    const error = new Error('Số lượng thêm vào giỏ hàng phải là số nguyên dương');
    error.statusCode = 400;
    throw error;
  }

  const [cart] = await Cart.findOrCreate({ where: { userId } });

  const variant = await ProductVariant.findByPk(variantId, {
    include: [{ model: SerialNumber, as: 'serialNumbers', attributes: ['id', 'status'] }],
  });
  if (!variant || variant.status !== 'active') {
    const error = new Error('Biến thể sản phẩm không tồn tại hoặc đã ngừng bán');
    error.statusCode = 400;
    throw error;
  }

  // Đếm tồn kho khả dụng nếu có quản lý serial
  const availableStock = variant.serialNumbers && variant.serialNumbers.length > 0
    ? variant.serialNumbers.filter(s => s.status === 'available').length
    : 99;

  if (availableStock <= 0) {
    const error = new Error('Phiên bản đồng hồ này hiện đã hết hàng trong kho');
    error.statusCode = 400;
    throw error;
  }

  let cartItem = await CartItem.findOne({
    where: {
      cartId: cart.id,
      variantId,
    },
  });

  const currentQty = cartItem ? cartItem.quantity : 0;
  const targetQty = currentQty + qty;

  if (targetQty > availableStock) {
    const error = new Error(`Kho chỉ còn ${availableStock} sản phẩm khả dụng cho phiên bản này`);
    error.statusCode = 400;
    throw error;
  }

  if (cartItem) {
    cartItem.quantity = targetQty;
    await cartItem.save();
  } else {
    cartItem = await CartItem.create({
      cartId: cart.id,
      variantId,
      quantity: qty,
    });
  }

  return await getOrCreateCart(userId);
};

export const updateItemQuantity = async (userId, itemId, quantity) => {
  const [cart] = await Cart.findOrCreate({ where: { userId } });

  const cartItem = await CartItem.findOne({
    where: { id: itemId, cartId: cart.id },
    include: [{
      model: ProductVariant,
      as: 'variant',
      include: [{ model: SerialNumber, as: 'serialNumbers', attributes: ['id', 'status'] }],
    }],
  });

  if (!cartItem) {
    const error = new Error('Không tìm thấy sản phẩm trong giỏ hàng');
    error.statusCode = 404;
    throw error;
  }

  const newQty = Number(quantity);
  if (newQty <= 0) {
    await cartItem.destroy();
  } else {
    if (!Number.isInteger(newQty)) {
      const error = new Error('Số lượng sản phẩm phải là số nguyên');
      error.statusCode = 400;
      throw error;
    }
    const availableStock = cartItem.variant?.serialNumbers && cartItem.variant.serialNumbers.length > 0
      ? cartItem.variant.serialNumbers.filter(s => s.status === 'available').length
      : 99;

    if (availableStock <= 0 || newQty > availableStock) {
      const error = new Error(
        availableStock <= 0
          ? 'Phiên bản đồng hồ này hiện đã hết hàng trong kho'
          : `Kho chỉ còn ${availableStock} sản phẩm khả dụng cho phiên bản này`
      );
      error.statusCode = 400;
      throw error;
    }

    cartItem.quantity = newQty;
    await cartItem.save();
  }

  return await getOrCreateCart(userId);
};

export const removeCartItem = async (userId, itemId) => {
  const [cart] = await Cart.findOrCreate({ where: { userId } });

  const cartItem = await CartItem.findOne({
    where: { id: itemId, cartId: cart.id },
  });

  if (!cartItem) {
    const error = new Error('Không tìm thấy sản phẩm trong giỏ hàng');
    error.statusCode = 404;
    throw error;
  }

  await cartItem.destroy();
  return await getOrCreateCart(userId);
};

export const clearCart = async (userId) => {
  const cart = await Cart.findOne({ where: { userId } });
  if (cart) {
    await CartItem.destroy({ where: { cartId: cart.id } });
  }
  return await getOrCreateCart(userId);
};

export default {
  getOrCreateCart,
  addItemToCart,
  updateItemQuantity,
  removeCartItem,
  clearCart,
};
