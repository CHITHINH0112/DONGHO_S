import { Op } from 'sequelize';
import { emitAdminEvent } from './realtime.service.js';
import { syncSingleProductToPinecone, removeProductFromPinecone } from './aiAdvisor.service.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import {
  sequelize,
  Product,
  Brand,
  Category,
  ProductVariant,
  ProductVariantImage,
  SerialNumber,
  Feature,
  ProductReview,
} from '../models/index.js';

const attachReviewStatsToProducts = async (productList = []) => {
  const validProducts = productList.filter(Boolean);
  if (validProducts.length === 0) return;

  const productIds = validProducts.map((p) => p.id);
  const statsRows = await ProductReview.findAll({
    where: {
      productId: productIds,
      status: 'approved',
    },
    attributes: [
      'productId',
      [sequelize.fn('COUNT', sequelize.col('id')), 'reviewsCount'],
      [sequelize.fn('AVG', sequelize.col('rating')), 'avgRating'],
    ],
    group: ['productId'],
    raw: true,
  });

  const statsMap = new Map();
  statsRows.forEach((row) => {
    statsMap.set(Number(row.productId), {
      reviewsCount: Number(row.reviewsCount) || 0,
      rating: row.avgRating ? Number(Number(row.avgRating).toFixed(1)) : 0,
    });
  });

  validProducts.forEach((p) => {
    const stat = statsMap.get(Number(p.id)) || { reviewsCount: 0, rating: 0 };
    p.setDataValue('reviewsCount', stat.reviewsCount);
    p.setDataValue('rating', stat.rating);
  });
};

export const getAllProducts = async (query = {}, { isInternal = false } = {}) => {
  const {
    brandId,
    categoryId,
    gender,
    loaiBoMay,
    priceMin,
    priceMax,
    search,
    status = 'active',
    page = 1,
    limit = 20,
    sortBy = 'id',
    order = 'DESC',
  } = query;

  const where = {};

  if (status && status !== 'all') {
    where.status = status;
  }

  if (brandId) {
    where.brandId = brandId;
  }

  if (categoryId) {
    where.categoryId = categoryId;
  }

  if (gender) {
    where.gender = gender;
  }

  if (loaiBoMay) {
    where.loaiBoMay = loaiBoMay;
  }

  if (priceMin || priceMax) {
    // where.basePrice = {};
    // if (priceMin) where.basePrice[Op.gte] = Number(priceMin);
    // if (priceMax) where.basePrice[Op.lte] = Number(priceMax);
    where.basePrice = {};
    if (priceMin) where.basePrice[Op.gte] = Number(priceMin);
    if (priceMax) where.basePrice[Op.lte] = Number(priceMax);

  }

  if (search) {
    where[Op.or] = [
      { name: { [Op.like]: `%${search}%` } },
      { slug: { [Op.like]: `%${search}%` } },
    ];
  }

  const ALLOWED_SORT_FIELDS = ['id', 'createdAt', 'basePrice', 'name'];
  const safeSortBy = ALLOWED_SORT_FIELDS.includes(sortBy) ? sortBy : 'createdAt';
  const safeOrder = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const offset = (Number(page) - 1) * Number(limit);

  const { count, rows } = await Product.findAndCountAll({
    where,
    limit: Number(limit),
    offset: Number(offset),
    order: [[safeSortBy, safeOrder]],
    distinct: true,
    include: [
      {
        model: Brand,
        as: 'brand',
        attributes: ['id', 'name', 'slug', 'country'],
      },
      {
        model: Category,
        as: 'category',
        attributes: ['id', 'name', 'slug'],
      },
      {
        model: ProductVariant,
        as: 'variants',
        attributes: isInternal
          ? ['id', 'parentVariantId', 'sku', 'price', 'costPrice', 'status', 'conditionGrade', 'mauMatSo', 'mauDayDeo', 'mauNieng']
          : ['id', 'parentVariantId', 'sku', 'price', 'status', 'conditionGrade', 'mauMatSo', 'mauDayDeo', 'mauNieng'],
        include: [
          {
            model: ProductVariantImage,
            as: 'images',
          },
          {
            model: SerialNumber,
            as: 'serialNumbers',
            attributes: ['id', 'serialNumber', 'status', 'itemCondition'],
          },
        ],
      },
      {
        model: Feature,
        as: 'features',
        attributes: ['id', 'name', 'slug'],
        through: { attributes: [] },
      },
    ],
  });

  await attachReviewStatsToProducts(rows);

  return {
    products: rows,
    pagination: {
      totalItems: count,
      totalPages: Math.ceil(count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

export const getProductByIdOrSlug = async (identifier, { isInternal = false } = {}) => {
  const isNumber = !isNaN(identifier);
  const where = isNumber ? { id: Number(identifier) } : { slug: identifier };

  const product = await Product.findOne({
    where,
    include: [
      {
        model: Brand,
        as: 'brand',
      },
      {
        model: Category,
        as: 'category',
      },
      {
        model: ProductVariant,
        as: 'variants',
        attributes: isInternal
          ? undefined
          : ['id', 'parentVariantId', 'productId', 'sku', 'price', 'status', 'conditionGrade', 'mauMatSo', 'mauDayDeo', 'mauNieng'],
        include: [
          {
            model: ProductVariantImage,
            as: 'images',
          },
          {
            model: SerialNumber,
            as: 'serialNumbers',
            attributes: isInternal
              ? ['id', 'serialNumber', 'status', 'itemCondition', 'location', 'importedByAdminId', 'adminApprovedAt', 'warehouseConfirmedById', 'warehouseConfirmedAt', 'note']
              : ['id', 'serialNumber', 'status', 'itemCondition'],
          },
        ],
      },
      {
        model: Feature,
        as: 'features',
        through: { attributes: [] },
      },
    ],
  });

  if (product) {
    await attachReviewStatsToProducts([product]);
  }

  return product;
};

// Helper sinh slug duy nhất tránh xung đột (409 Conflict)
const generateUniqueSlug = async (rawSlug, excludeId = null) => {
  let baseSlug = (rawSlug || 'product')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');

  if (!baseSlug) baseSlug = `watch-${Date.now()}`;

  let uniqueSlug = baseSlug;
  let counter = 1;

  while (true) {
    const whereClause = { slug: uniqueSlug };
    if (excludeId) {
      whereClause.id = { [Op.ne]: excludeId };
    }
    const existing = await Product.findOne({ where: whereClause, attributes: ['id'] });
    if (!existing) {
      break;
    }
    uniqueSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return uniqueSlug;
};

export const createProduct = async (data) => {
  const { featureIds, ...productData } = data;

  // Tự động kiểm tra và đảm bảo slug luôn duy nhất tuyệt đối
  productData.slug = await generateUniqueSlug(productData.slug || productData.name);

  const product = await Product.create(productData);

  if (Array.isArray(featureIds) && featureIds.length > 0) {
    await product.setFeatures(featureIds);
  }

  emitAdminEvent({
    topic: 'products',
    action: 'created',
    entityId: product.id,
    summary: `Đã tạo sản phẩm mới: ${product.name}`,
    positions: ['sales', 'warehouse', 'technician'],
  });

  syncSingleProductToPinecone(product.id);

  return await getProductByIdOrSlug(product.id, { isInternal: true });
};

export const updateProduct = async (id, data, actorId = null) => {
  const product = await Product.findByPk(id);
  if (!product) return null;

  const oldBasePrice = Number(product.basePrice || 0);
  const { featureIds, ...productData } = data;

  if (productData.slug) {
    productData.slug = await generateUniqueSlug(productData.slug, id);
  }

  await product.update(productData);

  if (
    productData.basePrice !== undefined &&
    Number(productData.basePrice) !== oldBasePrice
  ) {
    await recordAuditLog({
      actorType: 'admin',
      actorId,
      action: 'update',
      tableName: 'products',
      recordId: product.id,
      oldValues: { basePrice: oldBasePrice },
      newValues: { basePrice: Number(product.basePrice) },
      note: `Cập nhật giá niêm yết mẫu "${product.name}": ${oldBasePrice.toLocaleString('vi-VN')}₫ -> ${Number(product.basePrice).toLocaleString('vi-VN')}₫`,
    });
  }

  if (Array.isArray(featureIds)) {
    await product.setFeatures(featureIds);
  }

  emitAdminEvent({
    topic: 'products',
    action: 'updated',
    entityId: product.id,
    summary: `Đã cập nhật sản phẩm: ${product.name}`,
    positions: ['sales', 'warehouse', 'technician'],
  });

  syncSingleProductToPinecone(product.id);

  return await getProductByIdOrSlug(id, { isInternal: true });
};

export const deleteProduct = async (id) => {
  const product = await Product.findByPk(id);
  if (!product) return null;
  const productName = product.name;
  await product.destroy();

  emitAdminEvent({
    topic: 'products',
    action: 'deleted',
    entityId: Number(id),
    summary: `Đã xóa sản phẩm: ${productName}`,
    positions: ['sales', 'warehouse', 'technician'],
  });

  removeProductFromPinecone(id);

  return true;
};

// Quản lý biến thể (Variants)
export const addVariant = async (productId, data) => {
  const { images, ...variantData } = data;
  const variant = await ProductVariant.create({ ...variantData, productId });

  if (Array.isArray(images) && images.length > 0) {
    const imageRecords = images.map((img, idx) => ({
      variantId: variant.id,
      imageUrl: typeof img === 'string' ? img : img.imageUrl,
      isDefault: idx === 0,
      sortOrder: idx,
    }));
    await ProductVariantImage.bulkCreate(imageRecords);
  }

  emitAdminEvent({
    topic: 'products',
    action: 'variant_created',
    entityId: variant.id,
    summary: `Đã thêm phiên bản mới (${variant.sku})`,
    positions: ['sales', 'warehouse', 'technician'],
    meta: { productId: Number(productId) },
  });

  return await ProductVariant.findByPk(variant.id, {
    include: [{ model: ProductVariantImage, as: 'images' }],
  });
};

export const updateVariant = async (variantId, data, actorId = null) => {
  const variant = await ProductVariant.findByPk(variantId);
  if (!variant) return null;

  const oldPrice = Number(variant.price || 0);
  const oldCostPrice = variant.costPrice !== null && variant.costPrice !== undefined ? Number(variant.costPrice) : null;
  const { images, ...variantData } = data;
  await variant.update(variantData);

  const newPrice = Number(variant.price || 0);
  const newCostPrice = variant.costPrice !== null && variant.costPrice !== undefined ? Number(variant.costPrice) : null;
  if (
    (variantData.price !== undefined && newPrice !== oldPrice) ||
    (variantData.costPrice !== undefined && newCostPrice !== oldCostPrice)
  ) {
    await recordAuditLog({
      actorType: 'admin',
      actorId,
      action: 'update',
      tableName: 'product_variants',
      recordId: variant.id,
      oldValues: { price: oldPrice, costPrice: oldCostPrice },
      newValues: { price: newPrice, costPrice: newCostPrice },
      note: `Cập nhật giá biến thể ${variant.sku}: giá bán ${oldPrice.toLocaleString('vi-VN')}₫ -> ${newPrice.toLocaleString('vi-VN')}₫`,
    });
  }

  if (Array.isArray(images)) {
    await ProductVariantImage.destroy({ where: { variantId } });
    if (images.length > 0) {
      const imageRecords = images.map((img, idx) => ({
        variantId,
        imageUrl: typeof img === 'string' ? img : img.imageUrl,
        isDefault: idx === 0,
        sortOrder: idx,
      }));
      await ProductVariantImage.bulkCreate(imageRecords);
    }
  }

  emitAdminEvent({
    topic: 'products',
    action: 'variant_updated',
    entityId: variant.id,
    summary: `Đã cập nhật phiên bản ${variant.sku}`,
    positions: ['sales', 'warehouse', 'technician'],
    meta: { productId: variant.productId },
  });

  return await ProductVariant.findByPk(variant.id, {
    include: [{ model: ProductVariantImage, as: 'images' }],
  });
};

export const deleteVariant = async (variantId) => {
  const variant = await ProductVariant.findByPk(variantId);
  if (!variant) return null;
  const sku = variant.sku;
  const productId = variant.productId;
  await variant.destroy();

  emitAdminEvent({
    topic: 'products',
    action: 'variant_deleted',
    entityId: Number(variantId),
    summary: `Đã xóa phiên bản ${sku}`,
    positions: ['sales', 'warehouse', 'technician'],
    meta: { productId },
  });

  return true;
};

export default {
  getAllProducts,
  getProductByIdOrSlug,
  createProduct,
  updateProduct,
  deleteProduct,
  addVariant,
  updateVariant,
  deleteVariant,
};
