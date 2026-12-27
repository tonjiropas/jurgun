import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // lets phones on your Wi-Fi load the dev server
  allowedDevOrigins: ['*.local', '192.168.*.*', '10.*.*.*', '172.*.*.*'],
};

export default nextConfig;
