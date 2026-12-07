/** @type {import('next').NextConfig} */
const config = {
  output: "export",
  trailingSlash: true,
  distDir: ".next",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: { unoptimized: true },
};
export default config;
