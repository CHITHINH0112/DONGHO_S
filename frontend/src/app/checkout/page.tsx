"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useAuth, UserAddress } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import apiClient from "@/lib/axios";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  getAllProvinces,
  getDistricts,
  getWards,
} from "@/data/vietnamAdministrativeData";
import {
  faShieldHalved,
  faTruck,
  faBuildingColumns,
  faCreditCard,
  faMoneyBillWave,
  faLock,
  faArrowRight,
  faLocationDot,
  faCheck,
  faBagShopping,
  faPhone,
  faUser,
  faTicket,
  faXmark,
  faCrown,
  faTag,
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
  const { user, addresses, createOrder } = useAuth();

  // Selected delivery option
  const [deliveryMethod, setDeliveryMethod] = useState<"armored" | "salon">("armored");
  // Selected payment method
  const [paymentMethod, setPaymentMethod] = useState<"vnpay" | "armored_cod" | "credit_card">("vnpay");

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
      })
      .finally(() => {
        if (isMounted) setShippingFeeLoading(false);
      });

    return () => {
      isMounted = false;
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
    if (appliedVoucher && !selectedVoucher) {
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
    }
  }, [appliedVoucher, selectedVoucher]);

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
                showToast(`Mã "${selectedVoucher.code}" không còn thỏa mãn điều kiện đơn hàng.`);
              }
            }
          }
        })
        .catch((err) => console.error("Lỗi lấy voucher ví:", err))
        .finally(() => setVoucherLoading(false));
    }
  }, [user, subtotalVND]);

  // Calculate voucher discount
  let voucherDiscountVND = 0;
  if (selectedVoucher && selectedVoucher.isApplicable) {
    if (selectedVoucher.discountType === "percent") {
      voucherDiscountVND = (subtotalVND * Number(selectedVoucher.discountValue)) / 100;
      if (selectedVoucher.maxDiscountAmount) {
        voucherDiscountVND = Math.min(voucherDiscountVND, Number(selectedVoucher.maxDiscountAmount));
      }
    } else {
      voucherDiscountVND = Math.min(subtotalVND, Number(selectedVoucher.discountValue));
    }
    voucherDiscountVND = Math.round(voucherDiscountVND);
  }

  const effectiveShippingFee = deliveryMethod === "salon" ? 0 : shippingFee;
  const finalSubtotalVND = Math.max(0, subtotalVND * (1 - discountRate) - voucherDiscountVND + effectiveShippingFee);
  const exchangeRate = subtotalVND > 0 ? subtotalUSD / subtotalVND : 0.00004;
  const finalSubtotalUSD = Math.max(0, finalSubtotalVND * exchangeRate);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (cart.length === 0) {
      showToast("Giỏ hàng của Quý khách đang trống.");
      return;
    }

    if (isSubmittingOrder) return;

    // Determine final address
    let finalAddress: UserAddress;
    const matchedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (matchedAddr && selectedAddressId !== "custom") {
      finalAddress = matchedAddr;
    } else {
      const fullAddr = customAddress.trim() && effectiveWard
        ? `${customAddress.trim()}, ${effectiveWard}, ${effectiveDistrict}, ${selectedProvince}`
        : customAddress.trim()
          ? `${customAddress.trim()}, ${selectedProvince}`
          : (deliveryMethod === "salon" ? "Boutique BRU_WATCH - Số 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh" : "");

      if (deliveryMethod === "armored" && !customAddress.trim()) {
        showToast("Quý khách vui lòng điền địa chỉ số nhà, tên đường nhận hàng.");
        return;
      }

      finalAddress = {
        id: `ADDR-${Date.now()}`,
        receiverName: customReceiverName.trim() || user?.name || "Quý khách",
        phone: customPhone.trim() || user?.phone || "",
        address: deliveryMethod === "salon" ? "Boutique BRU_WATCH - Số 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh" : fullAddr,
        city: selectedProvince,
        isDefault: false,
        tag: deliveryMethod === "salon" ? "Boutique" : "Tư gia",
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

    const newOrder = createOrder({
      items: cart.map((c) => ({ watch: c.watch, quantity: c.quantity, variant: c.selectedVariant })),
      totalVND: finalSubtotalVND,
      totalUSD: finalSubtotalUSD,
      paymentMethod,
      shippingAddress: finalAddress,
    });

    // Call backend API to record order with matching orderCode
    try {
      const parsedAddressId = typeof selectedAddressId === "number"
        ? selectedAddressId
        : (typeof finalAddress.id === "number" ? finalAddress.id : (!isNaN(Number(selectedAddressId)) ? Number(selectedAddressId) : null));

      const orderPayload = {
        orderCode: newOrder.id,
        userId: user ? Number(user.id) || null : null,
        userAddressId: parsedAddressId,
        receiverName: finalAddress.receiverName,
        receiverPhone: cleanedPhone,
        shippingAddress: finalAddress.address,
        items: cart.map((c) => ({
          variantId: c.selectedVariant?.id || 1,
          quantity: c.quantity,
        })),
        paymentMethod: paymentMethod === "vnpay" ? "vnpay" : paymentMethod === "armored_cod" ? "cod" : "credit_card",
        banOnlineHoacOffline: "online",
        voucherId: selectedVoucher ? selectedVoucher.voucherId : null,
        shippingFee: effectiveShippingFee,
      };

      const res = await apiClient.post("/orders", orderPayload);
      if (res.data?.success) {
        clearCart();
        const paymentUrl = res.data?.meta?.paymentUrl || res.data?.data?.paymentUrl;
        if (paymentUrl) {
          window.location.href = paymentUrl;
          return;
        }
        router.push(`/checkout/success?orderId=${encodeURIComponent(newOrder.id)}`);
      } else {
        const errorMsg = res.data?.message || "Không thể khởi tạo đơn hàng. Vui lòng kiểm tra lại.";
        showToast(errorMsg);
        alert(errorMsg);
      }
    } catch (orderErr: any) {
      console.error("Backend order submission error:", orderErr);
      const errorMsg =
        orderErr.response?.data?.message ||
        orderErr.message ||
        "Lỗi khi gửi đơn hàng lên hệ thống. Quý khách vui lòng kiểm tra lại thông tin.";
      showToast(errorMsg);
      alert(errorMsg);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="min-h-screen pt-32 pb-20 px-4 sm:px-8 max-w-4xl mx-auto text-center flex flex-col items-center justify-center">
        <div className="w-20 h-20 rounded-full bg-[#006039]/20 border border-[#006039]/40 flex items-center justify-center text-[#d4af37] mb-5">
          <FontAwesomeIcon icon={faBagShopping} className="w-8 h-8" />
        </div>
        <h2 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
          Giỏ Hàng Bảo Mật Đang Trống
        </h2>
        <p className="text-xs text-muted-foreground max-w-md mt-2 font-light">
          Quý khách chưa lựa chọn kiệt tác nào để tiến hành thủ tục thanh toán. Hãy thưởng lãm bộ sưu tập cỗ máy thời gian độc bản.
        </p>
        <Link
          href="/products"
          className="mt-8 px-8 py-3.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-wider shadow-lg transition-transform hover:scale-105"
        >
          Khám Phá Toàn Bộ Kiệt Tác
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="text-[10px] font-mono tracking-[0.3em] uppercase text-[#d4af37] block">
          BRU_WATCH • PRIVATE CONCIERGE
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-normal text-foreground mt-1">
          Thủ Tục Đặt Hàng & Thanh Toán
        </h1>
        <p className="text-xs text-muted-foreground mt-2 font-light">
          Đơn hàng được niêm phong cẩn thận và bảo hiểm 100% giá trị trên toàn bộ lộ trình giao nhận.
        </p>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Delivery & Payment Details (7 cols) */}
        <div className="lg:col-span-7 space-y-8">
          {/* Section 1: Delivery Mode */}
          <div className="p-6 sm:p-7 rounded-3xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#006039]/20 text-emerald-400 border border-[#006039]/40 flex items-center justify-center">
                <FontAwesomeIcon icon={faTruck} className="w-4 h-4 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-normal text-foreground">
                  1. Hình Thức Bàn Giao Cỗ Máy
                </h3>
                <span className="text-xs text-muted-foreground font-light">
                  Lựa chọn phương thức tiếp nhận đồng hồ bảo mật cao nhất
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label
                onClick={() => {
                  watchAudio.tick();
                  setDeliveryMethod("armored");
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${deliveryMethod === "armored"
                  ? "bg-[#006039]/10 border-emerald-500/60 shadow-md shadow-emerald-950/20"
                  : "bg-muted/20 border-border hover:border-border/80"
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-sm font-medium text-foreground">
                      Giao Hàng Tận Nơi
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                      {shippingFeeLoading ? "Đang tính phí..." : shippingFee > 0 ? formatPrice(0, shippingFee) : "GHN Express"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 font-light leading-relaxed">
                    Đóng gói niêm phong cẩn thận và giao tận tay Quý khách bảo đảm an toàn tuyệt đối.
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
                  <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3 text-[#d4af37]" />
                  <span>Bảo hiểm 100% Giá trị</span>
                </div>
              </label>

              <label
                onClick={() => {
                  watchAudio.tick();
                  setDeliveryMethod("salon");
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${deliveryMethod === "salon"
                  ? "bg-[#d4af37]/10 border-[#d4af37]/60 shadow-md shadow-[#d4af37]/10"
                  : "bg-muted/20 border-border hover:border-border/80"
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-sm font-medium text-foreground">
                      Nhận Tại Boutique BRU_WATCH
                    </span>
                    <span className="text-[10px] font-mono text-[#d4af37] font-semibold bg-[#d4af37]/10 px-2 py-0.5 rounded-full border border-[#d4af37]/30">
                      ĐẶC QUYỀN
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 font-light leading-relaxed">
                    Trải nghiệm phòng thử kín riêng tư tại Boutique.
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-[11px] font-mono text-[#d4af37]">
                  <FontAwesomeIcon icon={faBuildingColumns} className="w-3 h-3 text-[#d4af37]" />
                  <span>Tiếp đón bởi Giám Đốc Salon</span>
                </div>
              </label>
            </div>
          </div>

          {/* Section 2: Destination Address & Receiver */}
          <div className="p-6 sm:p-7 rounded-3xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#006039]/20 text-emerald-400 border border-[#006039]/40 flex items-center justify-center">
                <FontAwesomeIcon icon={faLocationDot} className="w-4 h-4 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-normal text-foreground">
                  2. Địa Chỉ & Danh Xưng Người Nhận
                </h3>
                <span className="text-xs text-muted-foreground font-light">
                  Thông tin nhân thân để đối chiếu với lệnh bàn giao an ninh
                </span>
              </div>
            </div>

            {/* Saved Addresses Selector (If logged in and has addresses) */}
            {user && addresses.length > 0 && deliveryMethod === "armored" && (
              <div className="space-y-3 pt-2">
                <span className="text-[11px] font-mono uppercase text-muted-foreground">
                  Chọn từ Sổ Địa Chỉ Bảo Mật Của Quý Khách:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      onClick={() => {
                        watchAudio.tick();
                        setSelectedAddressId(addr.id);
                      }}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${selectedAddressId === addr.id
                        ? "border-[#d4af37] bg-[#d4af37]/10"
                        : "border-border bg-muted/20 hover:border-border/80"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-serif text-xs font-semibold text-foreground">
                          {addr.receiverName}
                        </span>
                        <span className="text-[10px] font-mono text-[#d4af37]">
                          {addr.tag}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-1">
                        {addr.address && addr.city && addr.address.includes(addr.city) ? addr.address : `${addr.address}${addr.city ? `, ${addr.city}` : ""}`}
                      </p>
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {addr.phone}
                      </p>
                    </label>
                  ))}

                  <label
                    onClick={() => {
                      watchAudio.tick();
                      setSelectedAddressId("custom");
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-center text-xs font-mono uppercase tracking-wider ${selectedAddressId === "custom"
                      ? "border-[#d4af37] bg-[#d4af37]/10 text-[#d4af37]"
                      : "border-dashed border-border bg-muted/10 text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    + Nhập địa chỉ mới
                  </label>
                </div>
              </div>
            )}

            {/* Custom address inputs */}
            {(selectedAddressId === "custom" || !user || deliveryMethod === "salon") && (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground">
                      Họ Tên Quý Khách
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="ví dụ: Alexander Vũ"
                      value={customReceiverName}
                      onChange={(e) => setCustomReceiverName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border focus:border-[#d4af37] text-xs text-foreground focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground">
                      Số Điện Thoại Bảo Mật
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="ví dụ: 0918 888 888"
                      value={customPhone}
                      onChange={(e) => setCustomPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border focus:border-[#d4af37] text-xs text-foreground focus:outline-none"
                    />
                  </div>
                </div>

                {deliveryMethod === "armored" ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-mono uppercase text-muted-foreground">
                        Địa Chỉ Tiếp Nhận Bàn Giao
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Số nhà, tên đường, khu biệt thự / penthouse..."
                        value={customAddress}
                        onChange={(e) => setCustomAddress(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border focus:border-[#d4af37] text-xs text-foreground focus:outline-none"
                      />
                    </div>

                    {/* GHN 3-Level Administrative Cascade: Tỉnh/TP - Quận/Huyện - Phường/Xã */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Tỉnh / Thành Phố */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono uppercase text-muted-foreground flex items-center justify-between">
                          <span>Tỉnh / TP</span>
                          {ghnProvinces.length > 0 && (
                            <span className="text-[9px] text-emerald-400 font-sans normal-case tracking-normal">GHN Active</span>
                          )}
                        </label>
                        <select
                          value={selectedProvince}
                          onChange={(e) => handleProvinceChange(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#09130e] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#d4af37] [&>option]:bg-[#09130e] [&>option]:text-white"
                        >
                          {provinces.map((p) => (
                            <option key={p} value={p} className="bg-[#09130e] text-white">
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Quận / Huyện */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono uppercase text-muted-foreground">
                          Quận / Huyện
                        </label>
                        <select
                          value={effectiveDistrict}
                          onChange={(e) => handleDistrictChange(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#09130e] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#d4af37] [&>option]:bg-[#09130e] [&>option]:text-white"
                        >
                          {districts.map((d) => (
                            <option key={d} value={d} className="bg-[#09130e] text-white">
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Phường / Xã */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono uppercase text-muted-foreground">
                          Phường / Xã
                        </label>
                        <select
                          value={effectiveWard}
                          onChange={(e) => setSelectedWard(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#09130e] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#d4af37] [&>option]:bg-[#09130e] [&>option]:text-white"
                        >
                          {wards.map((w) => (
                            <option key={w} value={w} className="bg-[#09130e] text-white">
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-4 rounded-2xl bg-muted/40 border border-border text-xs text-foreground space-y-1">
                    <span className="font-semibold text-[#d4af37]">Địa Điểm Tiếp Đón Tại Boutique:</span>
                    <p className="text-muted-foreground leading-relaxed">
                      BRU_WATCH Flagship Boutique - Số 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Special Instructions */}
            <div className="space-y-1.5 pt-2">
              <label className="text-[11px] font-mono uppercase text-muted-foreground">
                Chỉ Dẫn Bảo Mật Riêng Biệt (Không bắt buộc)
              </label>
              <input
                type="text"
                placeholder="ví dụ: Đỗ xe kín tại cổng sau, bảo an gọi trước 20 phút, mật mã tiếp nhận..."
                value={securityNotes}
                onChange={(e) => setSecurityNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border focus:border-[#d4af37] text-xs text-foreground focus:outline-none"
              />
            </div>
          </div>

          {/* Section 3: Payment Method */}
          <div className="p-6 sm:p-7 rounded-3xl bg-card border border-border space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#006039]/20 text-emerald-400 border border-[#006039]/40 flex items-center justify-center">
                <FontAwesomeIcon icon={faCreditCard} className="w-4 h-4 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-normal text-foreground">
                  3. Phương Thức Thanh Toán Thượng Lưu
                </h3>
                <span className="text-xs text-muted-foreground font-light">
                  Bảo hiểm giao dịch ngân hàng theo quy định quốc tế
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {/* Option 1: VNPay Gateway (Sandbox) */}
              <label
                onClick={() => {
                  watchAudio.tick();
                  setPaymentMethod("vnpay");
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${paymentMethod === "vnpay"
                  ? "bg-[#006039]/15 border-emerald-500/60 shadow-md shadow-emerald-950/20"
                  : "bg-muted/20 border-border hover:border-border/80"
                  }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-black/40 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37]">
                    <FontAwesomeIcon icon={faCreditCard} className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h5 className="font-serif text-sm font-medium text-foreground">
                        Cổng VNPay (Thẻ ATM Nội Địa / VNPAY-QR)
                      </h5>
                      <span className="text-[9px] font-mono uppercase bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30">
                        Sandbox Active
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-light mt-0.5">
                      Thanh toán qua cổng VNPAY an toàn bảo mật, chấp nhận mọi ngân hàng và ví VNPAY.
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${paymentMethod === "vnpay"
                    ? "border-emerald-400 bg-emerald-400 text-black text-[10px]"
                    : "border-border"
                    }`}
                >
                  {paymentMethod === "vnpay" && <FontAwesomeIcon icon={faCheck} />}
                </div>
              </label>

              {/* Option 2: COD */}
              <label
                onClick={() => {
                  watchAudio.tick();
                  setPaymentMethod("armored_cod");
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${paymentMethod === "armored_cod"
                  ? "bg-[#d4af37]/15 border-[#d4af37]/60 shadow-md"
                  : "bg-muted/20 border-border hover:border-border/80"
                  }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-black/40 border border-border flex items-center justify-center text-[#d4af37]">
                    <FontAwesomeIcon icon={faMoneyBillWave} className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-serif text-sm font-medium text-foreground">
                      Thanh Toán Khi Nhận Hàng (COD)
                    </h5>
                    <p className="text-xs text-muted-foreground font-light">
                      Kiểm định cỗ máy thực tế trên tay trước khi quyết định ký nhận.
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${paymentMethod === "armored_cod"
                    ? "border-[#d4af37] bg-[#d4af37] text-black text-[10px]"
                    : "border-border"
                    }`}
                >
                  {paymentMethod === "armored_cod" && <FontAwesomeIcon icon={faCheck} />}
                </div>
              </label>

              {/* Option 4: Credit Card */}
              <label
                onClick={() => {
                  watchAudio.tick();
                  setPaymentMethod("credit_card");
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${paymentMethod === "credit_card"
                  ? "bg-purple-950/20 border-purple-500/60 shadow-md"
                  : "bg-muted/20 border-border hover:border-border/80"
                  }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-black/40 border border-border flex items-center justify-center text-purple-400">
                    <FontAwesomeIcon icon={faCreditCard} className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="font-serif text-sm font-medium text-foreground">
                      Thẻ Tín Dụng Quốc Tế (Visa Infinite, AmEx Centurion)
                    </h5>
                    <p className="text-xs text-muted-foreground font-light">
                      Cổng thanh toán mã hóa 3D Secure 2.0 an toàn tuyệt đối.
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${paymentMethod === "credit_card"
                    ? "border-purple-400 bg-purple-400 text-black text-[10px]"
                    : "border-border"
                    }`}
                >
                  {paymentMethod === "credit_card" && <FontAwesomeIcon icon={faCheck} />}
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary & Voucher (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 sm:p-7 rounded-3xl bg-card border border-border space-y-5 sticky top-28 shadow-xl">
            <h3 className="font-serif text-lg font-normal text-foreground pb-4 border-b border-border flex items-center justify-between">
              <span>Đơn Hàng Bảo Mật</span>
              <span className="text-xs font-mono text-[#d4af37]">
                {cart.length} Kiệt Tác
              </span>
            </h3>

            {/* Cart Items list */}
            <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
              {cart.map((entry) => {
                const { watch, quantity, selectedVariant } = entry;
                const entryKey = entry.id || (selectedVariant ? `${watch.id}-${selectedVariant.id}` : watch.id);
                const itemImg = selectedVariant?.images?.[0] || watch.image;
                const itemVND = selectedVariant ? selectedVariant.priceVND : watch.priceVND;
                const itemUSD = selectedVariant ? selectedVariant.priceUSD : watch.priceUSD;

                return (
                  <div
                    key={entryKey}
                    className="flex items-center gap-3.5 p-3 rounded-2xl bg-muted/30 border border-border/80"
                  >
                    <div className="relative w-14 h-14 rounded-xl bg-black/40 border border-border overflow-hidden shrink-0">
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
                        className="object-contain p-1"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-[9px] font-mono uppercase text-[#d4af37]">
                        {watch.brand}
                      </span>
                      <h5 className="font-serif text-xs font-normal text-foreground truncate">
                        {watch.name}
                      </h5>

                      {selectedVariant && (
                        <div className="text-[10px] font-mono text-[#d4af37] truncate mt-0.5">
                          {selectedVariant.mauMatSo} • SKU: {selectedVariant.sku}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs font-mono mt-1">
                        <span className="text-muted-foreground">SL: {quantity}</span>
                        <span className="font-semibold text-foreground">
                          {formatPrice(itemUSD * quantity, itemVND * quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* =========================================================================
                SMART VOUCHER WALLET SELECTOR
            ========================================================================= */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-muted-foreground flex items-center gap-1.5 uppercase text-[11px]">
                  <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                  Ví Voucher Của Quý Khách
                </span>
                {user && (
                  <span className="text-[10px] font-mono text-emerald-400">
                    {walletVouchers.length} mã khả dụng
                  </span>
                )}
              </div>

              {user ? (
                selectedVoucher ? (
                  <div className="p-3.5 rounded-2xl bg-[#006039]/15 border border-emerald-500/40 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white text-xs">
                          {selectedVoucher.code}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-semibold font-mono">
                          -
                          {selectedVoucher.discountType === "percent"
                            ? `${selectedVoucher.discountValue}%`
                            : formatPrice(0, selectedVoucher.discountValue)}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Đã áp dụng giảm {formatPrice(0, voucherDiscountVND)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsVoucherModalOpen(true)}
                        className="text-[11px] text-[#d4af37] hover:underline cursor-pointer"
                      >
                        Đổi mã
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVoucher(null);
                          removeVoucher();
                        }}
                        className="text-stone-400 hover:text-red-400 text-xs p-1 cursor-pointer"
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
                    className="w-full py-2.5 px-3.5 rounded-2xl bg-muted/30 hover:bg-muted/50 border border-border/80 hover:border-[#d4af37]/60 text-xs text-foreground flex items-center justify-between transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                      <span>Chọn mã giảm giá từ ví của Quý khách</span>
                    </span>
                    <FontAwesomeIcon icon={faArrowRight} className="text-[10px] text-muted-foreground" />
                  </button>
                )
              ) : (
                <div className="p-3 rounded-2xl bg-muted/20 border border-border text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Đăng nhập để sử dụng Thẻ Voucher & Tích lũy thăng hạng CRM</span>
                  <Link href="/account" className="text-[#d4af37] hover:underline font-medium">
                    Đăng nhập
                  </Link>
                </div>
              )}
            </div>

            {/* Price Calculations */}
            <div className="space-y-2 text-xs font-mono pt-3 border-t border-border">
              <div className="flex justify-between text-muted-foreground">
                <span>Tạm tính</span>
                <span>{formatPrice(subtotalUSD, subtotalVND)}</span>
              </div>

              {voucherDiscountVND > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Giảm giá Voucher ({selectedVoucher?.code})</span>
                  <span className="font-semibold">-{formatPrice(0, voucherDiscountVND)}</span>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>Vận chuyển ({deliveryMethod === "salon" ? "Tại Boutique" : "GHN Express"})</span>
                <span className={effectiveShippingFee === 0 ? "text-emerald-400 font-semibold" : "text-foreground font-semibold"}>
                  {deliveryMethod === "salon" ? "MIỄN PHÍ" : (shippingFeeLoading ? "Đang tính..." : formatPrice(0, effectiveShippingFee))}
                </span>
              </div>
              {deliveryMethod === "armored" && (
                <div className="flex justify-between text-[11px] text-muted-foreground/80">
                  <span>Dịch vụ & Thời gian</span>
                  <span className="font-mono text-[#d4af37]">{shippingDeliveryType} • {shippingEstimatedTime}</span>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>Bảo hiểm rủi ro</span>
                <span className="text-emerald-400 font-semibold">100% Giá trị</span>
              </div>

              <div className="flex justify-between text-base font-serif font-normal text-foreground pt-3 border-t border-border">
                <span>Tổng Thanh Toán</span>
                <span className="text-[#d4af37] font-bold text-lg">
                  {formatPrice(finalSubtotalUSD, finalSubtotalVND)}
                </span>
              </div>
            </div>

            {/* Security Guarantee Note */}
            <div className="p-3 rounded-2xl bg-muted/40 border border-border flex items-center gap-2.5 text-[11px] font-mono text-muted-foreground">
              <FontAwesomeIcon icon={faShieldHalved} className="w-4 h-4 text-[#d4af37] shrink-0" />
              <span>Cam kết 100% đồng hồ chính hãng chính hãng kèm thẻ bảo hành</span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmittingOrder}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] text-black font-mono text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-[#d4af37]/25 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FontAwesomeIcon
                icon={isSubmittingOrder ? faSpinner : faLock}
                className={`w-3.5 h-3.5 ${isSubmittingOrder ? "animate-spin" : ""}`}
              />
              <span>
                {isSubmittingOrder
                  ? "Đang Khởi Tạo Đơn Hàng..."
                  : "Xác Nhận Đặt Mua & Khởi Tạo Vận Đơn"}
              </span>
              {!isSubmittingOrder && <FontAwesomeIcon icon={faArrowRight} className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </form>

      {/* =========================================================================
          MODAL CHỌN VOUCHER TỪ VÍ (SMART CHECKOUT SELECTOR)
      ========================================================================= */}
      {isVoucherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg p-6 rounded-3xl bg-[#09130e] border border-[#d4af37]/30 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
                <h3 className="font-serif text-base font-normal text-white">
                  Ví Voucher Của Quý Khách
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVoucherModalOpen(false)}
                className="p-1 text-stone-400 hover:text-white"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {walletVouchers.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-xs text-stone-400">
                  Ví của Quý khách chưa có mã giảm giá nào.
                </p>
                <Link
                  href="/account/vouchers"
                  className="inline-block px-4 py-2 rounded-xl bg-[#d4af37] text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Săn Mã Khuyến Mãi Ngay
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
                      className={`p-4 rounded-2xl border transition-all ${!v.isApplicable
                        ? "border-white/[0.06] bg-black/30 opacity-50 cursor-not-allowed"
                        : isChosen
                          ? "border-emerald-500 bg-[#006039]/20 shadow-md cursor-pointer"
                          : "border-white/[0.1] bg-black/50 hover:border-[#d4af37]/60 cursor-pointer"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-white tracking-wider text-sm">
                            {v.code}
                          </span>
                          <span className="text-[10px] text-[#d4af37] font-medium border border-[#d4af37]/30 px-2 py-0.5 rounded-full">
                            {v.requiredTierName}
                          </span>
                        </div>

                        {v.isApplicable && (
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] ${isChosen
                              ? "border-emerald-400 bg-emerald-400 text-black"
                              : "border-stone-500"
                              }`}
                          >
                            {isChosen && <FontAwesomeIcon icon={faCheck} />}
                          </div>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-400">
                          {v.discountType === "percent"
                            ? `Giảm ${v.discountValue}%`
                            : `Giảm ${formatPrice(0, v.discountValue)}`}
                          {v.maxDiscountAmount && (
                            <span className="text-[10px] text-stone-400 font-normal ml-1">
                              (Tối đa {formatPrice(0, v.maxDiscountAmount)})
                            </span>
                          )}
                        </span>

                        {v.isApplicable && (
                          <span className="text-[11px] font-mono text-[#d4af37]">
                            Tiết kiệm: -{formatPrice(0, v.estimatedDiscount)}
                          </span>
                        )}
                      </div>

                      {/* Inapplicable Reason Note */}
                      {!v.isApplicable && (
                        <div className="mt-2 pt-2 border-t border-white/[0.04] text-[11px] text-amber-400/90 font-light">
                          {v.inapplicableReason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between">
              <Link
                href="/account/vouchers"
                onClick={() => setIsVoucherModalOpen(false)}
                className="text-xs text-[#d4af37] hover:underline"
              >
                + Thu thập thêm mã vào ví
              </Link>
              <button
                type="button"
                onClick={() => setIsVoucherModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold text-xs tracking-wider uppercase"
              >
                Xác Nhận Áp Dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
