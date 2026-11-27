import WatchScrollHero from "@/components/WatchScrollHero";
import HomeBannerSlider from "@/components/HomeBannerSlider";
import ProductCatalog from "@/components/ProductCatalog";

export default function Home() {
  return (
    <div className="flex flex-col w-full min-h-screen">
      {/* 1. Flagship 3D Exploded Scrollytelling & Fullscreen Cinema Video */}
      <WatchScrollHero />

      {/* 2. Luxury Hybrid Video & Image Gliding Slider (Banner Lai Ảnh & Video Lướt Đi) */}
      <HomeBannerSlider />

      {/* 3. The Complete Collection Catalog (Real Database Products Only) */}
      <ProductCatalog />
    </div>
  );
}
