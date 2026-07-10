/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Don't webpack-bundle these Node-native libs in server routes — require them
  // at runtime so their Node-only exports (anchor.Wallet, pg) stay intact.
  experimental: {
    serverComponentsExternalPackages: ["@coral-xyz/anchor", "pg"],
  },
};

export default nextConfig;
