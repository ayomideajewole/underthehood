/** Static export: every state and LGA page is pre-rendered, so the site can be hosted
 * on any static host/CDN and stays fast on low-bandwidth mobile connections. */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
