/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    outputFileTracingIncludes: {
      "/api/admin/agent-bundle": [
        "./agent/agent.js",
        "./agent/package.json",
        "./agent/package-lock.json",
      ],
      "/api/agent/pair": [
        "./agent/agent.js",
        "./agent/package.json",
        "./agent/package-lock.json",
      ],
    },
  },
};

export default nextConfig;
