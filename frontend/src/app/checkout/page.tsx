"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useAuth, UserAddress } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import apiClient from "@/lib/axios";
import PendingPaymentBanner from "@/components/PendingPaymentBanner";
import {
  savePendingUnpaidOrderHint,
  readPendingUnpaidOrderHint,
} from "@/utils/pendingPayment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  getAllProvinces,
  getDistricts,
  getWards,
} from "@/data/vietnamAdministrativeData";
import {
  faShieldHalved,
  faTruck,
  faStore,
  faCreditCard,
  faMoneyBillWave,
  faLock,
  faArrowRight,
  faArrowLeft,
  faLocationDot,
  faCheck,
  faBagShopping,
  faTicket,
  faXmark,
  faSpinner,
} from "@fortawesome/free-solid-svg-icons";

interface WalletVoucher {
  userVoucherId: number;
  voucherId: number;
  code: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount: number | null;
  startDate: string;
  endDate: string;
  applicableChannel: "online" | "offline" | "all";
  requiredTierName: string;
  isApplicable: boolean;
  inapplicableReason: string;
  estimatedDiscount: number;
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    cart,
    formatPrice,
    promoCode,
    discountRate,
    applyPromoCode,
    subtotalVND,
    subtotalUSD,
    clearCart,
    showToast,
    appliedVoucher,
    applyVoucher,
    removeVoucher,
    setIsVoucherDrawerOpen,
  } = useCart();
  const { user, addresses, createOrder, openAuthModal } = useAuth();

  // Selected delivery option
  const [deliveryMethod, setDeliveryMethod] = useState<"armored" | "salon">("armored");
  // Selected payment method
  const [paymentMethod, setPaymentMethod] = useState<"vnpay" | "armored_cod">("vnpay");

  // Dynamic Shipping Fee states (GHN Express dynamic rates)
  const [shippingFee, setShippingFee] = useState<number>(28000);
  const [shippingFeeLoading, setShippingFeeLoading] = useState<boolean>(false);
  const [shippingCarrier, setShippingCarrier] = useState<string>("Giao Hàng Nhanh (GHN Express)");
  const [shippingDeliveryType, setShippingDeliveryType] = useState<string>("GHN Nội Thành Hỏa Tốc");
  const [shippingEstimatedTime, setShippingEstimatedTime] = useState<string>("Trong 24 giờ (Hỏa tốc)");

  // Shipping address form or selected saved address
  const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
  const [selectedAddressId, setSelectedAddressId] = useState<string>(defaultAddr ? defaultAddr.id : "custom");

  const [customReceiverName, setCustomReceiverName] = useState(user ? user.name : "");
  const [customPhone, setCustomPhone] = useState(user ? user.phone : "");
  const [customAddress, setCustomAddress] = useState("");
  const [securityNotes, setSecurityNotes] = useState("");

  // Tự động đồng bộ thông tin user & địa chỉ mặc định sau khi AuthContext hydrate
  useEffect(() => {
    if (user) {
      setCustomReceiverName((prev) => prev || user.name || "");
      setCustomPhone((prev) => prev || user.phone || "");
    }
  }, [user]);

  const hasAutoSelectedRef = React.useRef(false);

  useEffect(() => {
    hasAutoSelectedRef.current = false;
    setSelectedAddressId("custom");
  }, [user?.id]);

  useEffect(() => {
    if (!hasAutoSelectedRef.current && addresses.length > 0 && selectedAddressId === "custom") {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      if (def) {
        setSelectedAddressId(def.id);
        hasAutoSelectedRef.current = true;
      }
    }
  }, [addresses, selectedAddressId]);

  // GHN Administrative Cascade States (Tỉnh/TP -> Quận/Huyện -> Phường/Xã)
  const [ghnProvinces, setGhnProvinces] = useState<{ id: number; name: string }[]>([]);
  const [ghnDistricts, setGhnDistricts] = useState<{ id: number; name: string }[]>([]);
  const [ghnWards, setGhnWards] = useState<{ code: string; name: string }[]>([]);

  const [selectedProvince, setSelectedProvince] = useState<string>("TP. Hồ Chí Minh");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("Quận 1");
  const [selectedWard, setSelectedWard] = useState<string>("Phường Bến Nghé");

  // 1. Tải danh sách Tỉnh/TP từ GHN API (với fallback danh mục offline)
  useEffect(() => {
    let isMounted = true;
    apiClient
      .get("/shipments/ghn/provinces")
      .then((res) => {
        if (isMounted && res.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
          const pMapped = res.data.data
            .filter((p: any) => p.ProvinceID !== 2002 && !p.ProvinceName?.includes("02") && !p.ProvinceName?.toLowerCase().includes("test"))
            .map((p: any) => ({ id: p.ProvinceID, name: p.ProvinceName }));
          setGhnProvinces(pMapped);
        }
      })
      .catch((err) => {
        console.warn("GHN Province API fallback to local:", err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Tải danh sách Quận/Huyện từ GHN API khi thay đổi Tỉnh/TP
  useEffect(() => {
    let isMounted = true;
    const matchedP = ghnProvinces.find(
      (p) => p.name.toLowerCase() === selectedProvince.toLowerCase()
    );
    if (matchedP) {
      apiClient
        .get(`/shipments/ghn/districts?province_id=${matchedP.id}`)
        .then((res) => {
          if (isMounted && res.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
            const dMapped = res.data.data.map((d: any) => ({ id: d.DistrictID, name: d.DistrictName }));
            setGhnDistricts(dMapped);
            if (dMapped.length > 0 && !dMapped.some((d: any) => d.name === selectedDistrict)) {
              setSelectedDistrict(dMapped[0].name);
            }
          }
        })
        .catch((err) => {
          console.warn("GHN District API fallback:", err);
          if (isMounted) setGhnDistricts([]);
        });
    } else {
      setGhnDistricts([]);
    }
    return () => {
      isMounted = false;
    };
  }, [selectedProvince, ghnProvinces]);

  // 3. Tải danh sách Phường/Xã từ GHN API khi thay đổi Quận/Huyện
  useEffect(() => {
    let isMounted = true;
    const matchedD = ghnDistricts.find(
      (d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()
    );
    if (matchedD) {
      apiClient
        .get(`/shipments/ghn/wards?district_id=${matchedD.id}`)
        .then((res) => {
          if (isMounted && res.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
            const wMapped = res.data.data.map((w: any) => ({ code: String(w.WardCode), name: w.WardName }));
            setGhnWards(wMapped);
            if (wMapped.length > 0 && !wMapped.some((w: any) => w.name === selectedWard)) {
              setSelectedWard(wMapped[0].name);
            }
          }
        })
        .catch((err) => {
          console.warn("GHN Ward API fallback:", err);
          if (isMounted) setGhnWards([]);
        });
    } else {
      setGhnWards([]);
    }
    return () => {
      isMounted = false;
    };
  }, [selectedDistrict, ghnDistricts]);

  // 4. Tính toán phí vận chuyển GHN động theo địa chỉ thực
  useEffect(() => {
    if (deliveryMethod === "salon") {
      setShippingFee(0);
      return;
    }

    let isMounted = true;
    let targetProvince = selectedProvince;
    let targetDistrict = selectedDistrict;
    let targetAddress = `${customAddress ? customAddress + ', ' : ''}${selectedWard}, ${selectedDistrict}, ${selectedProvince}`;
    let toDistId: number | undefined = undefined;
    let toWCode: string | undefined = undefined;

    const matchedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (matchedAddr && selectedAddressId !== "custom") {
      targetAddress = matchedAddr.address || "";
      targetProvince = matchedAddr.city || matchedAddr.address || "";
      targetDistrict = "";
    } else {
      const matchedD = ghnDistricts.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase());
      const matchedW = ghnWards.find((w) => w.name.toLowerCase() === selectedWard.toLowerCase());
      toDistId = matchedD?.id;
      toWCode = matchedW?.code;
    }

    const timer = setTimeout(() => {
      setShippingFeeLoading(true);
      apiClient
        .post("/shipments/fee", {
          province: targetProvince,
          district: targetDistrict,
          address: targetAddress,
          toDistrictId: toDistId,
          toWardCode: toWCode,
          weight: 500,
          value: subtotalVND,
        })
        .then((res) => {
          if (isMounted && res.data?.success && res.data.data?.fee) {
            setShippingFee(Number(res.data.data.fee));
            if (res.data.data.delivery_type) setShippingDeliveryType(res.data.data.delivery_type);
            if (res.data.data.estimated_deliver_time) setShippingEstimatedTime(res.data.data.estimated_deliver_time);
            if (res.data.data.carrier) setShippingCarrier(res.data.data.carrier);
          }
        })
        .catch((err) => {
          console.warn("GHN Fee calculate fallback:", err);
          if (isMounted) setShippingFee((prev) => (prev > 0 ? prev : 28000));
        })
        .finally(() => {
          if (isMounted) setShippingFeeLoading(false);
        });
    }, 350);

    setShippingFeeLoading(true);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [selectedProvince, selectedDistrict, selectedWard, customAddress, deliveryMethod, ghnDistricts, ghnWards, subtotalVND, selectedAddressId, addresses]);

  const provinces = React.useMemo(() => {
    if (ghnProvinces.length > 0) return ghnProvinces.map((p) => p.name);
    return getAllProvinces();
  }, [ghnProvinces]);

  const districts = React.useMemo(() => {
    if (ghnDistricts.length > 0) return ghnDistricts.map((d) => d.name);
    return selectedProvince ? getDistricts(selectedProvince) : [];
  }, [ghnDistricts, selectedProvince]);

  const effectiveDistrict = selectedDistrict || (districts.length > 0 ? districts[0] : "");

  const wards = React.useMemo(() => {
    if (ghnWards.length > 0) return ghnWards.map((w) => w.name);
    return selectedProvince && effectiveDistrict ? getWards(selectedProvince, effectiveDistrict) : [];
  }, [ghnWards, selectedProvince, effectiveDistrict]);

  const effectiveWard = selectedWard || (wards.length > 0 ? wards[0] : "");

  const handleProvinceChange = (newP: string) => {
    setSelectedProvince(newP);
    const matchedP = ghnProvinces.find(
      (p) => p.name.toLowerCase() === newP.toLowerCase()
    );
    if (matchedP) {
      apiClient
        .get(`/shipments/ghn/districts?province_id=${matchedP.id}`)
        .then((res) => {
          if (res.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
            const dMapped = res.data.data.map((d: any) => ({ id: d.DistrictID, name: d.DistrictName }));
            setGhnDistricts(dMapped);
            const firstD = dMapped[0];
            setSelectedDistrict(firstD.name);
            return apiClient.get(`/shipments/ghn/wards?district_id=${firstD.id}`);
          }
        })
        .then((res) => {
          if (res?.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
            const wMapped = res.data.data.map((w: any) => ({ code: String(w.WardCode), name: w.WardName }));
            setGhnWards(wMapped);
            setSelectedWard(wMapped[0].name);
          }
        })
        .catch((err) => {
          console.warn("GHN cascade fetch error:", err);
        });
    } else {
      const dists = getDistricts(newP);
      const firstD = dists.length > 0 ? dists[0] : "";
      setSelectedDistrict(firstD);
      if (firstD) {
        const wList = getWards(newP, firstD);
        setSelectedWard(wList.length > 0 ? wList[0] : "");
      } else {
        setSelectedWard("");
      }
    }
  };

  const handleDistrictChange = (newD: string) => {
    setSelectedDistrict(newD);
    const matchedD = ghnDistricts.find(
      (d) => d.name.toLowerCase() === newD.toLowerCase()
    );
    if (matchedD) {
      apiClient
        .get(`/shipments/ghn/wards?district_id=${matchedD.id}`)
        .then((res) => {
          if (res.data?.success && Array.isArray(res.data?.data) && res.data.data.length > 0) {
            const wMapped = res.data.data.map((w: any) => ({ code: String(w.WardCode), name: w.WardName }));
            setGhnWards(wMapped);
            if (wMapped.length > 0) {
              setSelectedWard(wMapped[0].name);
            }
          }
        })
        .catch((err) => {
          console.warn("GHN Wards fetch error:", err);
        });
    } else {
      const wList = getWards(selectedProvince, newD);
      setSelectedWard(wList.length > 0 ? wList[0] : "");
    }
  };

  // Voucher Wallet State
  const [walletVouchers, setWalletVouchers] = useState<WalletVoucher[]>([]);
  const [selectedVoucher, setSelectedVoucher] = useState<WalletVoucher | null>(null);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [voucherLoading, setVoucherLoading] = useState(false);

  // Sync with applied voucher from Cart / Voucher Drawer
  useEffect(() => {
    if (appliedVoucher) {
      setSelectedVoucher({
        userVoucherId: appliedVoucher.userVoucherId || 0,
        voucherId: appliedVoucher.voucherId,
        code: appliedVoucher.code,
        discountType: appliedVoucher.discountType,
        discountValue: appliedVoucher.discountValue,
        minOrderValue: appliedVoucher.minOrderValue,
        maxDiscountAmount: appliedVoucher.maxDiscountAmount,
        startDate: "",
        endDate: "",
        applicableChannel: "online",
        requiredTierName: "",
        isApplicable: true,
        inapplicableReason: "",
        estimatedDiscount: appliedVoucher.discountAmount,
      });
    } else {
      setSelectedVoucher(null);
    }
  }, [appliedVoucher]);

  // Fetch Wallet Vouchers for Checkout
  useEffect(() => {
    if (user && subtotalVND > 0) {
      setVoucherLoading(true);
      apiClient
        .get(`/vouchers/my-wallet?channel=online&subtotal=${subtotalVND}`)
        .then((res) => {
          if (res.data?.data) {
            setWalletVouchers(res.data.data);
            // If previous selected voucher no longer applicable, update it
            if (selectedVoucher) {
              const updated = res.data.data.find((v: WalletVoucher) => v.voucherId === selectedVoucher.voucherId);
              if (updated && updated.isApplicable) {
                setSelectedVoucher(updated);
              } else if (updated && !updated.isApplicable) {
                setSelectedVoucher(null);
                removeVoucher();
                showToast(`Mã "${selectedVoucher.code}" không còn thỏa mãn điều kiện đơn hàng.`);
              }
            }
          }
        })
        .catch((err) => console.error("Lỗi lấy voucher ví:", err))
        .finally(() => setVoucherLoading(false));
    }
  }, [user, subtotalVND]);

  // Calculate MemberTier auto-discount (khớp Backend order.service.js)
  const tierDiscountPercent = user
    ? Math.min(100, Math.max(0, Number(user.tier?.discountPercent ?? user.discountPercent ?? 0)))
    : 0;
  const tierDiscountVND =
    tierDiscountPercent > 0 ? Math.round((subtotalVND * tierDiscountPercent) / 100) : 0;
  const amountAfterTierVND = Math.max(0, subtotalVND - tierDiscountVND);

  // Calculate voucher discount (trên phần tiền sau ưu đãi hạng)
  let voucherDiscountVND = 0;
  if (selectedVoucher && selectedVoucher.isApplicable) {
    if (selectedVoucher.discountType === "percent") {
      voucherDiscountVND = (amountAfterTierVND * Number(selectedVoucher.discountValue)) / 100;
      if (selectedVoucher.maxDiscountAmount) {
        voucherDiscountVND = Math.min(voucherDiscountVND, Number(selectedVoucher.maxDiscountAmount));
      }
    } else {
      voucherDiscountVND = Math.min(amountAfterTierVND, Number(selectedVoucher.discountValue));
    }
    voucherDiscountVND = Math.round(voucherDiscountVND);
  }

  const effectiveShippingFee = deliveryMethod === "salon" ? 0 : shippingFee;
  const finalSubtotalVND = Math.max(0, amountAfterTierVND * (1 - discountRate) - voucherDiscountVND + effectiveShippingFee);
  const GHN_COD_LIMIT_VND = 50_000_000;
  const isCodBlockedByGhnLimit = deliveryMethod !== "salon" && finalSubtotalVND > GHN_COD_LIMIT_VND;
  const exchangeRate = subtotalVND > 0 ? subtotalUSD / subtotalVND : 0.00004;
  const finalSubtotalUSD = Math.max(0, finalSubtotalVND * exchangeRate);

  useEffect(() => {
    if (isCodBlockedByGhnLimit && paymentMethod === "armored_cod") {
      setPaymentMethod("vnpay");
    }
  }, [isCodBlockedByGhnLimit, paymentMethod]);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [hasPendingUnpaidOrder, setHasPendingUnpaidOrder] = useState<boolean>(() =>
    Boolean(readPendingUnpaidOrderHint(user?.id))
  );

  useEffect(() => {
    const handlePageShow = () => {
      setIsSubmittingOrder(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      showToast("Quý khách vui lòng đăng nhập tài khoản để hoàn tất đặt hàng bảo mật.");
      openAuthModal("login");
      return;
    }

    if (cart.length === 0) {
      showToast("Giỏ hàng của Quý khách đang trống.");
      return;
    }

    if (isSubmittingOrder) return;

    if (isCodBlockedByGhnLimit && paymentMethod === "armored_cod") {
      showToast("Đơn giao tận nơi trên 50.000.000đ vượt hạn mức thu hộ COD của GHN. Vui lòng chọn VNPay hoặc Nhận tại Boutique.");
      setPaymentMethod("vnpay");
      return;
    }

    // Kiểm tra mọi sản phẩm có variantId hợp lệ trước khi gửi
    const invalidCartItem = cart.find((c) => !c.selectedVariant?.id);
    if (invalidCartItem) {
      showToast(`Sản phẩm "${invalidCartItem.watch.name}" chưa chọn phiên bản hợp lệ.`);
      return;
    }

    // Determine final address
    const BOUTIQUE_PICKUP_ADDR =
      "Boutique BRU_WATCH - Số 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh";
    let finalAddress: UserAddress;
    const matchedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (deliveryMethod === "salon") {
      finalAddress = {
        id: `ADDR-SALON-${Date.now()}`,
        receiverName: customReceiverName.trim() || matchedAddr?.receiverName || user?.name || "Quý khách",
        phone: customPhone.trim() || matchedAddr?.phone || user?.phone || "",
        address: BOUTIQUE_PICKUP_ADDR,
        city: "TP. Hồ Chí Minh",
        isDefault: false,
        tag: "Boutique",
      };
    } else if (matchedAddr && selectedAddressId !== "custom") {
      finalAddress = matchedAddr;
    } else {
      const fullAddr = customAddress.trim() && effectiveWard
        ? `${customAddress.trim()}, ${effectiveWard}, ${effectiveDistrict}, ${selectedProvince}`
        : customAddress.trim()
          ? `${customAddress.trim()}, ${selectedProvince}`
          : "";

      if (!customAddress.trim()) {
        showToast("Quý khách vui lòng điền địa chỉ số nhà, tên đường nhận hàng.");
        return;
      }

      finalAddress = {
        id: `ADDR-${Date.now()}`,
        receiverName: customReceiverName.trim() || user?.name || "Quý khách",
        phone: customPhone.trim() || user?.phone || "",
        address: fullAddr,
        city: selectedProvince,
        isDefault: false,
        tag: "Tư gia",
      };
    }

    // Chuẩn hóa và xác thực số điện thoại di động Việt Nam (10 chữ số)
    const rawPhone = finalAddress.phone || "";
    let cleanedPhone = rawPhone.replace(/[^\d+]/g, "");
    if (cleanedPhone.startsWith("+84")) {
      cleanedPhone = "0" + cleanedPhone.slice(3);
    } else if (cleanedPhone.startsWith("84") && cleanedPhone.length > 9) {
      cleanedPhone = "0" + cleanedPhone.slice(2);
    }
    cleanedPhone = cleanedPhone.replace(/\D/g, "");

    const vnPhoneRegex = /^(0)(3[2-9]|5[25689]|7[06-9]|8[1-9]|9[0-9])[0-9]{7}$/;
    if (!cleanedPhone || !vnPhoneRegex.test(cleanedPhone)) {
      showToast("Số điện thoại nhận hàng không hợp lệ (yêu cầu 10 chữ số thật của Việt Nam, ví dụ: 0918888888).");
      return;
    }
    finalAddress.phone = cleanedPhone;

    watchAudio.chime();
    setIsSubmittingOrder(true);

    // Call backend API FIRST before writing local order history or clearing cart
    try {
      const parsedAddressId =
        deliveryMethod === "salon" || selectedAddressId === "custom"
          ? null
          : !isNaN(Number(selectedAddressId))
          ? Number(selectedAddressId)
          : null;

      const generatedCode = `ORD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const orderPayload = {
        orderCode: generatedCode,
        userId: Number(user.id) || null,
        userAddressId: parsedAddressId,
        receiverName: finalAddress.receiverName,
        receiverPhone: cleanedPhone,
        shippingAddress: finalAddress.address,
        items: cart.map((c) => ({
          variantId: c.selectedVariant!.id,
          quantity: c.quantity,
        })),
        paymentMethod: paymentMethod === "vnpay" ? "vnpay" : "cod",
        banOnlineHoacOffline: "online",
        voucherId: selectedVoucher ? selectedVoucher.voucherId : null,
        shippingFee: effectiveShippingFee,
        securityNotes: securityNotes.trim() || undefined,
      };

      const res = await apiClient.post("/orders", orderPayload);
      if (res.data?.success) {
        const createdOrder = res.data?.data;
        const paymentUrl = res.data?.meta?.paymentUrl || createdOrder?.paymentUrl;
        const localRecorded = createOrder({
          items: cart.map((c) => ({ watch: c.watch, quantity: c.quantity, variant: c.selectedVariant })),
          totalVND: finalSubtotalVND,
          totalUSD: finalSubtotalUSD,
          paymentMethod,
          shippingAddress: finalAddress,
        });
        if (createdOrder?.id && paymentUrl) {
          savePendingUnpaidOrderHint(
            {
              ...createdOrder,
              itemsCount: cart.length,
              primaryItemName: cart[0]?.watch?.name,
            },
            paymentUrl
          );
        }
        clearCart();
        if (paymentUrl) {
          window.location.href = paymentUrl;
          return;
        }
        router.push(
          `/checkout/success?orderId=${encodeURIComponent(
            String(createdOrder?.id || localRecorded.id)
          )}`
        );
      } else {
        const errorMsg = res.data?.message || "Không thể khởi tạo đơn hàng. Vui lòng kiểm tra lại.";
        showToast(errorMsg);
      }
    } catch (orderErr: any) {
      console.error("Backend order submission error:", orderErr);
      const errorMsg =
        orderErr.response?.data?.message ||
        orderErr.message ||
        "Lỗi khi gửi đơn hàng lên hệ thống. Quý khách vui lòng kiểm tra lại thông tin.";
      showToast(errorMsg);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  if (cart.length === 0) {
    return (
      <>
        <PendingPaymentBanner
          variant="checkout-empty"
          onHasPendingChange={setHasPendingUnpaidOrder}
        />
        {!hasPendingUnpaidOrder && (
          <div className="min-h-screen pt-32 pb-20 px-4 sm:px-8 max-w-3xl mx-auto text-center flex flex-col items-center justify-center">
            <div className="w-18 h-18 rounded-full bg-[#006039]/15 border border-[#d4af37]/25 flex items-center justify-center text-[#d4af37] mb-6">
              <FontAwesomeIcon icon={faBagShopping} className="w-7 h-7" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
              Giỏ Hàng Hiện Đang Trống
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mt-2.5 font-light leading-relaxed">
              Quý khách chưa chọn sản phẩm nào. Hãy khám phá bộ sưu tập đồng hồ chính hãng của chúng tôi.
            </p>
            <Link
              href="/products"
              className="mt-8 px-8 py-3.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-medium text-xs uppercase tracking-[0.14em] shadow-lg shadow-[#d4af37]/20 transition-all hover:brightness-105"
            >
              Khám Phá Bộ Sưu Tập
            </Link>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="relative min-h-screen pt-28 pb-24 px-4 sm:px-8 max-w-6xl mx-auto">
      {/* Subtle Ambient Surface Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full bg-[#d4af37]/[0.04] blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[480px] h-[480px] rounded-full bg-[#006039]/[0.05] blur-3xl" />
      </div>

      {/* Header & Minimal Stepper */}
      <div className="flex flex-col items-center text-center max-w-xl mx-auto mb-12 space-y-4">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <Link href="/cart" className="hover:text-[#d4af37] transition-colors inline-flex items-center gap-1.5">
            <FontAwesomeIcon icon={faArrowLeft} className="w-3 h-3" />
            <span>Giỏ hàng</span>
          </Link>
          <span className="text-[#d4af37]/40">/</span>
          <span className="text-[#d4af37] font-medium">Thanh toán</span>
          <span className="text-[#d4af37]/40">/</span>
          <span>Hoàn tất</span>
        </div>

        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-foreground tracking-tight">
            Thanh Toán Đơn Hàng
          </h1>
          <p className="text-sm text-muted-foreground mt-2 font-light">
            Giao nhận bảo hiểm 100% giá trị và bảo hành điện tử chính hãng.
          </p>
        </div>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left Column: Checkout Steps (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Delivery Mode */}
          <section className="p-6 sm:p-8 rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0d1812]/90 dark:to-[#08100c]/95 border border-[#d4af37]/15 shadow-sm space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 flex items-center justify-center text-[#d4af37] shrink-0">
                <FontAwesomeIcon icon={faTruck} className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                  Hình Thức Nhận Hàng
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                onClick={() => {
                  watchAudio.tick();
                  setDeliveryMethod("armored");
                }}
                className={`p-5 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between gap-3 ${
                  deliveryMethod === "armored"
                    ? "bg-[#006039]/10 dark:bg-[#006039]/15 border-[#d4af37]/45 shadow-md shadow-black/10"
                    : "bg-secondary/40 dark:bg-white/[0.02] border-black/[0.06] dark:border-white/[0.06] hover:border-[#d4af37]/30"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-medium text-foreground">
                      Giao Hàng Tận Nơi
                    </span>
                    <span className="text-xs font-medium tabular-nums text-[#d4af37]">
                      {shippingFeeLoading
                        ? "Đang tính..."
                        : shippingFee > 0
                        ? formatPrice(0, shippingFee)
                        : "Miễn phí"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-muted-foreground font-light leading-relaxed">
                    Đóng gói niêm phong và bảo hiểm toàn phần qua GHN Express.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3 text-[#d4af37]" />
                  <span>Bảo hiểm 100% giá trị</span>
                </div>
              </label>

              <label
                onClick={() => {
                  watchAudio.tick();
                  setDeliveryMethod("salon");
                }}
                className={`p-5 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between gap-3 ${
                  deliveryMethod === "salon"
                    ? "bg-[#d4af37]/10 border-[#d4af37]/50 shadow-md shadow-[#d4af37]/5"
                    : "bg-secondary/40 dark:bg-white/[0.02] border-black/[0.06] dark:border-white/[0.06] hover:border-[#d4af37]/30"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-medium text-foreground">
                      Nhận Tại Boutique
                    </span>
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Miễn phí
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-muted-foreground font-light leading-relaxed">
                    Kiểm tra và bàn giao trực tiếp tại phòng khách VIP Salon.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#b38f28] dark:text-[#d4af37] font-medium">
                  <FontAwesomeIcon icon={faStore} className="w-3 h-3" />
                  <span>Quận 8, TP. Hồ Chí Minh</span>
                </div>
              </label>
            </div>
          </section>

          {/* Section 2: Address & Receiver */}
          <section className="p-6 sm:p-8 rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0d1812]/90 dark:to-[#08100c]/95 border border-[#d4af37]/15 shadow-sm space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 flex items-center justify-center text-[#d4af37] shrink-0">
                <FontAwesomeIcon icon={faLocationDot} className="w-3.5 h-3.5" />
              </div>
              <h2 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                Thông Tin Người Nhận
              </h2>
            </div>

            {/* Saved Addresses */}
            {user && addresses.length > 0 && deliveryMethod === "armored" && (
              <div className="space-y-3">
                <span className="text-xs font-medium text-muted-foreground block">
                  Địa chỉ đã lưu
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      onClick={() => {
                        watchAudio.tick();
                        setSelectedAddressId(addr.id);
                      }}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                        selectedAddressId === addr.id
                          ? "border-[#d4af37]/50 bg-[#d4af37]/[0.07]"
                          : "border-black/[0.06] dark:border-white/[0.06] bg-secondary/30 dark:bg-white/[0.02] hover:border-[#d4af37]/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-sm font-medium text-foreground">
                          {addr.receiverName}
                        </span>
                        <span className="text-[11px] font-medium text-[#b38f28] dark:text-[#d4af37] px-2 py-0.5 rounded-full bg-[#d4af37]/10">
                          {addr.tag}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-1.5 font-light">
                        {addr.address && addr.city && addr.address.includes(addr.city)
                          ? addr.address
                          : `${addr.address}${addr.city ? `, ${addr.city}` : ""}`}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {addr.phone}
                      </p>
                    </label>
                  ))}

                  <label
                    onClick={() => {
                      watchAudio.tick();
                      setSelectedAddressId("custom");
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-center text-xs font-medium ${
                      selectedAddressId === "custom"
                        ? "border-[#d4af37]/50 bg-[#d4af37]/[0.07] text-[#d4af37]"
                        : "border-black/[0.08] dark:border-white/[0.08] bg-secondary/20 dark:bg-white/[0.01] text-muted-foreground hover:text-foreground hover:border-[#d4af37]/30"
                    }`}
                  >
                    + Nhập địa chỉ khác
                  </label>
                </div>
              </div>
            )}

            {/* Custom address inputs */}
            {(selectedAddressId === "custom" || !user || deliveryMethod === "salon") && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Nhập họ tên người nhận"
                      value={customReceiverName}
                      onChange={(e) => setCustomReceiverName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-secondary/40 dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#d4af37]/60 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none transition-colors"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Số điện thoại
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="VD: 0918 888 888"
                      value={customPhone}
                      onChange={(e) => setCustomPhone(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-secondary/40 dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#d4af37]/60 text-sm text-foreground tabular-nums placeholder:text-muted-foreground/60 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                {deliveryMethod === "armored" ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground block">
                        Địa chỉ cụ thể
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Số nhà, tên đường, tòa nhà..."
                        value={customAddress}
                        onChange={(e) => setCustomAddress(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl bg-secondary/40 dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#d4af37]/60 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none transition-colors"
                      />
                    </div>

                    {/* GHN 3-Level Administrative Cascade */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground block">
                          Tỉnh / Thành phố
                        </label>
                        <select
                          value={selectedProvince}
                          onChange={(e) => handleProvinceChange(e.target.value)}
                          className="w-full px-3.5 py-3 rounded-xl bg-secondary/40 dark:bg-[#0c1611] border border-black/[0.08] dark:border-white/[0.08] text-sm text-foreground focus:outline-none focus:border-[#d4af37]/60 transition-colors"
                        >
                          {provinces.map((p) => (
                            <option key={p} value={p} className="bg-card dark:bg-[#0c1611] text-foreground">
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground block">
                          Quận / Huyện
                        </label>
                        <select
                          value={effectiveDistrict}
                          onChange={(e) => handleDistrictChange(e.target.value)}
                          className="w-full px-3.5 py-3 rounded-xl bg-secondary/40 dark:bg-[#0c1611] border border-black/[0.08] dark:border-white/[0.08] text-sm text-foreground focus:outline-none focus:border-[#d4af37]/60 transition-colors"
                        >
                          {districts.map((d) => (
                            <option key={d} value={d} className="bg-card dark:bg-[#0c1611] text-foreground">
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground block">
                          Phường / Xã
                        </label>
                        <select
                          value={effectiveWard}
                          onChange={(e) => setSelectedWard(e.target.value)}
                          className="w-full px-3.5 py-3 rounded-xl bg-secondary/40 dark:bg-[#0c1611] border border-black/[0.08] dark:border-white/[0.08] text-sm text-foreground focus:outline-none focus:border-[#d4af37]/60 transition-colors"
                        >
                          {wards.map((w) => (
                            <option key={w} value={w} className="bg-card dark:bg-[#0c1611] text-foreground">
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#d4af37]/[0.06] border border-[#d4af37]/20 text-xs sm:text-[13px] space-y-1">
                    <span className="font-medium text-[#b38f28] dark:text-[#d4af37] block">
                      Địa điểm nhận hàng
                    </span>
                    <p className="text-muted-foreground font-light leading-relaxed">
                      BRU_WATCH Boutique — 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Special Instructions */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground block">
                Ghi chú (không bắt buộc)
              </label>
              <input
                type="text"
                placeholder="Thời gian nhận mong muốn hoặc yêu cầu riêng..."
                value={securityNotes}
                onChange={(e) => setSecurityNotes(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-secondary/40 dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#d4af37]/60 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none transition-colors"
              />
            </div>
          </section>

          {/* Section 3: Payment Method */}
          <section className="p-6 sm:p-8 rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0d1812]/90 dark:to-[#08100c]/95 border border-[#d4af37]/15 shadow-sm space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 flex items-center justify-center text-[#d4af37] shrink-0">
                <FontAwesomeIcon icon={faCreditCard} className="w-3.5 h-3.5" />
              </div>
              <h2 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                Phương Thức Thanh Toán
              </h2>
            </div>

            <div className="space-y-3">
              {/* Option 1: VNPay */}
              <label
                onClick={() => {
                  watchAudio.tick();
                  setPaymentMethod("vnpay");
                }}
                className={`p-4 sm:p-5 rounded-2xl border transition-all duration-300 cursor-pointer flex items-center justify-between gap-4 ${
                  paymentMethod === "vnpay"
                    ? "bg-[#006039]/10 dark:bg-[#006039]/15 border-[#d4af37]/45 shadow-sm"
                    : "bg-secondary/30 dark:bg-white/[0.02] border-black/[0.06] dark:border-white/[0.06] hover:border-[#d4af37]/30"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-black/5 dark:bg-black/40 border border-[#d4af37]/20 flex items-center justify-center text-[#d4af37] shrink-0">
                    <FontAwesomeIcon icon={faCreditCard} className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-medium text-foreground">
                      Cổng Thanh Toán VNPay
                    </h3>
                    <p className="text-xs sm:text-[13px] text-muted-foreground font-light mt-0.5">
                      Hỗ trợ VNPAY-QR và thẻ ATM nội địa.
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    paymentMethod === "vnpay"
                      ? "border-[#d4af37] bg-[#d4af37] text-black text-[10px]"
                      : "border-black/20 dark:border-white/20"
                  }`}
                >
                  {paymentMethod === "vnpay" && <FontAwesomeIcon icon={faCheck} />}
                </div>
              </label>

              {/* Option 2: COD */}
              <label
                onClick={() => {
                  if (isCodBlockedByGhnLimit) {
                    showToast("Đơn giao tận nơi trên 50.000.000đ vượt hạn mức thu hộ COD của GHN. Vui lòng chọn VNPay hoặc Nhận tại Boutique.");
                    return;
                  }
                  watchAudio.tick();
                  setPaymentMethod("armored_cod");
                }}
                className={`p-4 sm:p-5 rounded-2xl border transition-all duration-300 flex items-center justify-between gap-4 ${
                  isCodBlockedByGhnLimit
                    ? "opacity-55 cursor-not-allowed bg-secondary/20 dark:bg-white/[0.01] border-red-500/25"
                    : paymentMethod === "armored_cod"
                    ? "cursor-pointer bg-[#d4af37]/[0.08] border-[#d4af37]/45 shadow-sm"
                    : "cursor-pointer bg-secondary/30 dark:bg-white/[0.02] border-black/[0.06] dark:border-white/[0.06] hover:border-[#d4af37]/30"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-black/5 dark:bg-black/40 border border-[#d4af37]/20 flex items-center justify-center text-[#d4af37] shrink-0">
                    <FontAwesomeIcon icon={faMoneyBillWave} className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-medium text-foreground">
                      Thanh Toán Khi Nhận Hàng (COD)
                    </h3>
                    <p className="text-xs sm:text-[13px] text-muted-foreground font-light mt-0.5">
                      Kiểm tra đồng hồ trước khi thanh toán (hạn mức GHN tối đa 50.000.000đ).
                    </p>
                    {isCodBlockedByGhnLimit && (
                      <p className="text-xs text-red-500 dark:text-red-400 font-medium mt-1">
                        Đơn giao tận nơi vượt 50.000.000đ (hạn mức COD của GHN). Vui lòng chọn VNPay hoặc Nhận tại Boutique.
                      </p>
                    )}
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    !isCodBlockedByGhnLimit && paymentMethod === "armored_cod"
                      ? "border-[#d4af37] bg-[#d4af37] text-black text-[10px]"
                      : "border-black/20 dark:border-white/20"
                  }`}
                >
                  {!isCodBlockedByGhnLimit && paymentMethod === "armored_cod" && <FontAwesomeIcon icon={faCheck} />}
                </div>
              </label>

            </div>
          </section>
        </div>

        {/* Right Column: Order Summary (5 cols) */}
        <div className="lg:col-span-5">
          <div className="p-6 sm:p-8 rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0e1a13]/95 dark:to-[#070e0a] border border-[#d4af37]/20 space-y-6 sticky top-28 shadow-xl shadow-black/15">
            <div className="flex items-baseline justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
              <h2 className="font-serif text-xl font-normal text-foreground">
                Tóm Tắt Đơn Hàng
              </h2>
              <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium">
                {cart.length} sản phẩm
              </span>
            </div>

            {/* Cart Items list */}
            <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-72 overflow-y-auto pr-1">
              {cart.map((entry) => {
                const { watch, quantity, selectedVariant } = entry;
                const entryKey = entry.id || (selectedVariant ? `${watch.id}-${selectedVariant.id}` : watch.id);
                const itemImg = selectedVariant?.images?.[0] || watch.image;
                const itemVND = selectedVariant ? selectedVariant.priceVND : watch.priceVND;
                const itemUSD = selectedVariant ? selectedVariant.priceUSD : watch.priceUSD;

                return (
                  <div key={entryKey} className="py-3.5 first:pt-0 last:pb-0 flex items-center gap-4">
                    <div className="relative w-16 h-16 rounded-2xl bg-secondary/40 dark:bg-black/40 border border-[#d4af37]/15 overflow-hidden shrink-0">
                      <Image
                        src={itemImg}
                        alt={watch.name}
                        fill
                        unoptimized
                        onError={(e) => {
                          const target = e.currentTarget as HTMLImageElement;
                          if (!target.src.includes("submariner-emerald.jpg")) {
                            target.src = "/images/submariner-emerald.jpg";
                          }
                        }}
                        className="object-contain p-1.5"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <span className="text-[11px] font-medium text-[#b38f28] dark:text-[#d4af37] block">
                        {watch.brand}
                      </span>
                      <h3 className="font-serif text-sm font-medium text-foreground truncate">
                        {watch.name}
                      </h3>
                      {selectedVariant?.mauMatSo && (
                        <p className="text-xs text-muted-foreground truncate font-light">
                          {selectedVariant.mauMatSo}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-muted-foreground">Số lượng: {quantity}</span>
                        <span className="font-medium text-foreground tabular-nums">
                          {formatPrice(itemUSD * quantity, itemVND * quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Voucher Wallet Selector */}
            <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground flex items-center gap-2">
                  <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                  <span>Ưu đãi Voucher</span>
                </span>
                {user && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">
                    {walletVouchers.length} mã
                  </span>
                )}
              </div>

              {user ? (
                selectedVoucher ? (
                  <div className="p-3.5 rounded-2xl bg-[#006039]/10 border border-[#d4af37]/30 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground text-sm tracking-wide">
                          {selectedVoucher.code}
                        </span>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          -
                          {selectedVoucher.discountType === "percent"
                            ? `${selectedVoucher.discountValue}%`
                            : formatPrice(0, selectedVoucher.discountValue)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground font-light mt-0.5 tabular-nums">
                        Giảm {formatPrice(0, voucherDiscountVND)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsVoucherModalOpen(true)}
                        className="text-xs font-medium text-[#b38f28] dark:text-[#d4af37] hover:underline cursor-pointer"
                      >
                        Đổi mã
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVoucher(null);
                          removeVoucher();
                        }}
                        className="text-muted-foreground hover:text-destructive text-xs p-1 cursor-pointer transition-colors"
                        title="Gỡ mã"
                      >
                        <FontAwesomeIcon icon={faXmark} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      watchAudio.tick();
                      setIsVoucherModalOpen(true);
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-secondary/40 dark:bg-white/[0.03] hover:bg-secondary/70 dark:hover:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] hover:border-[#d4af37]/40 text-xs sm:text-[13px] text-foreground flex items-center justify-between transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 font-light">
                      <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                      <span>Chọn mã giảm giá</span>
                    </span>
                    <FontAwesomeIcon icon={faArrowRight} className="text-xs text-muted-foreground" />
                  </button>
                )
              ) : (
                <div className="p-3.5 rounded-2xl bg-secondary/30 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span className="font-light">Đăng nhập để áp dụng mã ưu đãi</span>
                  <Link href="/account" className="text-[#b38f28] dark:text-[#d4af37] hover:underline font-medium shrink-0">
                    Đăng nhập
                  </Link>
                </div>
              )}
            </div>

            {/* Price Calculations */}
            <div className="space-y-2.5 text-[13px] pt-4 border-t border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex justify-between text-muted-foreground font-light">
                <span>Tạm tính</span>
                <span className="tabular-nums text-foreground">{formatPrice(subtotalUSD, subtotalVND)}</span>
              </div>

              {tierDiscountVND > 0 && (
                <div className="flex justify-between text-[#9a761c] dark:text-[#d4af37] font-light">
                  <span>Ưu đãi hạng {user?.tier?.name || user?.tierName || "Thành viên"} (-{tierDiscountPercent}%)</span>
                  <span className="font-medium tabular-nums">-{formatPrice(0, tierDiscountVND)}</span>
                </div>
              )}

              {voucherDiscountVND > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-light">
                  <span>Voucher ({selectedVoucher?.code})</span>
                  <span className="font-medium tabular-nums">-{formatPrice(0, voucherDiscountVND)}</span>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground font-light">
                <span>Vận chuyển ({deliveryMethod === "salon" ? "Tại Boutique" : "GHN Express"})</span>
                <span className={`tabular-nums ${effectiveShippingFee === 0 ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-foreground"}`}>
                  {deliveryMethod === "salon"
                    ? "Miễn phí"
                    : shippingFeeLoading
                    ? "Đang tính..."
                    : formatPrice(0, effectiveShippingFee)}
                </span>
              </div>

              {deliveryMethod === "armored" && (
                <div className="flex justify-between text-xs text-muted-foreground/80 font-light">
                  <span>Thời gian dự kiến</span>
                  <span className="text-[#b38f28] dark:text-[#d4af37]">{shippingEstimatedTime}</span>
                </div>
              )}

              <div className="flex items-baseline justify-between pt-4 mt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                <span className="font-serif text-base text-foreground">Tổng Thanh Toán</span>
                <span className="font-serif text-xl sm:text-2xl font-medium text-[#b38f28] dark:text-[#d4af37] tabular-nums">
                  {formatPrice(finalSubtotalUSD, finalSubtotalVND)}
                </span>
              </div>
            </div>

            {/* Submit Button */}
            <div className="space-y-3 pt-1">
              <button
                type="submit"
                disabled={isSubmittingOrder}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#d4af37] via-[#dcb949] to-[#b89225] text-black text-xs sm:text-[13px] font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2.5 shadow-lg shadow-[#d4af37]/20 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FontAwesomeIcon
                  icon={isSubmittingOrder ? faSpinner : faLock}
                  className={`w-3.5 h-3.5 ${isSubmittingOrder ? "animate-spin" : ""}`}
                />
                <span>
                  {isSubmittingOrder ? "Đang Xử Lý..." : "Hoàn Tất Đặt Hàng"}
                </span>
                {!isSubmittingOrder && <FontAwesomeIcon icon={faArrowRight} className="w-3.5 h-3.5" />}
              </button>

              <p className="text-center text-xs text-muted-foreground font-light flex items-center justify-center gap-1.5">
                <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3 text-[#d4af37]" />
                <span>Chính hãng 100% kèm thẻ bảo hành điện tử</span>
              </p>
            </div>
          </div>
        </div>
      </form>

      {/* =========================================================================
          MODAL CHỌN VOUCHER TỪ VÍ
      ========================================================================= */}
      {isVoucherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="w-full max-w-lg p-6 sm:p-7 rounded-3xl bg-card dark:bg-[#0b1510] border border-[#d4af37]/25 space-y-5 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] pb-3.5">
              <div className="flex items-center gap-2.5">
                <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                <h3 className="font-serif text-lg font-normal text-foreground">
                  Chọn Mã Ưu Đãi
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVoucherModalOpen(false)}
                className="p-1.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {walletVouchers.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground font-light">
                  Quý khách chưa có mã giảm giá nào trong ví.
                </p>
                <Link
                  href="/account/vouchers"
                  className="inline-block px-5 py-2.5 rounded-xl bg-[#d4af37] text-black font-medium text-xs uppercase tracking-wider"
                >
                  Xem Kho Voucher
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {walletVouchers.map((v) => {
                  const isChosen = selectedVoucher?.voucherId === v.voucherId;

                  return (
                    <div
                      key={v.userVoucherId}
                      onClick={() => {
                        if (v.isApplicable) {
                          watchAudio.tick();
                          if (isChosen) {
                            setSelectedVoucher(null);
                            removeVoucher();
                          } else {
                            setSelectedVoucher(v);
                            applyVoucher(v);
                          }
                        }
                      }}
                      className={`p-4 rounded-2xl border transition-all ${
                        !v.isApplicable
                          ? "border-black/[0.05] dark:border-white/[0.05] bg-secondary/20 dark:bg-black/20 opacity-50 cursor-not-allowed"
                          : isChosen
                          ? "border-[#d4af37]/60 bg-[#006039]/15 shadow-sm cursor-pointer"
                          : "border-black/[0.08] dark:border-white/[0.08] bg-secondary/30 dark:bg-white/[0.02] hover:border-[#d4af37]/40 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground tracking-wide text-sm">
                            {v.code}
                          </span>
                          <span className="text-[11px] text-[#b38f28] dark:text-[#d4af37] font-medium bg-[#d4af37]/10 px-2.5 py-0.5 rounded-full">
                            {v.requiredTierName}
                          </span>
                        </div>

                        {v.isApplicable && (
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] ${
                              isChosen
                                ? "border-[#d4af37] bg-[#d4af37] text-black"
                                : "border-black/20 dark:border-white/25"
                            }`}
                          >
                            {isChosen && <FontAwesomeIcon icon={faCheck} />}
                          </div>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          {v.discountType === "percent"
                            ? `Giảm ${v.discountValue}%`
                            : `Giảm ${formatPrice(0, v.discountValue)}`}
                          {v.maxDiscountAmount && (
                            <span className="text-xs text-muted-foreground font-light ml-1">
                              (Tối đa {formatPrice(0, v.maxDiscountAmount)})
                            </span>
                          )}
                        </span>

                        {v.isApplicable && (
                          <span className="text-xs text-[#b38f28] dark:text-[#d4af37] tabular-nums font-medium">
                            -{formatPrice(0, v.estimatedDiscount)}
                          </span>
                        )}
                      </div>

                      {!v.isApplicable && (
                        <div className="mt-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.05] text-xs text-amber-600 dark:text-amber-400/90 font-light">
                          {v.inapplicableReason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
              <Link
                href="/account/vouchers"
                onClick={() => setIsVoucherModalOpen(false)}
                className="text-xs font-medium text-[#b38f28] dark:text-[#d4af37] hover:underline"
              >
                + Săn thêm Voucher
              </Link>
              <button
                type="button"
                onClick={() => setIsVoucherModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-[#d4af37] hover:brightness-105 text-black font-semibold text-xs tracking-wider uppercase cursor-pointer"
              >
                Áp Dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
