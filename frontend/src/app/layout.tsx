import type { Metadata } from "next";
import { Lora, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { config } from "@fortawesome/fontawesome-svg-core";
config.autoAddCss = false;
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { StoreSettingsProvider } from "@/context/StoreSettingsContext";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductDetailModal from "@/components/ProductDetailModal";
import CartDrawer from "@/components/CartDrawer";
import VoucherDrawer from "@/components/VoucherDrawer";
import WatchCompareModal from "@/components/WatchCompareModal";
import VipBookingModal from "@/components/VipBookingModal";
import AuthModal from "@/components/AuthModal";
import LuxuryToast from "@/components/LuxuryToast";
import AiConciergeWidget from "@/components/AiConciergeWidget";

const lora = Lora({
  variable: "--font-serif",
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BRU_WATCH | Boutique Đồng Hồ Xa Xỉ Thụy Sĩ Chính Hãng",
  description:
    "Boutique phân phối đồng hồ xa xỉ chính hãng hàng đầu Thụy Sĩ: Rolex, Audemars Piguet, Patek Philippe, Vacheron Constantin. Trải nghiệm giải phẫu 3D và phòng chờ VIP.",
  keywords: [
    "đồng hồ thụy sĩ chính hãng",
    "bru_watch",
    "rolex chính hãng",
    "audemars piguet",
    "patek philippe",
    "đồng hồ xa xỉ hà nội",
    "đồng hồ cao cấp sài gòn",
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="vi"
      data-theme="dark"
      className={`${lora.variable} ${beVietnamPro.variable} dark scroll-smooth`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col font-sans bg-background text-foreground transition-colors duration-400 selection:bg-emerald-700 selection:text-white">
        <ThemeProvider>
          <StoreSettingsProvider>
            <AuthProvider>
              <CartProvider>
                <Header />
                <main className="flex-1 w-full">{children}</main>
                <Footer />

                {/* Global Overlays & Modals */}
                <ProductDetailModal />
                <CartDrawer />
                <VoucherDrawer />
                <WatchCompareModal />
                <VipBookingModal />
                <AuthModal />
                <LuxuryToast />
                <AiConciergeWidget />
              </CartProvider>
            </AuthProvider>
          </StoreSettingsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
