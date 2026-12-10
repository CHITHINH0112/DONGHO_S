import dns from 'dns/promises';
import net from 'net';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import aiAdvisorService from '../services/aiAdvisor.service.js';

const isPrivateOrReservedIp = (ip) => {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fe80:') || norm.startsWith('fc') || norm.startsWith('fd')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(norm.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
};

export const chatWithAdvisor = asyncHandler(async (req, res) => {
  const { message, history } = req.body || {};

  if (!message || !String(message).trim()) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng nhập nội dung cần tư vấn',
    });
  }

  const result = await aiAdvisorService.askWatchAdvisor(String(message).trim(), history, {
    user: req.user || null,
  });

  return successResponse(res, {
    message: 'Tư vấn đồng hồ thành công',
    data: result,
  });
});

export const chatWithImage = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng chọn một hình ảnh đồng hồ để AI phân tích',
    });
  }

  const message = req.body?.message ? String(req.body.message).trim() : '';
  const result = await aiAdvisorService.identifyAndSearchByImage({
    buffer: req.file.buffer,
    mimeType: req.file.mimetype || 'image/jpeg',
    message,
  });

  return successResponse(res, {
    message: 'Phân tích hình ảnh đồng hồ thành công',
    data: result,
  });
});

export const generateBannerCopy = asyncHandler(async (req, res) => {
  const { productId, concept } = req.body || {};
  const result = await aiAdvisorService.generateBannerCopy({
    productId: productId ? Number(productId) : null,
    concept: concept ? String(concept) : 'obsidian-gold',
    buffer: req.file?.buffer || null,
    mimeType: req.file?.mimetype || 'image/jpeg',
  });

  return successResponse(res, {
    message: 'AI đã sáng tạo nội dung banner thành công',
    data: result,
  });
});

export const searchWatchImages = asyncHandler(async (req, res) => {
  const { query, productId } = req.body || {};
  const images = await aiAdvisorService.searchWatchImages({
    query: query ? String(query).trim() : '',
    productId: productId ? Number(productId) : null,
  });

  return successResponse(res, {
    message: 'Tìm kiếm hình ảnh thành công',
    data: images,
  });
});

export const proxyExternalImage = asyncHandler(async (req, res) => {
  const { url } = req.query;
  if (!url || !String(url).trim()) {
    return errorResponse(res, { statusCode: 400, message: 'Thiếu tham số url' });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(String(url));
  } catch {
    return errorResponse(res, { statusCode: 400, message: 'URL ảnh không hợp lệ' });
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return errorResponse(res, { statusCode: 400, message: 'Giao thức URL không hợp lệ' });
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    (net.isIP(host) && isPrivateOrReservedIp(host))
  ) {
    return errorResponse(res, { statusCode: 403, message: 'Không cho phép proxy địa chỉ nội bộ' });
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length || resolved.some((r) => isPrivateOrReservedIp(r.address))) {
      return errorResponse(res, { statusCode: 403, message: 'Không cho phép proxy tới địa chỉ IP nội bộ' });
    }
  } catch {
    return errorResponse(res, { statusCode: 400, message: 'Không phân giải được tên miền ảnh' });
  }

  const upstream = await fetch(parsedUrl.toString(), {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'image/jpeg,image/png,image/webp,image/gif,*/*;q=0.5',
    },
  });

  if (!upstream.ok) {
    return errorResponse(res, {
      statusCode: 502,
      message: `Không tải được ảnh từ nguồn ngoài (HTTP ${upstream.status})`,
    });
  }

  const contentType = (upstream.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
  if (!allowedMimes.includes(contentType)) {
    return errorResponse(res, { statusCode: 400, message: 'Định dạng ảnh không được hỗ trợ hoặc không an toàn' });
  }

  const contentLength = Number(upstream.headers.get('content-length') || 0);
  if (contentLength > 10 * 1024 * 1024) {
    return errorResponse(res, { statusCode: 413, message: 'Kích thước ảnh vượt quá giới hạn 10MB' });
  }

  const arrayBuffer = await upstream.arrayBuffer();
  if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
    return errorResponse(res, { statusCode: 413, message: 'Kích thước ảnh vượt quá giới hạn 10MB' });
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(Buffer.from(arrayBuffer));
});

export const syncVectorStore = asyncHandler(async (req, res) => {
  const result = await aiAdvisorService.syncProductsToPinecone();

  return successResponse(res, {
    message: 'Đồng bộ dữ liệu sản phẩm lên Pinecone thành công',
    data: result,
  });
});

export default {
  chatWithAdvisor,
  chatWithImage,
  generateBannerCopy,
  searchWatchImages,
  proxyExternalImage,
  syncVectorStore,
};
