import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // نسخة مستقلة صغيرة للتشغيل داخل Docker
  output: "standalone",
};

export default nextConfig;
