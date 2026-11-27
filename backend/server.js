import app from './src/app.js';
import { connectDB } from './src/config/database.js';
import dotenv from 'dotenv';
import { startAutoCancelJob } from './src/services/orderAutoCancel.service.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Kết nối và đồng bộ Database
  await connectDB();

  // Khởi động tiến trình tự động hủy đơn online quá hạn thanh toán (15 phút, quét mỗi 60s)
  startAutoCancelJob(60, 15);

  // Khởi động lắng nghe cổng
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`🚀 Luxury Watch Server is running on port ${PORT}`);
    console.log(`👉 Health check: http://localhost:${PORT}/api/v1/health`);
    console.log(`👉 Watches API:  http://localhost:${PORT}/api/v1/watches`);
    console.log(`===============================================`);
  });
};

startServer();
