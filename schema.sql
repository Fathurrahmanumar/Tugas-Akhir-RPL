-- ========================================================
-- SCHEMA DATABASE SUPABASE (POSTGRESQL) - Q-ORDER
-- Jalankan query ini di SQL Editor Supabase Anda.
-- ========================================================

-- 1. HAPUS TABEL JIKA SUDAH ADA (Untuk keperluan reset / fresh install)
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS menus;

-- 2. BUAT TABEL: menus
CREATE TABLE menus (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    price INT NOT NULL DEFAULT 0,
    image TEXT,
    stock INT NOT NULL DEFAULT 0,
    spicy BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. BUAT TABEL: orders
CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    customer_id BIGINT,
    customer_name VARCHAR(255) NOT NULL,
    whatsapp VARCHAR(50) NOT NULL,
    gelombang INT NOT NULL, -- 1 atau 2
    school VARCHAR(255) NOT NULL, -- Drop Point Sekolah
    note TEXT,
    total INT NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'BELUM BAYAR', -- 'BELUM BAYAR', 'PENDING', 'LUNAS'
    delivered BOOLEAN NOT NULL DEFAULT FALSE,
    payment_method VARCHAR(50) NOT NULL DEFAULT 'QRIS',
    midtrans_order_id VARCHAR(255) UNIQUE,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. BUAT TABEL: order_items (Detail pesanan per item)
CREATE TABLE order_items (
    id SERIAL PRIMARY KEY,
    order_id INT REFERENCES orders(id) ON DELETE CASCADE,
    menu_id INT REFERENCES menus(id) ON DELETE SET NULL,
    menu_name VARCHAR(255) NOT NULL, -- Menyimpan nama menu asli saat dipesan
    price INT NOT NULL, -- Menyimpan harga asli saat dipesan
    quantity INT NOT NULL DEFAULT 1,
    spice_level VARCHAR(10), -- Level 1 - 5 atau NULL
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================================
-- DATA SEEDING (MENYEMAI DATA MENU DEFAULT)
-- ========================================================
INSERT INTO menus (id, name, price, image, stock, spicy) VALUES
(1, 'Ayam Goreng Crispy', 25000, 'https://images.unsplash.com/photo-1599599810694-b5ac4dd37e2d?w=400&h=400&fit=crop', 20, FALSE),
(2, 'Mie Goreng Special', 18000, 'https://images.unsplash.com/photo-1612874742237-415221675de3?w=400&h=400&fit=crop', 25, TRUE),
(3, 'Burger Jumbo Cheese', 22000, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&h=400&fit=crop', 15, FALSE),
(4, 'Es Teh Manis', 8000, 'https://images.unsplash.com/photo-1556742757-7e9f5e18f1d2?w=400&h=400&fit=crop', 50, FALSE),
(5, 'Nasi Goreng Kampung', 20000, 'https://images.unsplash.com/photo-1596103442097-8ac26a78d92d?w=400&h=400&fit=crop', 18, TRUE),
(6, 'Soto Ayam Gurih', 16000, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=400&fit=crop', 22, TRUE)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    price = EXCLUDED.price,
    image = EXCLUDED.image,
    stock = EXCLUDED.stock,
    spicy = EXCLUDED.spicy;

-- Menyeimbangkan Sequence agar auto-increment berjalan dengan benar setelah insert id manual
SELECT setval('menus_id_seq', COALESCE((SELECT MAX(id)+1 FROM menus), 1), false);

-- ========================================================
-- KEAMANAN / ROW LEVEL SECURITY (RLS) SUPABASE (Opsional)
-- Secara default Supabase mengaktifkan RLS. 
-- Jalankan query di bawah jika Anda ingin mengizinkan akses tanpa Supabase Auth (Anon).
-- ========================================================

-- Nonaktifkan RLS untuk kemudahan integrasi awal (Opsional):
ALTER TABLE menus DISABLE ROW LEVEL SECURITY;
ALTER TABLE orders DISABLE ROW LEVEL SECURITY;
ALTER TABLE order_items DISABLE ROW LEVEL SECURITY;

/* 
-- Jika Anda ingin RLS tetap AKTIF, silakan gunakan policy berikut:

ALTER TABLE menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- Policy untuk Tabel menus:
-- 1. Semua orang (anon/authenticated) bisa membaca menu
CREATE POLICY "Allow public read access to menus" ON menus
    FOR SELECT TO public USING (true);

-- 2. Hanya admin (authenticated) yang bisa modifikasi menu
CREATE POLICY "Allow authenticated changes to menus" ON menus
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Policy untuk Tabel orders:
-- 1. Semua orang bisa memasukkan order baru (Insert)
CREATE POLICY "Allow public inserts to orders" ON orders
    FOR INSERT TO public WITH CHECK (true);

-- 2. Semua orang bisa membaca order (untuk keperluan status / sinkronisasi)
-- Catatan: Untuk produksi disarankan membatasi ini hanya untuk owner order / admin.
CREATE POLICY "Allow public select to orders" ON orders
    FOR SELECT TO public USING (true);

-- 3. Mengizinkan perubahan (Update/Delete) untuk admin
CREATE POLICY "Allow authenticated changes to orders" ON orders
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Policy untuk Tabel order_items:
-- 1. Semua orang bisa memasukkan item order baru
CREATE POLICY "Allow public inserts to order_items" ON order_items
    FOR INSERT TO public WITH CHECK (true);

-- 2. Semua orang bisa membaca item order
CREATE POLICY "Allow public select to order_items" ON order_items
    FOR SELECT TO public USING (true);
*/
