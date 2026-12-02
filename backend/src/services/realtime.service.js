let clientSequence = 1;
let eventSequence = 1;
const connectedClients = new Set();

/**
 * Kiểm tra xem client SSE hiện tại có quyền nhận sự kiện hay không
 */
const shouldDeliverToClient = (client, { positions, roles, adminIds } = {}) => {
  if (!client) return false;

  // Giới hạn theo danh sách adminId cụ thể (nếu truyền)
  if (Array.isArray(adminIds) && adminIds.length > 0) {
    if (!adminIds.map(Number).includes(Number(client.adminId))) {
      return false;
    }
  }

  // Giới hạn theo role ('admin' | 'staff')
  if (Array.isArray(roles) && roles.length > 0) {
    if (!roles.includes(client.role)) {
      return false;
    }
  }

  // Admin / Manager luôn nắm bắt được toàn bộ sự kiện điều phối cửa hàng
  const isManagerOrAdmin = client.role === 'admin' || client.position === 'manager';
  if (isManagerOrAdmin) {
    return true;
  }

  // Giới hạn theo position ('sales', 'warehouse', 'technician')
  if (Array.isArray(positions) && positions.length > 0) {
    return positions.includes(client.position);
  }

  return true;
};

/**
 * Đăng ký kết nối SSE cho nhân viên / Admin đã đăng nhập
 */
export const registerSseClient = (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client = {
    id: clientSequence++,
    res,
    adminId: req.user?.id || null,
    role: req.user?.role || 'staff',
    position: (req.user?.position || '').toLowerCase(),
    connectedAt: new Date().toISOString(),
  };

  connectedClients.add(client);

  // Gửi sự kiện bắt tay ban đầu
  try {
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        clientId: client.id,
        adminId: client.adminId,
        role: client.role,
        position: client.position,
        connectedAt: client.connectedAt,
      })}\n\n`
    );
  } catch {
    connectedClients.delete(client);
    return;
  }

  // Heartbeat định kỳ 25 giây để giữ kết nối không bị proxy/trình duyệt ngắt
  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      connectedClients.delete(client);
    }
  }, 25000);

  const cleanup = () => {
    clearInterval(heartbeat);
    connectedClients.delete(client);
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);
};

/**
 * Phát sự kiện realtime tới đúng các role/position liên quan
 */
export const emitAdminEvent = ({
  topic,
  action = 'updated',
  entityId = null,
  summary = null,
  positions = null,
  roles = null,
  adminIds = null,
  actorAdminId = null,
  meta = null,
}) => {
  if (!topic || connectedClients.size === 0) return;

  const payload = {
    id: `${Date.now()}-${eventSequence++}`,
    topic,
    action,
    entityId,
    summary,
    actorAdminId,
    meta,
    timestamp: new Date().toISOString(),
  };

  const serialized = `event: admin_update\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const client of Array.from(connectedClients)) {
    if (!shouldDeliverToClient(client, { positions, roles, adminIds })) {
      continue;
    }
    try {
      client.res.write(serialized);
    } catch {
      connectedClients.delete(client);
    }
  }
};

/**
 * Phát sự kiện an toàn sau khi Sequelize transaction commit thành công
 */
export const emitAfterCommit = (transaction, payload) => {
  if (!payload || !payload.topic) return;

  if (transaction && typeof transaction.afterCommit === 'function') {
    transaction.afterCommit(() => {
      try {
        emitAdminEvent(payload);
      } catch (err) {
        console.error('[Realtime Emit Error]:', err);
      }
    });
    return;
  }

  try {
    emitAdminEvent(payload);
  } catch (err) {
    console.error('[Realtime Emit Error]:', err);
  }
};

export const getConnectedAdminClientsCount = () => connectedClients.size;

export default {
  registerSseClient,
  emitAdminEvent,
  emitAfterCommit,
  getConnectedAdminClientsCount,
};
