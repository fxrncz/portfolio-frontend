import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Gallery images request quality={92}; Next 16 only serves listed qualities.
    qualities: [75, 92],
  },
};

export default nextConfig;
