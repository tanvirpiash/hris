import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
   typedRoutes: false,
   serverExternalPackages: ['@electric-sql/pglite', 'exceljs'],
};

export default nextConfig;
