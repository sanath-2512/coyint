/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@libsql/client", "libsql"],
  // The assignment names the endpoints GET /feed, POST /swipe and GET /matches.
  // They live under /api in Next.js, so expose the exact paths too.
  async rewrites() {
    return [
      { source: "/feed", destination: "/api/feed" },
      { source: "/swipe", destination: "/api/swipe" },
      { source: "/matches", destination: "/api/matches" },
      { source: "/matches/:id/messages", destination: "/api/matches/:id/messages" },
    ];
  },
};

export default nextConfig;
