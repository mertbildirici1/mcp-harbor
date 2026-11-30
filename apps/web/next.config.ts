import type { NextConfig } from 'next';

const gatewayUrl = process.env.HARBOR_GATEWAY_URL ?? 'http://127.0.0.1:8080';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${gatewayUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
