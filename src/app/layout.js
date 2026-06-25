import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  weight: ["300", "400", "500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata = {
  title: "Q-Order — Sistem Pemesanan Makanan Online Terjadwal Berbasis QRIS",
  description: "Platform pemesanan makanan terjadwal untuk siswa dengan pembayaran QRIS yang mudah, cepat, dan aman.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={`${inter.variable} h-full antialiased`}>
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
        <script type="text/javascript" src="https://app.midtrans.com/snap/snap.js" data-client-key="Mid-client-u6RSNnQ4GaJ00zLQ" defer></script>
      </head>
      <body className="min-h-full flex flex-col font-sans text-gray-800">
        {children}
      </body>
    </html>
  );
}
