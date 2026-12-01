/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Staging en Vercel: incluir la BD SQLite demo en el bundle serverless
    // (Prisma la abre por ruta y el file-tracing no la detecta solo).
    outputFileTracingIncludes: {
      "*": ["./prisma/dev.db"],
    },
  },
};

export default nextConfig;
