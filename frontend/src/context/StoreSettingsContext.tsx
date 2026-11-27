'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiClient } from '@/lib/axios';

export interface StoreSettings {
  storeName: string;
  storeEmail: string;
  storeHotline: string;
  storeAddress: string;
  storeDescription: string;
  maxDiscountPercent: number;
}

const defaultSettings: StoreSettings = {
  storeName: 'BRU WATCH',
  storeEmail: 'bru241217@gmail.com',
  storeHotline: '0937811497',
  storeAddress: 'Số 88 Đồng Khởi, Phường Bến Nghé, Quận 1, TP. HCM',
  storeDescription: 'Cửa hàng bán lẻ và dịch vụ đồng hồ cao cấp.',
  maxDiscountPercent: 1.5,
};

interface StoreSettingsContextType {
  settings: StoreSettings;
  loading: boolean;
  refreshSettings: () => Promise<void>;
}

const StoreSettingsContext = createContext<StoreSettingsContextType>({
  settings: defaultSettings,
  loading: false,
  refreshSettings: async () => {},
});

export const StoreSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSettings>(defaultSettings);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchSettings = async () => {
    try {
      const res = await apiClient.get('/settings');
      if (res.data?.success && res.data?.data) {
        setSettings({
          storeName: res.data.data.storeName || defaultSettings.storeName,
          storeEmail: res.data.data.storeEmail || defaultSettings.storeEmail,
          storeHotline: res.data.data.storeHotline || defaultSettings.storeHotline,
          storeAddress: res.data.data.storeAddress || defaultSettings.storeAddress,
          storeDescription: res.data.data.storeDescription || defaultSettings.storeDescription,
          maxDiscountPercent: Number(res.data.data.maxDiscountPercent) || defaultSettings.maxDiscountPercent,
        });
      }
    } catch {
      // Giữ giá trị mặc định nếu mất kết nối
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  return (
    <StoreSettingsContext.Provider value={{ settings, loading, refreshSettings: fetchSettings }}>
      {children}
    </StoreSettingsContext.Provider>
  );
};

export const useStoreSettings = () => useContext(StoreSettingsContext);

export default StoreSettingsContext;
