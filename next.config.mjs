export default {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingExcludes: { "*": ["./node_modules/@electric-sql/**", "./.data/**", "./models-src/**"] },
  async headers() {
    const base = [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }];
    return [
      { source: "/:path*", headers: base },
      // Everything except /embed refuses to be framed
      { source: "/((?!embed/).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] },
    ];
  },
};
