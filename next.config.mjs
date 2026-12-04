/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: ['pg'],
  // When BACKEND_URL is set (the Python FastAPI + PostgreSQL service), every /api call is
  // proxied to it before the built-in Next.js API routes are considered. Cookies stay first-party.
  async rewrites() {
    const backend = process.env.BACKEND_URL?.replace(/\/$/, '');
    return backend ? { beforeFiles: [{ source: '/api/:path*', destination: `${backend}/api/:path*` }] } : {};
  },
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'framer-motion',
      'date-fns',
      '@tanstack/react-query',
    ],
  },
};

export default nextConfig;
