/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep `next dev` output separate so it cannot clobber a production `.next`
  // build that `next start` needs.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};
export default nextConfig;
