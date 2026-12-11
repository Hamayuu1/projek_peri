import react from "@vitejs/plugin-react";
import { existsSync } from "node:fs";
import { defineConfig } from "vite";

// Dua halaman: /peserta/ dan /admin/ (masing-masing satu titik masuk).
// Saat pengembangan, permintaan /api diteruskan ke server Flask LMS (python app.py, port 5002),
// sehingga tampilan dan API satu alamat: cookie sesi dan CSRF bekerja tanpa pengaturan CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174, // web lembaga memakai 5173
    open: "/peserta/",
    proxy: { "/api": { target: "http://127.0.0.1:5002", changeOrigin: false } },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        peserta: "peserta/index.html",
        // halaman admin menyusul (tahap 3); ikut dibangun otomatis begitu berkasnya ada
        ...(existsSync("admin/index.html") ? { admin: "admin/index.html" } : {}),
      },
    },
  },
});
