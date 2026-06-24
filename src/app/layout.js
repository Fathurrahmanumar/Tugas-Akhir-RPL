import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-poppins",
});

export const metadata = {
  title: "Q-Order - Sistem Pemesanan Makanan Online Terjadwal Berbasis QRIS",
  description: "Sistem Pemesanan Makanan Online Terjadwal Berbasis QRIS",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={`${poppins.variable} h-full antialiased`}>
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
        <script type="text/javascript" src="https://app.midtrans.com/snap/snap.js" data-client-key="Mid-client-u6RSNnQ4GaJ00zLQ" defer></script>
      </head>
      <body className="min-h-full flex flex-col font-sans bg-gray-100 text-gray-800">
        {children}
      </body>
    </html>
  );
}
