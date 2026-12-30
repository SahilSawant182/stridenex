// eslint-disable-next-line @typescript-eslint/no-require-imports -- this config is CommonJS
const withPWA = require("next-pwa")({
  dest: "public",
  disable: true,
});

const LMS_PORT = process.env.LMS_PORT || (process.env.NODE_ENV === "production" ? "3004" : "3003");
const LMS_BASE_URL = process.env.LMS_URL || process.env.LMS_INTERNAL_URL || `http://127.0.0.1:${LMS_PORT}`;

// Video calls (Frappe Suite Meet). Used only by this server's rewrites; never sent to the browser.
const FRAPPE_INTERNAL_URL = (process.env.FRAPPE_INTERNAL_URL || process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const SFU_INTERNAL_URL = (process.env.SFU_INTERNAL_URL || "http://127.0.0.1:19003").replace(/\/+$/, "");
// Frappe's realtime server only accepts its own host as Origin, which the backend's nginx takes
// care of. So go through that address when we have it, and to the port directly otherwise.
const SOCKETIO_INTERNAL_URL = (
  process.env.SOCKETIO_INTERNAL_URL || (/\/\/(127\.0\.0\.1|localhost)(:|$)/.test(FRAPPE_INTERNAL_URL) ? "http://127.0.0.1:9000" : FRAPPE_INTERNAL_URL)
).replace(/\/+$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },

  experimental: {
    webpackBuildWorker: false,
    cpus: 1,
  },

  // Next's own trailing-slash redirect would break "/sfu/socket.io/" and "/socket.io/"
  // (WebSockets can't follow redirects). redirects() below does the same job for every other path.
  skipTrailingSlashRedirect: true,

  async redirects() {
    return [{ source: "/:path((?!sfu/|socket\\.io/|_next/).+)/", destination: "/:path", permanent: true }];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "devstridenex.quantcloud.in",
      },
      {
        protocol: "https",
        hostname: "officestridenex.quantcloud.in",
      },
      {
        protocol: "https",
        hostname: "www.tbsnews.net",
        pathname: "/sites/default/files/**",
      },
    ],
  },

  async rewrites() {
    return [
      // Keep the Resources URL prefix while serving the existing root-level pages.
      {
        source: "/resources/:path*",
        destination: "/:path*",
      },

      // 1. Direct LMS wildcard (MUST retain /lms in destination so Port 3004 does not redirect)
      {
        source: "/lms/:path*",
        destination: `${LMS_BASE_URL}/lms/:path*`,
      },

      // Video calls: the Meet app, its assets and its media server, all on our own origin.
      // (src/middleware.ts adds the Frappe site name.) The bare /meet is our own page,
      // src/app/meet, which Next serves before it looks at these rewrites.
      {
        source: "/meet/:path*",
        destination: `${FRAPPE_INTERNAL_URL}/meet/:path*`,
      },
      {
        source: "/assets/suite/:path*",
        destination: `${FRAPPE_INTERNAL_URL}/assets/suite/:path*`,
      },
      // Realtime events of the Meet app.
      {
        source: "/socket.io",
        destination: `${SOCKETIO_INTERNAL_URL}/socket.io/`,
      },
      // Its own rule, as ":path*" drops the final slash and the SFU answers 404 without it.
      {
        source: "/sfu/socket.io",
        destination: `${SFU_INTERNAL_URL}/socket.io/`,
      },
      {
        source: "/sfu/:path*",
        destination: `${SFU_INTERNAL_URL}/:path*`,
      },

      // 2. Direct Root Shorthands mapped to their LMS basePath equivalent
      {
        source: "/courses",
        destination: `${LMS_BASE_URL}/lms/courses`,
      },
      {
        source: "/courses/:slug",
        destination: `${LMS_BASE_URL}/lms/course/:slug`,
      },
      {
        source: "/course/:path*",
        destination: `${LMS_BASE_URL}/lms/course/:path*`,
      },
      {
        source: "/certificates",
        destination: `${LMS_BASE_URL}/lms/certificates`,
      },
      {
        source: "/certificates/:path*",
        destination: `${LMS_BASE_URL}/lms/certificates/:path*`,
      },
      {
        source: "/certificate-evaluations",
        destination: `${LMS_BASE_URL}/lms/certificate-evaluations`,
      },
      {
        source: "/certificate-evaluations/:path*",
        destination: `${LMS_BASE_URL}/lms/certificate-evaluations/:path*`,
      },
      {
        source: "/dashboard",
        destination: `${LMS_BASE_URL}/lms/dashboard`,
      },
      {
        source: "/enrollments",
        destination: `${LMS_BASE_URL}/lms/enrollments`,
      },
      {
        source: "/batches",
        destination: `${LMS_BASE_URL}/lms/batches`,
      },
      {
        source: "/batches/:path*",
        destination: `${LMS_BASE_URL}/lms/batches/:path*`,
      },
      {
        source: "/batch",
        destination: `${LMS_BASE_URL}/lms/batch`,
      },
      {
        source: "/batch/:path*",
        destination: `${LMS_BASE_URL}/lms/batch/:path*`,
      },
      {
        source: "/programs",
        destination: `${LMS_BASE_URL}/lms/programs`,
      },
      {
        source: "/programs/:path*",
        destination: `${LMS_BASE_URL}/lms/programs/:path*`,
      },
      {
        source: "/quizzes",
        destination: `${LMS_BASE_URL}/lms/quizzes`,
      },
      {
        source: "/quizzes/:path*",
        destination: `${LMS_BASE_URL}/lms/quizzes/:path*`,
      },
      {
        source: "/assignments",
        destination: `${LMS_BASE_URL}/lms/assignments`,
      },
      {
        source: "/assignments/:path*",
        destination: `${LMS_BASE_URL}/lms/assignments/:path*`,
      },
      {
        source: "/programming-exercises",
        destination: `${LMS_BASE_URL}/lms/programming-exercises`,
      },
      {
        source: "/programming-exercises/:path*",
        destination: `${LMS_BASE_URL}/lms/programming-exercises/:path*`,
      },
      {
        source: "/my-payments",
        destination: `${LMS_BASE_URL}/lms/my-payments`,
      },
      {
        source: "/profile/payments",
        destination: `${LMS_BASE_URL}/lms/profile/payments`,
      },
      {
        source: "/sales-earnings",
        destination: `${LMS_BASE_URL}/lms/sales-earnings`,
      },
      {
        source: "/instructor/settings",
        destination: `${LMS_BASE_URL}/lms/instructor/settings`,
      },
      {
        source: "/instructor/settings/:path*",
        destination: `${LMS_BASE_URL}/lms/instructor/settings/:path*`,
      },
      {
        source: "/categories",
        destination: `${LMS_BASE_URL}/lms/categories`,
      },
      {
        source: "/badges",
        destination: `${LMS_BASE_URL}/lms/badges`,
      },
      {
        source: "/badges/:path*",
        destination: `${LMS_BASE_URL}/lms/badges/:path*`,
      },
      {
        source: "/course-evaluators",
        destination: `${LMS_BASE_URL}/lms/course-evaluators`,
      },
      {
        source: "/evaluators",
        destination: `${LMS_BASE_URL}/lms/evaluators`,
      },
      {
        source: "/questions",
        destination: `${LMS_BASE_URL}/lms/questions`,
      },
      {
        source: "/questions/:path*",
        destination: `${LMS_BASE_URL}/lms/questions/:path*`,
      },
      {
        source: "/progress",
        destination: `${LMS_BASE_URL}/lms/progress`,
      },
      {
        source: "/coupons",
        destination: `${LMS_BASE_URL}/lms/coupons`,
      },
      {
        source: "/coupons/:path*",
        destination: `${LMS_BASE_URL}/lms/coupons/:path*`,
      },
      {
        source: "/checkout",
        destination: `${LMS_BASE_URL}/lms/checkout`,
      },
      {
        source: "/payment-success",
        destination: `${LMS_BASE_URL}/lms/payment-success`,
      },
    ];
  },
};

module.exports = withPWA(nextConfig);
