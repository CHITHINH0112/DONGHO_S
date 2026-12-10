import { Op } from 'sequelize';
import { Pinecone } from '@pinecone-database/pinecone';
import { GoogleGenAI } from '@google/genai';
import {
  Product,
  Brand,
  Category,
  Feature,
  ProductVariant,
  SerialNumber,
  WatchService,
  User,
  MemberTier,
  Order,
  UserVoucher,
  Voucher,
  SystemSetting,
} from '../models/index.js';

const INDEX_NAME = process.env.PINECONE_INDEX || 'dongho-products';
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite';
const EMBEDDING_DIM = 768;
const STATIC_CACHE_TTL_MS = 60 * 1000;

let pineconeClient = null;
let geminiClient = null;
let indexReadyPromise = null;
let staticKnowledgeCache = { expiresAt: 0, data: null };

const getPinecone = () => {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error('Thiếu cấu hình PINECONE_API_KEY trong backend/.env');
  }
  if (!pineconeClient) {
    pineconeClient = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  }
  return pineconeClient;
};

const getGemini = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Thiếu cấu hình GEMINI_API_KEY trong backend/.env');
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return geminiClient;
};

/**
 * Đảm bảo Pinecone Index đã tồn tại (tự tạo nếu chưa có)
 */
export const ensurePineconeIndex = async () => {
  if (!indexReadyPromise) {
    indexReadyPromise = (async () => {
      const pc = getPinecone();
      const { indexes } = await pc.listIndexes();
      const exists = (indexes || []).some((idx) => idx.name === INDEX_NAME);

      if (!exists) {
        await pc.createIndex({
          name: INDEX_NAME,
          dimension: EMBEDDING_DIM,
          metric: 'cosine',
          spec: {
            serverless: {
              cloud: 'aws',
              region: 'us-east-1',
            },
          },
          waitUntilReady: true,
        });
      }

      return pc.index(INDEX_NAME);
    })().catch((err) => {
      indexReadyPromise = null;
      throw err;
    });
  }
  return indexReadyPromise;
};

/**
 * Tạo vector embedding 768 chiều từ chuỗi văn bản
 */
const embedText = async (text) => {
  const ai = getGemini();
  const res = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EMBEDDING_DIM,
    },
  });
  const values = res?.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Không tạo được vector embedding từ Gemini');
  }
  return values;
};

const GENDER_VI = {
  male: 'Nam',
  female: 'Nữ',
  unisex: 'Unisex (Nam & Nữ)',
};

const MOVEMENT_VI = {
  automatic: 'Cơ tự động (Automatic)',
  manual: 'Cơ lên cót tay (Manual)',
  quartz: 'Pin (Quartz)',
  solar: 'Năng lượng ánh sáng (Solar)',
  smart: 'Thông minh (Smart)',
};

const ORDER_STATUS_VI = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  packing: 'Đang đóng gói',
  shipping: 'Đang giao hàng',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  returned: 'Đã trả hàng',
};

const PAYMENT_STATUS_VI = {
  unpaid: 'Chưa thanh toán',
  partially_paid: 'Thanh toán một phần',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
};

const KNOWN_BRANDS = [
  { pattern: /\brolex\b/i, name: 'Rolex' },
  { pattern: /\bomega\b/i, name: 'Omega' },
  { pattern: /\bcartier\b/i, name: 'Cartier' },
  { pattern: /\bpatek(\s+philippe)?\b/i, name: 'Patek Philippe' },
  { pattern: /\bhublot\b/i, name: 'Hublot' },
  { pattern: /\btissot\b/i, name: 'Tissot' },
  { pattern: /\bcasio\b|\bg-?shock\b/i, name: 'Casio' },
  { pattern: /\bcitizen\b/i, name: 'Citizen' },
];

const buildProductDocument = (p) => {
  const featureNames = (p.features || []).map((f) => f.name).filter(Boolean).join(', ');
  const priceVnd = Number(p.basePrice || 0).toLocaleString('vi-VN');
  return [
    `Tên đồng hồ: ${p.name}`,
    `Thương hiệu: ${p.brand?.name || 'BRU_WATCH'}`,
    `Danh mục: ${p.category?.name || 'Đồng hồ cao cấp'}`,
    `Đối tượng: ${GENDER_VI[p.gender] || p.gender}`,
    `Bộ máy: ${MOVEMENT_VI[p.loaiBoMay] || p.loaiBoMay || 'Chính hãng'}`,
    `Chất liệu kính: ${p.chatLieuKinh || 'Sapphire'}`,
    `Dây đeo: ${p.chatLieuDayDeo || 'Thép không gỉ / Da'}`,
    `Niềng vỏ: ${p.chatLieuNieng || 'Thép không gỉ'}`,
    `Đường kính mặt: ${p.duongKinhMatSo ? `${p.duongKinhMatSo}mm` : 'Tiêu chuẩn'}`,
    `Độ chống nước: ${p.khaNangChongNuoc || 'Tiêu chuẩn'}`,
    `Bảo hành: ${p.warrantyMonths || 24} tháng`,
    featureNames ? `Tính năng: ${featureNames}` : '',
    `Giá niêm yết: ${priceVnd} VNĐ`,
    p.description ? `Mô tả: ${p.description}` : '',
  ]
    .filter(Boolean)
    .join('. ');
};

/**
 * Cache 60 giây cho dịch vụ, cài đặt cửa hàng và voucher công khai
 */
const getStaticStoreKnowledge = async () => {
  const now = Date.now();
  if (staticKnowledgeCache.data && staticKnowledgeCache.expiresAt > now) {
    return staticKnowledgeCache.data;
  }

  const [activeServices, storeSetting, publicVouchers, allTiers] = await Promise.all([
    WatchService.findAll({
      where: { isActive: true },
      order: [['id', 'ASC']],
    }),
    SystemSetting.findOne().catch(() => null),
    Voucher.findAll({
      where: {
        status: 'active',
        endDate: { [Op.gte]: new Date() },
      },
      include: [{ model: MemberTier, as: 'requiredTier', required: false }],
      limit: 15,
      order: [['minOrderValue', 'ASC'], ['endDate', 'ASC']],
    }).catch(() => []),
    MemberTier.findAll({ order: [['minSpending', 'ASC']] }).catch(() => []),
  ]);

  const servicesLines =
    activeServices.length > 0
      ? activeServices
          .map(
            (s) =>
              `- ${s.name} (${s.serviceType}): ${Number(s.basePrice || 0).toLocaleString('vi-VN')} VNĐ | Dự kiến ${s.estimatedDays} ngày${s.isWarrantyEligible ? ' | Miễn phí nếu còn hạn bảo hành hợp lệ' : ''}`
          )
          .join('\n')
      : 'Hiện chưa có dữ liệu bảng dịch vụ.';

  const tiersLines =
    allTiers.length > 0
      ? allTiers
          .map(
            (t) =>
              `- Hạng ${t.name}: Chi tiêu từ ${Number(t.minSpending || 0).toLocaleString('vi-VN')} VNĐ | Tự động giảm ${Number(t.discountPercent || 0)}% mọi đơn hàng`
          )
          .join('\n')
      : '';

  const publicVouchersLines =
    publicVouchers.length > 0
      ? publicVouchers
          .map((v) => {
            const val =
              v.discountType === 'percent'
                ? `Giảm ${Number(v.discountValue)}%${v.maxDiscountAmount ? ` (tối đa ${Number(v.maxDiscountAmount).toLocaleString('vi-VN')} VNĐ)` : ''}`
                : `Giảm ${Number(v.discountValue).toLocaleString('vi-VN')} VNĐ`;
            const tierLabel = v.requiredTier
              ? `Hạng ${v.requiredTier.name} trở lên (chi tiêu từ ${Number(v.requiredTier.minSpending || 0).toLocaleString('vi-VN')} VNĐ)`
              : 'Mọi hạng thành viên';
            const channelLabel =
              v.applicableChannel === 'online'
                ? 'Chỉ Online'
                : v.applicableChannel === 'offline'
                ? 'Chỉ Tại Quầy'
                : 'Online & Tại Quầy';
            return `- Mã ${v.code}: ${val} | Đơn tối thiểu ${Number(v.minOrderValue || 0).toLocaleString('vi-VN')} VNĐ | Dành cho: ${tierLabel} | Áp dụng: ${channelLabel}`;
          })
          .join('\n')
      : 'Hiện chưa có mã công khai.';

  const data = {
    storeName: storeSetting?.storeName || 'BRU_WATCH',
    storeAddress: storeSetting?.storeAddress || 'Showroom BRU_WATCH Việt Nam',
    storeHotline: storeSetting?.storeHotline || 'Đang cập nhật',
    servicesLines,
    tiersLines,
    publicVouchers,
    publicVouchersLines,
  };

  staticKnowledgeCache = {
    expiresAt: now + STATIC_CACHE_TTL_MS,
    data,
  };
  return data;
};

/**
 * Lấy thông tin đầy đủ & tồn kho thực tế ('available') từ MySQL theo danh sách ID
 */
const fetchAndEnrichProductsByIds = async (orderedIds, { prioritizeInStock = true } = {}) => {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return [];

  const dbProducts = await Product.findAll({
    where: { id: orderedIds, status: 'active' },
    include: [
      { model: Brand, as: 'brand' },
      { model: Category, as: 'category' },
      {
        model: ProductVariant,
        as: 'variants',
        include: [
          {
            model: SerialNumber,
            as: 'serialNumbers',
            attributes: ['id', 'status'],
          },
        ],
      },
    ],
  });

  const mapById = new Map(dbProducts.map((item) => [Number(item.id), item]));
  const ordered = orderedIds.map((id) => mapById.get(Number(id))).filter(Boolean);

  const enriched = ordered.map((p) => {
    const inStockCount = (p.variants || []).reduce(
      (sum, v) => sum + (v.serialNumbers || []).filter((s) => s.status === 'available').length,
      0
    );
    return {
      id: Number(p.id),
      name: p.name,
      slug: p.slug,
      basePrice: Number(p.basePrice || 0),
      imageUrl: p.imageUrl,
      brandName: p.brand?.name || 'BRU_WATCH',
      categoryName: p.category?.name || '',
      gender: GENDER_VI[p.gender] || p.gender,
      movement: MOVEMENT_VI[p.loaiBoMay] || p.loaiBoMay || '',
      waterResistance: p.khaNangChongNuoc || '',
      diameter: p.duongKinhMatSo ? `${p.duongKinhMatSo}mm` : '',
      inStockCount,
    };
  });

  if (prioritizeInStock) {
    enriched.sort((a, b) => {
      const aAvail = a.inStockCount > 0 ? 1 : 0;
      const bAvail = b.inStockCount > 0 ? 1 : 0;
      return bAvail - aAvail;
    });
  }

  return enriched;
};

const formatProductsContext = (enrichedProducts) =>
  enrichedProducts
    .map(
      (p, idx) =>
        `${idx + 1}. ${p.name} | Link: /products/${p.slug || p.id} | Hãng: ${p.brandName} | Giá: ${p.basePrice.toLocaleString('vi-VN')} VNĐ | Máy: ${p.movement} | Giới tính: ${p.gender} | Chống nước: ${p.waterResistance || 'Tiêu chuẩn'} | Kho: ${p.inStockCount > 0 ? `Còn ${p.inStockCount} chiếc` : 'Tạm hết hàng'}`
    )
    .join('\n');

const pickSuggestedProductsForReply = (enrichedProducts, replyText, limit = 6) => {
  if (!Array.isArray(enrichedProducts) || enrichedProducts.length === 0) return [];
  const lowerReply = String(replyText || '').toLowerCase();
  const mentioned = [];
  const others = [];

  for (const p of enrichedProducts) {
    const slugHit = p.slug && lowerReply.includes(`/products/${String(p.slug).toLowerCase()}`);
    const nameHit = p.name && lowerReply.includes(String(p.name).toLowerCase());
    if (slugHit || nameHit) {
      mentioned.push(p);
    } else {
      others.push(p);
    }
  }

  return [...mentioned, ...others].slice(0, limit).map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    basePrice: p.basePrice,
    imageUrl: p.imageUrl,
    brandName: p.brandName,
    inStockCount: p.inStockCount,
  }));
};

/**
 * Phân tích ý định & ràng buộc tầm giá / hãng / giới tính từ câu hỏi tiếng Việt
 */
const parseQueryConstraints = (question) => {
  const lower = String(question || '').toLowerCase();

  const nonProductRe =
    /(đơn hàng|mã đơn|tra cứu đơn|voucher|mã giảm|khuyến mãi|ưu đãi|hạng thành viên|member|tier|bảo hành|sửa chữa|thay pin|lau dầu|đánh bóng|dây đeo|dịch vụ|thanh toán|vnpay|cod|vietqr|đổi trả|hoàn tiền|vip salon|đặt lịch|địa chỉ|hotline|giờ mở cửa|mấy giờ|chào|hello|\bhi\b|cảm ơn|thanks)/i;
  const strongWatchIntentRe =
    /(tìm đồng hồ|mua đồng hồ|gợi ý.*(đồng hồ|mẫu|sản phẩm)|chọn đồng hồ|tư vấn.*(đồng hồ|mẫu|tặng|đeo)|mẫu nào|rolex|omega|cartier|patek|hublot|tissot|casio|g-?shock|citizen|tầm giá|triệu|máy cơ|automatic|solar|đồng hồ nam|đồng hồ nữ)/i;
  const shopWatchRe =
    /(đồng hồ|sản phẩm|mẫu|cỗ máy|tìm|gợi ý|chọn|tặng|đeo|rolex|omega|cartier|patek|hublot|tissot|casio|g-?shock|citizen|tầm giá|triệu|máy cơ|automatic|quartz|solar|thể thao|lịch lãm|chống nước|dây da|mặt số|bán chạy)/i;
  const isProductQuery =
    strongWatchIntentRe.test(lower) || (shopWatchRe.test(lower) && !nonProductRe.test(lower));
  const isNonProductOnly = !isProductQuery;

  let minPrice = null;
  let maxPrice = null;

  const rangeMatch = lower.match(/(?:từ|khoảng)?\s*(\d+(?:[.,]\d+)?)\s*(?:-|đến|tới)\s*(\d+(?:[.,]\d+)?)\s*(?:triệu|tr)\b/i);
  if (rangeMatch) {
    minPrice = Number(rangeMatch[1].replace(',', '.')) * 1_000_000;
    maxPrice = Number(rangeMatch[2].replace(',', '.')) * 1_000_000;
  } else {
    const underMatch = lower.match(/(?:dưới|tối đa|không quá|<)\s*(\d+(?:[.,]\d+)?)\s*(?:triệu|tr)\b/i);
    const overMatch = lower.match(/(?:trên|từ|tối thiểu|>)\s*(\d+(?:[.,]\d+)?)\s*(?:triệu|tr)\b/i);
    const approxMatch = lower.match(/(?:tầm|khoảng)\s*(\d+(?:[.,]\d+)?)\s*(?:triệu|tr)\b/i);

    if (underMatch) {
      maxPrice = Number(underMatch[1].replace(',', '.')) * 1_000_000;
    } else if (overMatch) {
      minPrice = Number(overMatch[1].replace(',', '.')) * 1_000_000;
    } else if (approxMatch) {
      const center = Number(approxMatch[1].replace(',', '.')) * 1_000_000;
      minPrice = Math.round(center * 0.7);
      maxPrice = Math.round(center * 1.35);
    }
  }

  let genderList = null;
  if (/(đồng hồ nữ|cho nữ|nữ giới|phụ nữ|\bnữ\b)/i.test(lower) && !/\bnam\b/i.test(lower)) {
    genderList = ['female', 'unisex'];
  } else if (/(đồng hồ nam|cho nam|nam giới|\bnam\b)/i.test(lower) && !/\bnữ\b/i.test(lower)) {
    genderList = ['male', 'unisex'];
  }

  const matchedBrands = KNOWN_BRANDS.filter((b) => b.pattern.test(lower)).map((b) => b.name);

  const pineconeFilter = {};
  if (minPrice !== null && maxPrice !== null) {
    pineconeFilter.basePrice = { $gte: minPrice, $lte: maxPrice };
  } else if (maxPrice !== null) {
    pineconeFilter.basePrice = { $lte: maxPrice };
  } else if (minPrice !== null) {
    pineconeFilter.basePrice = { $gte: minPrice };
  }
  if (genderList) {
    pineconeFilter.gender = { $in: genderList };
  }
  if (matchedBrands.length > 0) {
    pineconeFilter.brand = { $in: matchedBrands };
  }

  return {
    isNonProductOnly,
    minPrice,
    maxPrice,
    genderList,
    matchedBrands,
    hasFilter: Object.keys(pineconeFilter).length > 0,
    pineconeFilter,
  };
};

/**
 * Đồng bộ toàn bộ sản phẩm active lên Pinecone Vector DB
 */
export const syncProductsToPinecone = async () => {
  const index = await ensurePineconeIndex();

  const products = await Product.findAll({
    where: { status: 'active' },
    include: [
      { model: Brand, as: 'brand' },
      { model: Category, as: 'category' },
      { model: Feature, as: 'features', through: { attributes: [] } },
    ],
    order: [['id', 'ASC']],
  });

  const vectors = [];
  for (const p of products) {
    const values = await embedText(buildProductDocument(p));
    vectors.push({
      id: `product-${p.id}`,
      values,
      metadata: {
        productId: Number(p.id),
        name: String(p.name || ''),
        slug: String(p.slug || ''),
        brand: String(p.brand?.name || ''),
        category: String(p.category?.name || ''),
        basePrice: Number(p.basePrice || 0),
        gender: String(p.gender || 'unisex'),
        loaiBoMay: String(p.loaiBoMay || ''),
      },
    });
  }

  for (let i = 0; i < vectors.length; i += 50) {
    await index.upsert({ records: vectors.slice(i, i + 50) });
  }

  return {
    indexName: INDEX_NAME,
    syncedCount: vectors.length,
  };
};

export const syncSingleProductToPinecone = async (productId) => {
  try {
    if (!process.env.PINECONE_API_KEY || !process.env.GEMINI_API_KEY) return;
    const index = await ensurePineconeIndex();
    const p = await Product.findByPk(productId, {
      include: [
        { model: Brand, as: 'brand' },
        { model: Category, as: 'category' },
        { model: Feature, as: 'features', through: { attributes: [] } },
      ],
    });

    if (!p || p.status !== 'active') {
      await index.deleteOne({ id: `product-${productId}` }).catch(() => {});
      return;
    }

    const values = await embedText(buildProductDocument(p));
    await index.upsert({
      records: [
        {
          id: `product-${p.id}`,
          values,
          metadata: {
            productId: Number(p.id),
            name: String(p.name || ''),
            slug: String(p.slug || ''),
            brand: String(p.brand?.name || ''),
            category: String(p.category?.name || ''),
            basePrice: Number(p.basePrice || 0),
            gender: String(p.gender || 'unisex'),
            loaiBoMay: String(p.loaiBoMay || ''),
          },
        },
      ],
    });
  } catch (err) {
    console.warn(`[AI Sync] Không thể đồng bộ Product#${productId}:`, err.message);
  }
};

export const removeProductFromPinecone = async (productId) => {
  try {
    if (!process.env.PINECONE_API_KEY) return;
    const index = await ensurePineconeIndex();
    await index.deleteOne({ id: `product-${productId}` });
  } catch (err) {
    console.warn(`[AI Sync] Không thể xóa vector Product#${productId}:`, err.message);
  }
};

/**
 * Tư vấn toàn diện cho khách hàng (Sản phẩm Pinecone + Dịch vụ + Chính sách + Đơn hàng & Voucher)
 */
export const askWatchAdvisor = async (question, history = [], { user = null } = {}) => {
  const constraints = parseQueryConstraints(question);
  const customerId = user && user.userType !== 'admin' ? Number(user.id) : null;

  const knowledgePromise = getStaticStoreKnowledge();

  const userContextPromise = customerId
    ? Promise.all([
        User.findByPk(customerId, {
          attributes: ['id', 'name', 'totalSpending', 'tierId'],
          include: [{ model: MemberTier, as: 'tier', required: false }],
        }),
        Order.findAll({
          where: { userId: customerId },
          attributes: ['orderCode', 'tongTienDonHang', 'paymentMethod', 'paymentStatus', 'orderStatus', 'createdAt'],
          order: [['createdAt', 'DESC']],
          limit: 5,
        }),
        UserVoucher.findAll({
          where: { userId: customerId, status: 'saved' },
          include: [
            {
              model: Voucher,
              as: 'voucher',
              where: {
                status: 'active',
                endDate: { [Op.gte]: new Date() },
              },
              include: [{ model: MemberTier, as: 'requiredTier', required: false }],
              required: true,
            },
          ],
          limit: 12,
        }),
      ])
    : Promise.resolve([null, null, null]);

  // Nếu chỉ hỏi dịch vụ/bảo hành/thanh toán/đơn hàng -> bỏ qua Embedding + Pinecone để tăng tốc
  const productSearchPromise = constraints.isNonProductOnly
    ? Promise.resolve({ enrichedProducts: [], filterRelaxed: false })
    : (async () => {
        const [index, queryVector] = await Promise.all([
          ensurePineconeIndex(),
          embedText(question),
        ]);

        let filterRelaxed = false;
        let searchRes = await index.query({
          vector: queryVector,
          topK: 10,
          includeMetadata: true,
          ...(constraints.hasFilter ? { filter: constraints.pineconeFilter } : {}),
        });

        let orderedIds = (searchRes.matches || [])
          .map((m) => Number(m.metadata?.productId))
          .filter((id, i, arr) => id && arr.indexOf(id) === i);

        // Nếu lọc chặt quá không có kết quả -> thử lại nới lỏng filter
        if (orderedIds.length === 0 && constraints.hasFilter) {
          filterRelaxed = true;
          searchRes = await index.query({
            vector: queryVector,
            topK: 6,
            includeMetadata: true,
          });
          orderedIds = (searchRes.matches || [])
            .map((m) => Number(m.metadata?.productId))
            .filter((id, i, arr) => id && arr.indexOf(id) === i);
        }

        const enrichedProducts = await fetchAndEnrichProductsByIds(orderedIds, {
          prioritizeInStock: true,
        });
        return { enrichedProducts, filterRelaxed };
      })();

  const [storeKnowledge, [currentUser, recentOrders, savedUserVouchers], { enrichedProducts, filterRelaxed }] =
    await Promise.all([knowledgePromise, userContextPromise, productSearchPromise]);

  let userTierText = 'Khách chưa đăng nhập (chưa xác định hạng thành viên).';
  let userOrdersText = 'Khách chưa đăng nhập (mời khách đăng nhập để tra cứu đơn hàng cá nhân).';
  let userVouchersText = 'Khách chưa đăng nhập (mời khách đăng nhập để xem ví voucher cá nhân).';
  let eligibleForUserVouchersText = '';

  if (customerId) {
    const userTierName = currentUser?.tier?.name || 'Thành viên Mới';
    const userTierMin = Number(currentUser?.tier?.minSpending || 0);
    const userTierDiscount = Number(currentUser?.tier?.discountPercent || 0);
    const userSpending = Number(currentUser?.totalSpending || 0);
    userTierText = `Hạng hiện tại: **${userTierName}** (Tổng chi tiêu tích lũy: ${userSpending.toLocaleString('vi-VN')} VNĐ | Ưu đãi tự động theo hạng: Giảm ${userTierDiscount}% mỗi đơn hàng).`;

    const eligiblePublic = (storeKnowledge.publicVouchers || []).filter((v) => {
      const reqMin = Number(v.requiredTier?.minSpending || 0);
      return userTierMin >= reqMin && v.applicableChannel !== 'offline';
    });
    eligibleForUserVouchersText =
      eligiblePublic.length > 0
        ? eligiblePublic.map((v) => v.code).join(', ')
        : 'Hiện chưa có mã công khai nào phù hợp hạng này.';

    userOrdersText =
      recentOrders && recentOrders.length > 0
        ? recentOrders
            .map(
              (o) =>
                `- Đơn #${o.orderCode}: ${Number(o.tongTienDonHang || 0).toLocaleString('vi-VN')} VNĐ | Trạng thái: ${ORDER_STATUS_VI[o.orderStatus] || o.orderStatus} | Thanh toán (${String(o.paymentMethod || '').toUpperCase()}): ${PAYMENT_STATUS_VI[o.paymentStatus] || o.paymentStatus}`
            )
            .join('\n')
        : 'Khách hàng chưa có đơn hàng nào trong hệ thống.';

    userVouchersText =
      savedUserVouchers && savedUserVouchers.length > 0
        ? savedUserVouchers
            .map((uv) => {
              const v = uv.voucher;
              const val =
                v.discountType === 'percent'
                  ? `Giảm ${Number(v.discountValue)}%`
                  : `Giảm ${Number(v.discountValue).toLocaleString('vi-VN')} VNĐ`;
              const reqName = v.requiredTier?.name || 'Mọi hạng';
              const reqMin = Number(v.requiredTier?.minSpending || 0);
              const canUse = userTierMin >= reqMin ? 'Đủ hạng dùng ngay' : `Cần nâng lên hạng ${reqName}`;
              return `- Mã ${v.code}: ${val} (Đơn tối thiểu ${Number(v.minOrderValue || 0).toLocaleString('vi-VN')} VNĐ | Dành cho: ${reqName} | Trạng thái: ${canUse})`;
            })
            .join('\n')
        : 'Ví voucher cá nhân của khách hiện chưa có mã nào khả dụng.';
  }

  const historyText =
    Array.isArray(history) && history.length > 0
      ? history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'Khách' : 'Chuyên gia'}: ${h.content}`)
          .join('\n')
      : '';

  const contextLines = formatProductsContext(enrichedProducts);

  const prompt = `Bạn là Trợ Lý & Chuyên Gia Tư Vấn Đồng Hồ tại cửa hàng.
Quy tắc bắt buộc (TUÂN THỦ TUYỆT ĐỐI):
- Trả lời bằng tiếng Việt tự nhiên, lịch sự, súc tích, dễ đọc (tối đa 5-7 dòng hoặc gạch đầu dòng ngắn).
- Khi xưng hô với khách hàng, luôn gọi là "quý khách" (tuyệt đối KHÔNG gọi là "anh/chị" hay "bạn").
- Khi nhắc tới nơi bán/showroom, chỉ gọi là "cửa hàng" (không dùng "boutique" hay "BRU").
- Khi liệt kê tên bất kỳ sản phẩm nào có trong danh sách bên dưới, LUÔN gắn kèm link Markdown theo đúng định dạng \`[Tên Sản Phẩm](/products/slug)\` dựa trên trường \`Link:\` đã cung cấp để quý khách bấm vào xem trực tiếp (nếu khách hỏi nhiều dòng/nhu cầu, liệt kê đầy đủ đại diện cho từng nhu cầu).
- Tuyệt đối KHÔNG ghi mã ID nội bộ.
- CHỈ tư vấn sản phẩm, dịch vụ, đơn hàng và voucher dựa trên DỮ LIỆU THẬT bên dưới; tuyệt đối KHÔNG tự bịa sản phẩm, giá tiền, mã đơn hoặc số lượng tồn kho.
- Nếu sản phẩm ghi "Còn X chiếc" thì báo đúng còn hàng; chỉ báo hết hàng nếu ghi "Tạm hết hàng".
${filterRelaxed ? '- Lưu ý: Hệ thống không có mẫu khớp hoàn toàn điều kiện giá/hãng vừa nêu nên đang gợi ý các mẫu gần nhất bên dưới; hãy nói rõ điều này cho khách biết.\n' : ''}- Về thanh toán: Hệ thống chỉ hỗ trợ **COD (Thanh toán khi nhận hàng)**, **VNPay (Thanh toán trực tuyến)** và thanh toán trực tiếp tại cửa hàng. **KHÔNG hỗ trợ VietQR** (nếu khách hỏi VietQR, báo rõ đã ngừng VietQR và mời dùng VNPay hoặc COD).
- Về điều hướng trang: Khi mời khách vào các trang trên web, LUÔN viết dưới dạng link Markdown [Tên Trang](/duong-dan) để bấm trực tiếp, tuyệt đối KHÔNG viết đường dẫn thô có dấu "/" đứng một mình (ví dụ không viết \`/account/vouchers\`). Các link chuẩn gồm: [Đặt lịch dịch vụ](/services), [Tra cứu bảo hành](/warranty), [Thẻ bảo hành](/account/warranties), [Đơn hàng của tôi](/account/orders), [Ví Voucher](/account/vouchers); hoặc đặt lịch thử tay tại nút "Thử Tay VIP".
- Về tư vấn Voucher & Hạng thành viên: Khi quý khách hỏi về voucher hoặc ưu đãi, PHẢI nói rõ hạng thành viên hiện tại của quý khách (nếu đã đăng nhập) và mức giảm tự động theo hạng; đồng thời liệt kê rõ từng mã voucher thuộc hạng nào (Mọi hạng / Bạc / Vàng / Kim Cương...) và chỉ rõ những mã/loại voucher nào quý khách ĐỦ ĐIỀU KIỆN dùng ngay.

THÔNG TIN CỬA HÀNG:
- Tên: ${storeKnowledge.storeName} | Địa chỉ: ${storeKnowledge.storeAddress} | Hotline: ${storeKnowledge.storeHotline}

CÁC BẬC THÀNH VIÊN & ƯU ĐÃI TỰ ĐỘNG:
${storeKnowledge.tiersLines || 'Chưa có dữ liệu hạng thành viên.'}

BẢNG DỊCH VỤ BẢO DƯỠNG & SỬA CHỮA:
${storeKnowledge.servicesLines}

VOUCHER KHUYẾN MÃI ĐANG MỞ (KÈM HẠNG ÁP DỤNG):
${storeKnowledge.publicVouchersLines}

THÔNG TIN CÁ NHÂN CỦA QUÝ KHÁCH HIỆN TẠI:
* Hạng thành viên: ${userTierText}
${eligibleForUserVouchersText ? `* Mã công khai quý khách đủ hạng dùng ngay khi mua Online: ${eligibleForUserVouchersText}\n` : ''}* Đơn hàng gần nhất:
${userOrdersText}
* Ví voucher đã lưu:
${userVouchersText}

${historyText ? `LỊCH SỬ HỘI THOẠI GẦN ĐÂY:\n${historyText}\n\n` : ''}${
    constraints.isNonProductOnly
      ? ''
      : `DANH SÁCH SẢN PHẨM LIÊN QUAN TỪ HỆ THỐNG:\n${contextLines || 'Không tìm thấy mẫu khớp trực tiếp.'}\n\n`
  }CÂU HỎI HIỆN TẠI CỦA KHÁCH:
${question}`;

  const ai = getGemini();
  const completion = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents: prompt,
  });

  const replyText =
    completion?.text?.trim() ||
    'Tôi đã kiểm tra thông tin từ hệ thống để hỗ trợ quý khách bên dưới.';

  return {
    reply: replyText,
    suggestedProducts: constraints.isNonProductOnly
      ? []
      : pickSuggestedProductsForReply(enrichedProducts, replyText, 6),
  };
};

/**
 * Nhận diện đồng hồ từ hình ảnh (Gemini Vision) và tìm mẫu khớp/tương đồng trong shop (MySQL + Pinecone)
 */
export const identifyAndSearchByImage = async ({ buffer, mimeType = 'image/jpeg', message = '' }) => {
  const ai = getGemini();
  const base64Data = buffer.toString('base64');

  const visionPrompt = `Hãy phân tích hình ảnh này và trả về DUY NHẤT một JSON hợp lệ (không bọc markdown \`\`\`) với cấu trúc:
{
  "isWatch": true hoặc false,
  "brand": "tên thương hiệu nếu nhận diện được, không rõ thì để rỗng",
  "modelKeywords": "tên dòng/model nếu đoán được (VD: Submariner, Speedmaster, G-Shock, Nautilus, Datejust, Ballon Bleu, T-Race...), không rõ thì để rỗng",
  "dialColor": "màu mặt số",
  "strapMaterial": "loại dây (thép không gỉ, da, cao su, titanium...)",
  "movementGuess": "automatic | quartz | solar | smart | ''",
  "gender": "male | female | unisex",
  "styleSummary": "mô tả ngắn gọn bằng tiếng Việt kiểu dáng đồng hồ trong ảnh"
}`;

  const visionRes = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: visionPrompt },
        ],
      },
    ],
  });

  let parsed = {
    isWatch: true,
    brand: '',
    modelKeywords: '',
    dialColor: '',
    strapMaterial: '',
    movementGuess: '',
    gender: 'unisex',
    styleSummary: 'Đồng hồ đeo tay',
  };

  try {
    const raw = (visionRes?.text || '').replace(/```json|```/gi, '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = { ...parsed, ...JSON.parse(jsonMatch[0]) };
    }
  } catch {
    // Giữ parsed mặc định nếu JSON parse lỗi
  }

  if (parsed.isWatch === false) {
    return {
      reply:
        'Hình ảnh bạn vừa gửi có vẻ không phải là đồng hồ đeo tay. Quý khách vui lòng gửi ảnh rõ mặt đồng hồ để tôi tìm mẫu tương ứng trong cửa hàng nhé!',
      suggestedProducts: [],
    };
  }

  // 1. Tìm trực tiếp trong MySQL (ưu tiên brand + modelKeywords; nếu 0 kết quả thì thử modelKeywords toàn shop)
  const keywordMatches = [];
  const brandKeyword = String(parsed.brand || '').trim();
  const modelTokens = String(parsed.modelKeywords || '')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);

  const orConds = modelTokens.slice(0, 3).map((tok) => ({ name: { [Op.like]: `%${tok}%` } }));

  if (brandKeyword || orConds.length > 0) {
    let directProducts = await Product.findAll({
      where: {
        status: 'active',
        ...(orConds.length > 0 ? { [Op.or]: orConds } : {}),
      },
      include: [
        {
          model: Brand,
          as: 'brand',
          ...(brandKeyword
            ? { where: { name: { [Op.like]: `%${brandKeyword}%` } }, required: true }
            : {}),
        },
      ],
      attributes: ['id'],
      limit: 4,
    });

    if (directProducts.length === 0 && orConds.length > 0) {
      directProducts = await Product.findAll({
        where: { status: 'active', [Op.or]: orConds },
        attributes: ['id'],
        limit: 4,
      });
    }

    directProducts.forEach((p) => keywordMatches.push(Number(p.id)));
  }

  // 2. Kết hợp Pinecone semantic search
  const semanticQuery = [
    parsed.brand,
    parsed.modelKeywords,
    parsed.styleSummary,
    parsed.dialColor ? `mặt ${parsed.dialColor}` : '',
    parsed.strapMaterial ? `dây ${parsed.strapMaterial}` : '',
    parsed.movementGuess,
    message,
  ]
    .filter(Boolean)
    .join(', ');

  const [index, queryVector] = await Promise.all([
    ensurePineconeIndex(),
    embedText(semanticQuery || 'đồng hồ đeo tay chính hãng'),
  ]);

  const searchRes = await index.query({
    vector: queryVector,
    topK: 6,
    includeMetadata: true,
  });

  const mergedIds = [...keywordMatches];
  for (const m of searchRes.matches || []) {
    const pid = Number(m.metadata?.productId);
    if (pid && !mergedIds.includes(pid)) mergedIds.push(pid);
  }

  const enrichedProducts = await fetchAndEnrichProductsByIds(mergedIds.slice(0, 6), {
    prioritizeInStock: true,
  });

  const contextLines = formatProductsContext(enrichedProducts);

  const finalPrompt = `Bạn là Chuyên gia Tư vấn đồng hồ tại cửa hàng.
Khách hàng vừa gửi một hình ảnh đồng hồ${message ? ` kèm lời nhắn: "${message}"` : ''}.
Kết quả nhận diện từ ảnh:
- Hãng dự đoán: ${parsed.brand || 'Chưa rõ'}
- Dòng máy: ${parsed.modelKeywords || 'Chưa rõ'}
- Đặc điểm: ${parsed.styleSummary} (mặt ${parsed.dialColor || 'đặc trưng'}, dây ${parsed.strapMaterial || 'tiêu chuẩn'})

DANH SÁCH MẪU ĐỒNG HỒ KHỚP / TƯƠNG ĐỒNG TRONG CỬA HÀNG:
${contextLines || 'Hiện cửa hàng chưa có mẫu trùng khớp trực tiếp.'}

Hãy viết câu trả lời tiếng Việt ngắn gọn (3-5 câu), lịch sự: nêu nhận diện sơ bộ từ ảnh và giới thiệu các mẫu khớp hoặc tương đồng nhất đang có ở cửa hàng (luôn xưng hô với khách là "quý khách" — tuyệt đối không dùng "anh/chị" hay "bạn"; khi nhắc tên sản phẩm hãy gắn kèm link Markdown \`[Tên Sản Phẩm](/products/slug)\` theo đúng trường \`Link:\` ở trên; chỉ gọi là "cửa hàng" và không dùng "boutique" hay "BRU", tuyệt đối không ghi mã ID nội bộ, báo đúng giá và tình trạng còn/hết hàng từ danh sách trên).`;

  const finalRes = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents: finalPrompt,
  });

  const finalReply =
    finalRes?.text?.trim() ||
    `Từ hình ảnh quý khách gửi (${parsed.styleSummary}), tôi đã tìm thấy các mẫu phù hợp nhất bên dưới:`;

  return {
    reply: finalReply,
    visionSummary: parsed,
    suggestedProducts: pickSuggestedProductsForReply(enrichedProducts, finalReply, 6),
  };
};

export const generateBannerCopy = async ({
  productId = null,
  concept = 'obsidian-gold',
  buffer = null,
  mimeType = 'image/jpeg',
}) => {
  const ai = getGemini();
  let product = null;
  if (productId) {
    product = await Product.findByPk(productId, {
      include: [
        { model: Brand, as: 'brand' },
        { model: Feature, as: 'features', through: { attributes: [] } },
      ],
    });
  }

  const conceptNames = {
    'obsidian-gold': 'Đêm Đen Hoàng Kim (Haute Horlogerie sang trọng, quyền lực)',
    'rolex-emerald': 'Ngọc Lục Bảo Hoàng Gia (Di sản Thụy Sĩ tinh hoa)',
    'royal-marble': 'Cẩm Thạch Champagne (Thanh lịch, tinh tế)',
    'crimson-vip': 'Đặc Quyền VIP (Ưu đãi giới hạn, thu hút)',
  };

  const productInfo = product
    ? `Sản phẩm: ${product.name} | Hãng: ${product.brand?.name || 'BRU_WATCH'} | Máy: ${
        MOVEMENT_VI[product.loaiBoMay] || product.loaiBoMay || ''
      } | Kính: ${product.chatLieuKinh || 'Sapphire'} | Giá: ${Number(
        product.basePrice || 0
      ).toLocaleString('vi-VN')} VNĐ | Mô tả: ${product.description || ''}`
    : 'Chưa chọn sẵn sản phẩm từ kho, hãy dựa vào hình ảnh đính kèm để sáng tạo nội dung quảng cáo đồng hồ cao cấp.';

  const promptText = `Bạn là Giám Đốc Sáng Tạo cho boutique đồng hồ xa xỉ BRU_WATCH.
Hãy viết nội dung banner quảng cáo tiếng Việt thật đắt giá, sang trọng theo phong cách: ${
    conceptNames[concept] || conceptNames['obsidian-gold']
  }.
Thông tin đồng hồ: ${productInfo}

Trả về DUY NHẤT một JSON hợp lệ (không bọc \`\`\`) với cấu trúc:
{
  "eyebrow": "DÒNG CHỮ NHỎ IN HOA PHÍA TRÊN (tối đa 5 từ, VD: ROLEX HAUTE HORLOGERIE)",
  "title": "Tiêu đề chính ấn tượng, sang trọng (tối đa 8 từ)",
  "subtitle": "Câu mô tả ngắn gọn, cuốn hút giá trị chế tác (tối đa 18 từ)",
  "badge": "Nhãn nổi bật ngắn (tối đa 4 từ, VD: TUYỆT TÁC ĐỘC BẢN)",
  "buttonText": "Chữ trên nút bấm (tối đa 4 từ, VD: Khám Phá Ngay)"
}`;

  const parts = [];
  if (buffer) {
    parts.push({ inlineData: { data: buffer.toString('base64'), mimeType } });
  }
  parts.push({ text: promptText });

  const response = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents: [{ role: 'user', parts }],
  });

  let copy = {
    eyebrow: product?.brand?.name ? `${product.brand.name.toUpperCase()} COLLECTION` : 'BRU_WATCH GENÈVE',
    title: product?.name || 'Tuyệt Tác Thời Gian Đẳng Cấp Thụy Sĩ',
    subtitle: 'Chế tác tinh xảo chuẩn mực Haute Horlogerie, bảo hành chính hãng tại BRU_WATCH.',
    badge: 'CHÍNH HÃNG THỤY SĨ',
    buttonText: 'Khám Phá Ngay',
  };

  try {
    const raw = (response?.text || '').replace(/```json|```/gi, '').trim();
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      copy = { ...copy, ...JSON.parse(match[0]) };
    }
  } catch {
    // fallback to default copy
  }

  return copy;
};

/**
 * Tìm ảnh đồng hồ trên Internet qua Serper Google Images API
 */
export const searchWatchImages = async ({ query = '', productId = null }) => {
  if (!process.env.SERPER_API_KEY) {
    throw new Error('Thiếu cấu hình SERPER_API_KEY trong backend/.env');
  }

  let searchTerm = String(query || '').trim();
  if (!searchTerm && productId) {
    const product = await Product.findByPk(productId, {
      include: [{ model: Brand, as: 'brand' }],
    });
    if (product) {
      searchTerm = `${product.name} luxury watch dark studio`;
    }
  }

  if (!searchTerm) {
    throw new Error('Vui lòng chọn sản phẩm hoặc nhập từ khóa tìm ảnh');
  }

  const response = await fetch('https://google.serper.dev/images', {
    method: 'POST',
    headers: {
      'X-API-KEY': process.env.SERPER_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: searchTerm,
      num: 8,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Serper API lỗi (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const rawImages = Array.isArray(data?.images) ? data.images : [];

  return rawImages
    .filter((item) => item?.imageUrl && /^https?:\/\//i.test(item.imageUrl))
    .slice(0, 6)
    .map((item) => ({
      imageUrl: item.imageUrl,
      thumbnailUrl: item.thumbnailUrl || item.imageUrl,
      title: item.title || searchTerm,
      source: item.source || '',
    }));
};

export default {
  ensurePineconeIndex,
  syncProductsToPinecone,
  syncSingleProductToPinecone,
  removeProductFromPinecone,
  askWatchAdvisor,
  identifyAndSearchByImage,
  generateBannerCopy,
  searchWatchImages,
};
