"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import html2canvas from "html2canvas";

const defaultMenuData = [
  { id: 1, name: 'Ayam Goreng Crispy', price: 25000, image: 'https://images.unsplash.com/photo-1599599810694-b5ac4dd37e2d?w=400&h=400&fit=crop', stock: 20, spicy: false },
  { id: 2, name: 'Mie Goreng Special',  price: 18000, image: 'https://images.unsplash.com/photo-1612874742237-415221675de3?w=400&h=400&fit=crop', stock: 25, spicy: true  },
  { id: 3, name: 'Burger Jumbo Cheese', price: 22000, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&h=400&fit=crop', stock: 15, spicy: false },
  { id: 4, name: 'Es Teh Manis',        price: 8000,  image: 'https://images.unsplash.com/photo-1556742757-7e9f5e18f1d2?w=400&h=400&fit=crop', stock: 50, spicy: false },
  { id: 5, name: 'Nasi Goreng Kampung', price: 20000, image: 'https://images.unsplash.com/photo-1596103442097-8ac26a78d92d?w=400&h=400&fit=crop', stock: 18, spicy: true  },
  { id: 6, name: 'Soto Ayam Gurih',     price: 16000, image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=400&fit=crop', stock: 22, spicy: true  },
];

export default function Home() {
  const [currentUser,        setCurrentUser]        = useState(null);
  const [systemTime,         setSystemTime]         = useState({ hour: 8, minute: 30, totalMinutes: 8 * 60 + 30 });
  const [storeStatusMode,    setStoreStatusMode]    = useState("auto");
  const [menuData,           setMenuData]           = useState([]);
  const [orders,             setOrders]             = useState([]);
  const [cart,               setCart]               = useState({ items: [], selectedGelombang: 1, selectedSchool: "" });

  const [adminTab,           setAdminTab]           = useState("dashboard");
  const [showQRISModal,      setShowQRISModal]      = useState(false);
  const [showReceiptModal,   setShowReceiptModal]   = useState(false);
  const [currentReceiptOrder,setCurrentReceiptOrder]= useState(null);
  const [orderNote,          setOrderNote]          = useState("");
  const [paymentSuccessStatus,setPaymentSuccessStatus]= useState(false);
  const [qrUrl,              setQrUrl]              = useState("");
  const [currentOrderIdStr,  setCurrentOrderIdStr]  = useState("");
  const [loadingQRIS,        setLoadingQRIS]        = useState(false);

  const [loginTab,           setLoginTab]           = useState("siswa");
  const [loginUsername,      setLoginUsername]      = useState("");
  const [loginWhatsapp,      setLoginWhatsapp]      = useState("");
  const [adminUsername,      setAdminUsername]      = useState("");
  const [adminPassword,      setAdminPassword]      = useState("");
  const [showAdminPassword,  setShowAdminPassword]  = useState(false);

  const [newMenuName,        setNewMenuName]        = useState("");
  const [newMenuPrice,       setNewMenuPrice]       = useState("");
  const [newMenuImage,       setNewMenuImage]       = useState("");
  const [newMenuStock,       setNewMenuStock]       = useState(10);
  const [newMenuSpicy,       setNewMenuSpicy]       = useState(false);

  const [pollingStatus,      setPollingStatus]      = useState('idle');
  const [pollingMessage,     setPollingMessage]     = useState('');

  const prevOrdersCountRef = useRef(-1);
  const pollingIntervalRef = useRef(null);
  const pollingAttemptsRef = useRef(0);

  // 1. Sync storeStatusMode from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("qorder_store_status_mode");
      if (stored) setStoreStatusMode(stored);
    } catch (e) { console.error(e); }
  }, []);

  // 2. Real-time clock (WIB)
  useEffect(() => {
    const getWIB = () => {
      const now = new Date();
      const parts = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).formatToParts(now);
      let h = 0, m = 0;
      parts.forEach(p => { if (p.type === 'hour') h = +p.value; if (p.type === 'minute') m = +p.value; });
      return { hour: h, minute: m, totalMinutes: h * 60 + m };
    };
    setSystemTime(getWIB());
    const t = setInterval(() => setSystemTime(getWIB()), 1000);
    return () => clearInterval(t);
  }, []);

  // 3. Fetch menus
  const fetchMenus = async () => {
    const { data, error } = await supabase.from("menus").select("*").order("id");
    if (error) { console.error(error.message); return; }
    if (data.length === 0) {
      const { error: e2 } = await supabase.from("menus").insert(defaultMenuData);
      if (!e2) fetchMenus();
    } else setMenuData(data);
  };

  // 4. Fetch orders
  const fetchOrders = async () => {
    const { data, error } = await supabase.from("orders").select("*, order_items(*)").order("id");
    if (error) { console.error(error.message); return; }
    setOrders(data.map(o => ({
      id: o.id, firebaseKey: o.id.toString(),
      customerName: o.customer_name, whatsapp: o.whatsapp,
      gelombang: o.gelombang, school: o.school, note: o.note,
      total: o.total, status: o.status, delivered: o.delivered,
      paymentMethod: o.payment_method, midtransOrderId: o.midtrans_order_id,
      timestamp: o.timestamp,
      items: (o.order_items || []).map(i => ({ id: i.menu_id, name: i.menu_name, price: i.price, quantity: i.quantity, spiceLevel: i.spice_level }))
    })));
  };

  // 5. Initial fetch + realtime subscriptions
  useEffect(() => {
    fetchMenus(); fetchOrders();
    const mc = supabase.channel("menus-db-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "menus" }, fetchMenus).subscribe();
    const oc = supabase.channel("orders-db-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, fetchOrders)
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, fetchOrders).subscribe();
    return () => { supabase.removeChannel(mc); supabase.removeChannel(oc); };
  }, []);

  // 6. New order notification (admin)
  useEffect(() => {
    if (orders.length > 0) {
      if (prevOrdersCountRef.current !== -1 && orders.length > prevOrdersCountRef.current) {
        if (currentUser?.role === "admin") { showAdminNotification(orders[orders.length - 1]); playNotificationSound(); }
      }
      prevOrdersCountRef.current = orders.length;
    } else if (prevOrdersCountRef.current === -1) prevOrdersCountRef.current = 0;
  }, [orders, currentUser]);

  // 7. Auto gelombang switch
  useEffect(() => {
    if (storeStatusMode !== "open" && systemTime.totalMinutes >= 9*60 && systemTime.totalMinutes < 11*60 && cart.selectedGelombang === 1)
      setCart(p => ({ ...p, selectedGelombang: 2 }));
  }, [systemTime, storeStatusMode, cart.selectedGelombang]);

  // Utilities
  const formatPrice = p => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(p);
  const formatTime  = m => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  const formatDateTime = d => { try { return new Intl.DateTimeFormat('id-ID', { day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'Asia/Jakarta' }).format(new Date(d)); } catch { return new Date(d).toLocaleString('id-ID'); } };

  const playNotificationSound = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const beep = (freq, delay) => setTimeout(() => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.type = 'sine'; o.frequency.setValueAtTime(freq, ctx.currentTime);
        g.gain.setValueAtTime(0.08, ctx.currentTime);
        o.start(); o.stop(ctx.currentTime + 0.2);
      }, delay);
      beep(587, 0); beep(880, 150);
    } catch (e) { console.error(e); }
  };

  const showAdminNotification = order => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;bottom:20px;right:20px;background:#fff;border:1px solid #e5e7eb;border-left:4px solid #4f46e5;color:#111827;padding:14px 18px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.12);z-index:9999;display:flex;align-items:flex-start;gap:12px;min-width:280px;font-size:0.82rem;';
    el.innerHTML = `<i class="fa-solid fa-bell" style="color:#4f46e5;margin-top:2px;"></i><div style="flex:1;"><strong style="display:block;margin-bottom:2px;">Pesanan Baru Masuk!</strong><span style="color:#6b7280;">${order.customerName} · ${order.school}</span><br/><strong style="color:#4f46e5;">${formatPrice(order.total)}</strong></div><button onclick="this.parentElement.remove()" style="background:none;border:none;cursor:pointer;color:#9ca3af;font-size:1rem;padding:0;line-height:1;">×</button>`;
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentElement) el.remove(); }, 8000);
  };

  // Store status
  const cm = systemTime.totalMinutes;
  const cutoffI = 9*60, cutoffII = 11*60;
  let isStoreOpen = false, statusText = 'TUTUP', statusClass = 'status-closed';
  if (storeStatusMode === 'open')        { isStoreOpen = true;  statusText = 'BUKA (MANUAL)';  statusClass = 'status-open';   }
  else if (storeStatusMode === 'closed') { isStoreOpen = false; statusText = 'TUTUP (MANUAL)'; statusClass = 'status-closed'; }
  else if (cm >= 5*60 && cm < 12*60)    { isStoreOpen = true;  statusText = 'BUKA';            statusClass = 'status-open';   }

  const isG1Disabled = storeStatusMode === 'closed' || (storeStatusMode !== 'open' && cm >= cutoffI);
  const isG2Disabled = storeStatusMode === 'closed' || (storeStatusMode !== 'open' && cm >= cutoffII);

  const handleStoreMode = mode => {
    setStoreStatusMode(mode);
    try { localStorage.setItem("qorder_store_status_mode", mode); } catch (e) { console.error(e); }
  };

  // Auth
  const handleLoginSiswa = e => {
    e.preventDefault();
    if (!loginUsername.trim()) { alert("Nama pengguna harus diisi."); return; }
    if (!/^\+?\d{8,15}$/.test(loginWhatsapp.replace(/\s+/g, ""))) { alert("Nomor WhatsApp tidak valid."); return; }
    setCurrentUser({ id: Date.now(), name: loginUsername.trim(), whatsapp: loginWhatsapp.trim(), role: "siswa" });
  };
  const handleLoginAdmin = e => {
    e.preventDefault();
    if (adminUsername.trim() === "sahriel" && adminPassword === "1922")
      setCurrentUser({ id: 999, name: "Admin UMKM", username: "sahriel", role: "admin" });
    else alert("Username atau password salah! Gunakan: sahriel / 1922");
  };
  const handleLogout = () => {
    if (confirm("Yakin ingin keluar?")) { setCurrentUser(null); setCart({ items: [], selectedGelombang: 1, selectedSchool: "" }); }
  };

  // Cart
  const addToCart = (menuId, spiceLevel = null) => {
    const menu = menuData.find(m => m.id === menuId);
    if (!menu || menu.stock === 0) { alert("Stok habis!"); return; }
    const lv = spiceLevel ? String(spiceLevel) : null;
    const idx = cart.items.findIndex(i => i.id === menuId && i.spiceLevel === lv);
    const items = [...cart.items];
    if (idx !== -1) items[idx].quantity += 1;
    else items.push({ id: menuId, name: menu.name, price: menu.price, quantity: 1, spiceLevel: lv });
    setMenuData(menuData.map(m => m.id === menuId ? { ...m, stock: m.stock - 1 } : m));
    setCart(p => ({ ...p, items }));
  };
  const decreaseCartItem = (menuId, spiceLevel = null) => {
    const lv = spiceLevel ? String(spiceLevel) : null;
    const idx = cart.items.findIndex(i => i.id === menuId && i.spiceLevel === lv);
    if (idx === -1) return;
    const items = [...cart.items];
    if (items[idx].quantity > 1) items[idx].quantity -= 1;
    else items.splice(idx, 1);
    setMenuData(menuData.map(m => m.id === menuId ? { ...m, stock: m.stock + 1 } : m));
    setCart(p => ({ ...p, items }));
  };
  const removeFromCart = (menuId, spiceLevel = null) => {
    const lv = spiceLevel ? String(spiceLevel) : null;
    const idx = cart.items.findIndex(i => i.id === menuId && i.spiceLevel === lv);
    if (idx === -1) return;
    const qty = cart.items[idx].quantity;
    setMenuData(menuData.map(m => m.id === menuId ? { ...m, stock: m.stock + qty } : m));
    setCart(p => ({ ...p, items: p.items.filter((_, i) => i !== idx) }));
  };
  const subtotal = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const totalItems = cart.items.reduce((s, i) => s + i.quantity, 0);

  // Payment
  const stopPolling = () => {
    if (pollingIntervalRef.current) { clearInterval(pollingIntervalRef.current); pollingIntervalRef.current = null; }
    pollingAttemptsRef.current = 0;
  };
  const startPaymentPolling = (orderIdStr, noteVal) => {
    stopPolling(); pollingAttemptsRef.current = 0;
    setPollingStatus('polling'); setPollingMessage('Menunggu konfirmasi Midtrans...');
    pollingIntervalRef.current = setInterval(async () => {
      pollingAttemptsRef.current++;
      if (pollingAttemptsRef.current > 40) { stopPolling(); setPollingStatus('failed'); setPollingMessage('Waktu habis. Gunakan konfirmasi manual.'); return; }
      try {
        const res = await fetch(`/api/status?orderId=${encodeURIComponent(orderIdStr)}`);
        const d = await res.json();
        if (['settlement','capture'].includes(d.transaction_status)) { stopPolling(); setPollingStatus('success'); setPollingMessage('Pembayaran terdeteksi!'); handleConfirmPayment(orderIdStr, noteVal); }
        else if (['deny','cancel','expire','failure'].includes(d.transaction_status)) { stopPolling(); setPollingStatus('failed'); setPollingMessage(`Pembayaran gagal: ${d.transaction_status}`); }
        else setPollingMessage(`Menunggu... (${pollingAttemptsRef.current}/40)`);
      } catch (err) { console.error(err); }
    }, 3000);
  };
  const handleOpenQRIS = () => {
    if (cart.items.length === 0) { alert("Keranjang kosong!"); return; }
    if (!cart.selectedSchool) { alert("Pilih sekolah terlebih dahulu!"); return; }
    setOrderNote(""); setPaymentSuccessStatus(false); setQrUrl(""); setCurrentOrderIdStr("");
    setPollingStatus('idle'); setPollingMessage(''); setShowQRISModal(true); setLoadingQRIS(true);
    const nextId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
    fetch('/api/charge', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: nextId, total: subtotal, customerName: currentUser.name, whatsapp: currentUser.whatsapp || '-', items: cart.items }) })
      .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { setLoadingQRIS(false); if (d.qr_url) { setQrUrl(d.qr_url); setCurrentOrderIdStr(d.order_id); startPaymentPolling(d.order_id, orderNote); } else { setPollingStatus('failed'); setPollingMessage(d.error || 'Gagal memuat QR. Gunakan konfirmasi manual.'); } })
      .catch(() => { setLoadingQRIS(false); setPollingStatus('failed'); setPollingMessage('Gagal menghubungi Midtrans. Gunakan konfirmasi manual.'); });
  };
  const handleConfirmPayment = async (orderIdStr, noteVal) => {
    const oid = orderIdStr || currentOrderIdStr || `QORDER-manual-${Math.round(Date.now()/1000)}`;
    const note = noteVal !== undefined ? noteVal : orderNote;
    try {
      const { data: ins, error: e1 } = await supabase.from("orders").insert([{
        customer_name: currentUser.name, whatsapp: currentUser.whatsapp || '-',
        gelombang: cart.selectedGelombang, school: cart.selectedSchool, note,
        total: subtotal, status: 'LUNAS', delivered: false, payment_method: 'QRIS', midtrans_order_id: oid
      }]).select().single();
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("order_items").insert(
        cart.items.map(i => ({ order_id: ins.id, menu_id: i.id, menu_name: i.name, price: i.price, quantity: i.quantity, spice_level: i.spiceLevel }))
      );
      if (e2) throw e2;
      for (const item of cart.items) {
        const m = menuData.find(x => x.id === item.id);
        if (m) await supabase.from("menus").update({ stock: m.stock }).eq("id", item.id);
      }
      setPaymentSuccessStatus(true);
      setCurrentReceiptOrder({ id: ins.id, customerName: currentUser.name, whatsapp: currentUser.whatsapp || '-', items: [...cart.items], gelombang: cart.selectedGelombang, school: cart.selectedSchool, note, total: subtotal, status: 'LUNAS', delivered: false, timestamp: new Date().toISOString(), paymentMethod: 'QRIS', midtransOrderId: oid });
      fetchOrders();
      setTimeout(() => { stopPolling(); setShowQRISModal(false); setCart({ items: [], selectedGelombang: 1, selectedSchool: "" }); setShowReceiptModal(true); }, 1500);
    } catch (err) { alert("Gagal memproses: " + err.message); setPaymentSuccessStatus(false); }
  };
  const simulatePayment = () => { stopPolling(); handleConfirmPayment(currentOrderIdStr || `QORDER-manual-${Math.round(Date.now()/1000)}`, orderNote); };

  const downloadReceiptPNG = async () => {
    const el = document.getElementById('receiptContentBox');
    if (!el) { alert('Konten nota tidak ditemukan.'); return; }
    try {
      const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      canvas.toBlob(blob => {
        if (!blob) { alert('Gagal membuat gambar.'); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = `nota-qorder-${Date.now()}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        alert('Nota berhasil diunduh!');
      }, 'image/png');
    } catch (e) { alert('Error: ' + e.message); }
  };

  // Admin CRUD
  const addMenuItem = async () => {
    if (!newMenuName.trim()) { alert("Nama menu harus diisi."); return; }
    const { error } = await supabase.from("menus").insert([{ name: newMenuName.trim(), price: Number(newMenuPrice)||0, image: newMenuImage.trim() || 'https://via.placeholder.com/400', stock: Math.max(0, Number(newMenuStock)||0), spicy: newMenuSpicy }]);
    if (error) alert("Gagal: " + error.message);
    else { setNewMenuName(""); setNewMenuPrice(""); setNewMenuImage(""); setNewMenuStock(10); setNewMenuSpicy(false); alert("Menu ditambahkan!"); fetchMenus(); }
  };
  const updateMenuField = async (id, field, val) => {
    let v = val;
    if (field === 'price' || field === 'stock') v = Math.max(0, Number(val)||0);
    else if (field === 'spicy') v = Boolean(val);
    else v = String(val);
    const { error } = await supabase.from("menus").update({ [field]: v }).eq("id", id);
    if (!error) fetchMenus();
  };
  const removeMenuItem = async id => {
    if (!confirm("Hapus menu ini?")) return;
    const { error } = await supabase.from("menus").delete().eq("id", id);
    if (error) alert("Gagal: " + error.message); else fetchMenus();
  };
  const deleteOrder = async key => {
    if (!key || !confirm("Hapus pesanan ini?")) return;
    const { error } = await supabase.from("orders").delete().eq("id", Number(key));
    if (error) alert("Gagal: " + error.message); else { alert("Dihapus."); fetchOrders(); }
  };
  const toggleDelivery = async (id, cur, key) => {
    if (!key) return;
    const { error } = await supabase.from("orders").update({ delivered: !cur }).eq("id", Number(key));
    if (!error) fetchOrders();
  };

  // Financial
  const paidOrders = orders.filter(o => o.status === 'LUNAS');
  const totalTx = paidOrders.reduce((s, o) => s + o.total, 0);
  const commPer = 4000;
  const menuSummary = paidOrders.reduce((acc, ord) => {
    (ord.items||[]).forEach(i => {
      if (!acc[i.name]) acc[i.name] = { quantity: 0, gross: 0, net: 0 };
      acc[i.name].quantity += i.quantity; acc[i.name].gross += i.price*i.quantity; acc[i.name].net += commPer*i.quantity;
    }); return acc;
  }, {});
  const totalNet = Object.values(menuSummary).reduce((s,i) => s+i.net, 0);

  const downloadReport = () => {
    let txt = `LAPORAN KEUANGAN Q-ORDER\nTanggal: ${new Date().toLocaleDateString('id-ID')}\n\nTotal Pesanan Lunas: ${paidOrders.length}\nTotal Pendapatan: ${formatPrice(totalTx)}\nTotal Bersih: ${formatPrice(totalNet)}\n\n`;
    Object.entries(menuSummary).forEach(([n,s]) => { txt += `${n}: ${s.quantity}pcs, Bruto ${formatPrice(s.gross)}, Bersih ${formatPrice(s.net)}\n`; });
    const a = document.createElement('a');
    a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(txt);
    a.download = `Q-Order-Laporan-${Date.now()}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); alert('Laporan diunduh!');
  };

  const groupedRekap = {};
  paidOrders.forEach(o => {
    const k = `Gelombang ${o.gelombang} — ${o.school}`;
    if (!groupedRekap[k]) groupedRekap[k] = {};
    (o.items||[]).forEach(i => { if (!groupedRekap[k][i.name]) groupedRekap[k][i.name]=0; groupedRekap[k][i.name]+=i.quantity; });
  });

  // ====================================================
  // RENDER
  // ====================================================
  return (
    <>
      {/* ===== NAVBAR ===== */}
      <nav className="navbar">
        <div className="navbar-inner">
          {/* Brand */}
          <div className="navbar-brand">
            <div className="navbar-logo">
              <i className="fa-solid fa-utensils"></i>
            </div>
            <div>
              <div className="navbar-title">Q-Order</div>
              <div className="navbar-subtitle hidden sm:block">Sistem Pemesanan Terjadwal</div>
            </div>
          </div>

          {/* Center */}
          <div className="flex items-center gap-3">
            <div className="clock-pill">
              <i className="fa-regular fa-clock"></i>
              <span className="text-gray-500 text-xs hidden md:inline">WIB</span>
              <span>{formatTime(systemTime.totalMinutes)}</span>
            </div>
            <span className={`status-badge ${statusClass} hidden sm:inline-flex`}>{statusText}</span>
          </div>

          {/* User */}
          <div className="flex items-center gap-2">
            {currentUser && (
              <>
                <div className="user-info hidden sm:flex flex-col">
                  <strong>{currentUser.name}</strong>
                  <small>{currentUser.role}</small>
                </div>
                <button onClick={handleLogout} className="btn btn-secondary btn-sm">
                  <i className="fa-solid fa-right-from-bracket"></i>
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* ===== LOGIN ===== */}
      {!currentUser && (
        <div className="login-page page-transition">
          <div className="login-card">
            <div className="login-logo"><i className="fa-solid fa-utensils"></i></div>
            <h1 className="login-title">Q-Order</h1>
            <p className="login-subtitle">Platform pemesanan makanan sekolah berbasis QRIS</p>

            {/* Tabs */}
            <div className="login-tabs">
              <button onClick={() => setLoginTab("siswa")} id="tab-siswa"
                className={`login-tab ${loginTab === "siswa" ? "active-siswa" : ""}`}>
                <i className="fa-solid fa-user-graduate"></i> Siswa
              </button>
              <button onClick={() => setLoginTab("admin")} id="tab-admin"
                className={`login-tab ${loginTab === "admin" ? "active-admin" : ""}`}>
                <i className="fa-solid fa-user-tie"></i> Admin / UMKM
              </button>
            </div>

            {loginTab === "siswa" ? (
              <form onSubmit={handleLoginSiswa} className="space-y-4">
                <div>
                  <label className="section-label">Nama Pengguna</label>
                  <div className="input-wrapper">
                    <i className="input-icon fa-solid fa-user"></i>
                    <input id="input-siswa-username" type="text" required value={loginUsername} onChange={e => setLoginUsername(e.target.value)} placeholder="Nama panggilanmu" className="input-field" />
                  </div>
                </div>
                <div>
                  <label className="section-label">Nomor WhatsApp</label>
                  <div className="input-wrapper">
                    <i className="input-icon fa-solid fa-phone"></i>
                    <input id="input-siswa-wa" type="tel" required value={loginWhatsapp} onChange={e => setLoginWhatsapp(e.target.value)} placeholder="08123xxxxxxx" className="input-field" />
                  </div>
                </div>
                <button type="submit" id="btn-login-siswa" className="btn btn-primary btn-full btn-lg">
                  <i className="fa-solid fa-right-to-bracket"></i> Masuk sebagai Siswa
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginAdmin} className="space-y-4">
                <div>
                  <label className="section-label">Username Admin</label>
                  <div className="input-wrapper">
                    <i className="input-icon fa-solid fa-user-tie"></i>
                    <input id="input-admin-username" type="text" required value={adminUsername} onChange={e => setAdminUsername(e.target.value)} placeholder="sahriel" className="input-field" />
                  </div>
                </div>
                <div>
                  <label className="section-label">Kata Sandi</label>
                  <div className="input-wrapper">
                    <i className="input-icon fa-solid fa-lock"></i>
                    <input id="input-admin-password" type={showAdminPassword ? "text" : "password"} required value={adminPassword} onChange={e => setAdminPassword(e.target.value)} placeholder="••••••" className="input-field" style={{ paddingRight: '40px' }} />
                    <button type="button" onClick={() => setShowAdminPassword(!showAdminPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                      <i className={`fa-solid ${showAdminPassword ? "fa-eye-slash" : "fa-eye"} text-sm`}></i>
                    </button>
                  </div>
                </div>
                <button type="submit" id="btn-login-admin" className="btn btn-full btn-lg" style={{ background: '#d97706', color: '#fff' }}
                  onMouseOver={e => e.currentTarget.style.background='#b45309'} onMouseOut={e => e.currentTarget.style.background='#d97706'}>
                  <i className="fa-solid fa-right-to-bracket"></i> Masuk sebagai Admin
                </button>
              </form>
            )}

            <div className="login-hint">
              <p>Demo Credentials</p>
              <div className="login-hint-badges">
                <span className="hint-badge"><strong>Siswa:</strong> Nama + WA bebas</span>
                <span className="hint-badge"><strong>Admin:</strong> sahriel / 1922</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== STUDENT PAGE ===== */}
      {currentUser?.role === "siswa" && (
        <div className="content-wrapper page-transition">
          {/* Mobile time strip */}
          <div className="info-strip md:hidden mb-5">
            <i className="fa-solid fa-clock"></i>
            <span>Jam sistem: <strong>{formatTime(systemTime.totalMinutes)} WIB</strong> — Status: <strong>{statusText}</strong></span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Menu Catalog */}
            <div className="lg:col-span-2">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-gray-900 mb-1">Katalog Menu</h2>
                <p className="text-sm text-gray-500">Pilih makanan yang ingin kamu pesan</p>
              </div>

              {menuData.length === 0 ? (
                <div className="card"><div className="empty-state"><i className="fa-solid fa-spinner fa-spin text-gray-300"></i><p>Memuat menu...</p></div></div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {menuData.map(menu => {
                    const out = menu.stock === 0;
                    const low = !out && menu.stock <= 5;
                    return (
                      <div key={menu.id} className={`menu-card ${out ? 'menu-card-disabled' : ''}`}>
                        <div className="menu-card-img">
                          <img src={menu.image} alt={menu.name}
                            onError={e => { e.target.onerror=null; e.target.src="https://via.placeholder.com/400?text=No+Image"; }} />
                          <span className={`stock-tag ${out ? 'stock-out' : low ? 'stock-low' : 'stock-available'}`}>
                            {out ? 'Habis' : low ? `Sisa ${menu.stock}` : `${menu.stock} tersedia`}
                          </span>
                        </div>
                        <div className="menu-card-body">
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h3 className="menu-name">{menu.name}</h3>
                            {menu.spicy && <span className="spicy-tag flex-shrink-0"><i className="fa-solid fa-fire"></i>Pedas</span>}
                          </div>
                          <div className="menu-price mb-3">{formatPrice(menu.price)}</div>

                          {menu.spicy && (
                            <div className="mb-3">
                              <label className="section-label">Tingkat Kepedasan</label>
                              <select id={`spice-${menu.id}`} className="spice-select" defaultValue="1">
                                <option value="1">Level 1 — Ringan</option>
                                <option value="2">Level 2 — Sedang</option>
                                <option value="3">Level 3 — Pedas</option>
                                <option value="4">Level 4 — Sangat Pedas</option>
                                <option value="5">Level 5 — Maximal</option>
                              </select>
                            </div>
                          )}

                          <button type="button" disabled={out}
                            onClick={() => { const el = document.getElementById(`spice-${menu.id}`); addToCart(menu.id, el ? el.value : null); }}
                            className="btn btn-primary btn-full">
                            {out ? <><i className="fa-solid fa-ban"></i>Stok Habis</> : <><i className="fa-solid fa-cart-plus"></i>Tambah</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cart */}
            <div className="lg:col-span-1">
              <div className="cart-panel sticky top-20">
                <div className="cart-head">
                  <h3><i className="fa-solid fa-cart-shopping"></i>Keranjang{totalItems > 0 && <span className="cart-badge">{totalItems}</span>}</h3>
                  <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.75)' }}>
                    {totalItems === 0 ? 'Belum ada item' : `${cart.items.length} jenis menu`}
                  </p>
                </div>

                {/* Gelombang */}
                <div className="cart-section">
                  <label className="section-label">Gelombang Pengiriman</label>
                  <div className="space-y-2">
                    <button type="button" disabled={isG1Disabled} onClick={() => setCart(p => ({...p, selectedGelombang: 1}))}
                      className={`gelombang-btn ${cart.selectedGelombang === 1 ? 'active' : ''}`}>
                      <i className="fa-solid fa-clock text-xs"></i>
                      Gelombang I — 10.00 WIB
                      {isG1Disabled && <span className="ml-auto text-xs">(Tutup)</span>}
                    </button>
                    <button type="button" disabled={isG2Disabled} onClick={() => setCart(p => ({...p, selectedGelombang: 2}))}
                      className={`gelombang-btn ${cart.selectedGelombang === 2 ? 'active' : ''}`}>
                      <i className="fa-solid fa-clock text-xs"></i>
                      Gelombang II — 12.00 WIB
                      {isG2Disabled && <span className="ml-auto text-xs">(Tutup)</span>}
                    </button>
                  </div>
                </div>

                {/* School */}
                <div className="cart-section">
                  <label className="section-label">Drop Point / Sekolah</label>
                  <select value={cart.selectedSchool} onChange={e => setCart(p => ({...p, selectedSchool: e.target.value}))} className="school-select">
                    <option value="">— Pilih Sekolah —</option>
                    <option value="SMP 1 BANGKALAN">SMP 1 BANGKALAN (Pos Satpam)</option>
                    <option value="SMP 2 BANGKALAN">SMP 2 BANGKALAN (Pos Satpam)</option>
                    <option value="SMA 1 BANGKALAN">SMA 1 BANGKALAN (Pos Satpam)</option>
                    <option value="SMA 2 BANGKALAN">SMA 2 BANGKALAN (Pos Satpam)</option>
                  </select>
                </div>

                {/* Items */}
                <div className="cart-section" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                  {cart.items.length === 0 ? (
                    <div className="cart-empty">
                      <i className="fa-solid fa-cart-shopping"></i>
                      <p>Keranjang masih kosong</p>
                    </div>
                  ) : cart.items.map(item => (
                    <div key={`${item.id}-${item.spiceLevel}`} className="cart-item">
                      <div className="cart-item-info">
                        <div className="cart-item-name">{item.name}{item.spiceLevel ? ` (Lv.${item.spiceLevel})` : ''}</div>
                        <div className="cart-item-price">{formatPrice(item.price)}</div>
                      </div>
                      <div className="cart-qty">
                        <button type="button" onClick={() => decreaseCartItem(item.id, item.spiceLevel)} className="qty-btn">−</button>
                        <span className="qty-num">{item.quantity}</span>
                        <button type="button" onClick={() => addToCart(item.id, item.spiceLevel)} className="qty-btn">+</button>
                        <button type="button" onClick={() => removeFromCart(item.id, item.spiceLevel)} className="remove-btn">
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Summary & Checkout */}
                <div className="cart-section">
                  <div className="cart-total-row"><span>Subtotal</span><span className="font-semibold text-gray-800">{formatPrice(subtotal)}</span></div>
                  <div className="cart-total-row"><span>Ongkos kirim</span><span className="font-semibold text-green-600">Gratis</span></div>
                  <div className="cart-total-main">
                    <span className="cart-total-label">Total Bayar</span>
                    <span className="cart-total-value">{formatPrice(subtotal)}</span>
                  </div>
                  <div className="mt-4">
                    <button type="button" id="btn-bayar-qris" disabled={!isStoreOpen || cart.items.length === 0} onClick={handleOpenQRIS}
                      className="btn btn-success btn-full btn-lg">
                      <i className="fa-solid fa-qrcode"></i>
                      {isStoreOpen ? 'Bayar via QRIS' : 'Pemesanan Ditutup'}
                    </button>
                    {!isStoreOpen && <p className="text-xs text-gray-400 text-center mt-2">Buka: 05.00 – 12.00 WIB</p>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== ADMIN PAGE ===== */}
      {currentUser?.role === "admin" && (
        <div className="content-wrapper page-transition">
          {/* Admin Tabs */}
          <div className="admin-tabs">
            {[
              { key: 'dashboard', icon: 'fa-chart-simple',       label: 'Dashboard'         },
              { key: 'stock',     icon: 'fa-warehouse',           label: 'Kelola Stok'       },
              { key: 'rekap',     icon: 'fa-list-check',          label: 'Rekapitulasi'      },
              { key: 'laporan',   icon: 'fa-file-invoice-dollar', label: 'Laporan'           },
            ].map(t => (
              <button key={t.key} id={`admin-tab-${t.key}`} onClick={() => setAdminTab(t.key)}
                className={`admin-tab ${adminTab === t.key ? 'active' : ''}`}>
                <i className={`fa-solid ${t.icon}`}></i>{t.label}
              </button>
            ))}
          </div>

          {/* ---- DASHBOARD ---- */}
          {adminTab === 'dashboard' && (
            <>
              {/* KPI */}
              <div className="kpi-grid">
                <div className="kpi-card blue">
                  <i className="kpi-icon fa-solid fa-bag-shopping"></i>
                  <div className="kpi-label">Total Pesanan</div>
                  <div className="kpi-value">{orders.length}</div>
                </div>
                <div className="kpi-card green">
                  <i className="kpi-icon fa-solid fa-circle-check"></i>
                  <div className="kpi-label">Pesanan Lunas</div>
                  <div className="kpi-value">{paidOrders.length}</div>
                </div>
                <div className="kpi-card yellow">
                  <i className="kpi-icon fa-solid fa-wallet"></i>
                  <div className="kpi-label">Total Pendapatan</div>
                  <div className="kpi-value sm">{formatPrice(totalTx)}</div>
                </div>
                <div className="kpi-card purple">
                  <i className="kpi-icon fa-solid fa-clock"></i>
                  <div className="kpi-label">Jam Sistem</div>
                  <div className="kpi-value sm">{formatTime(systemTime.totalMinutes)}</div>
                </div>
              </div>

              {/* Store Control */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <span className="admin-card-title"><i className="fa-solid fa-sliders"></i>Status & Kontrol Toko</span>
                </div>
                <div className="admin-card-body">
                  <div className="store-status-grid mb-4">
                    <div className="store-stat-box">
                      <div className="store-stat-label">Status Sistem</div>
                      <div className="store-stat-value" style={{ color: isStoreOpen ? '#16a34a' : '#dc2626' }}>
                        {isStoreOpen ? '● Buka' : '● Tutup'}
                      </div>
                    </div>
                    <div className="store-stat-box">
                      <div className="store-stat-label">Gelombang Aktif</div>
                      <div className="store-stat-value" style={{ color: '#4f46e5' }}>
                        {storeStatusMode === 'open' ? 'Semua Aktif' : storeStatusMode === 'closed' ? 'Semua Tutup' : cm < cutoffI ? 'Gelombang I' : cm < cutoffII ? 'Gelombang II' : 'Semua Tutup'}
                      </div>
                    </div>
                  </div>
                  <div className="divider"></div>
                  <label className="section-label mb-3">Atur Status Manual</label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" id="btn-store-open"   onClick={() => handleStoreMode('open')}   className={`store-ctrl-btn ${storeStatusMode === 'open'   ? 'open-active'   : ''}`}><i className="fa-solid fa-door-open"></i> Paksa Buka</button>
                    <button type="button" id="btn-store-closed" onClick={() => handleStoreMode('closed')} className={`store-ctrl-btn ${storeStatusMode === 'closed' ? 'closed-active' : ''}`}><i className="fa-solid fa-door-closed"></i> Paksa Tutup</button>
                    <button type="button" id="btn-store-auto"   onClick={() => handleStoreMode('auto')}   className={`store-ctrl-btn ${storeStatusMode === 'auto'   ? 'auto-active'   : ''}`}><i className="fa-solid fa-calendar-check"></i> Otomatis</button>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">Mode: <strong className="text-gray-600">{storeStatusMode === 'open' ? 'Paksa Buka' : storeStatusMode === 'closed' ? 'Paksa Tutup' : 'Otomatis'}</strong></p>
                </div>
              </div>

              {/* Orders Table */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <span className="admin-card-title"><i className="fa-solid fa-inbox"></i>Daftar Pesanan Masuk</span>
                  <span className="pill pill-blue">{orders.length} pesanan</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th><th>Pemesan</th><th>WhatsApp</th><th>Pesanan</th>
                        <th>Catatan</th><th>Drop Point</th><th>Gelombang</th>
                        <th>Total</th><th>Status</th><th>Antar</th><th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.length === 0 ? (
                        <tr><td colSpan="11"><div className="empty-state"><i className="fa-solid fa-inbox"></i><p>Belum ada pesanan</p></div></td></tr>
                      ) : orders.map(o => (
                        <tr key={o.firebaseKey || o.id}>
                          <td><span className="font-bold text-indigo-600">#{o.id}</span></td>
                          <td><span className="font-semibold text-gray-900">{o.customerName}</span></td>
                          <td><span className="font-mono text-xs text-gray-500">{o.whatsapp||'—'}</span></td>
                          <td className="text-xs">
                            {(o.items||[]).map((it,i) => <div key={i}>{it.name}{it.spiceLevel ? ` (Lv.${it.spiceLevel})` : ''} ×{it.quantity}</div>)}
                          </td>
                          <td className="text-xs text-gray-500 max-w-[120px]"><span className="truncate block" title={o.note||'—'}>{o.note||'—'}</span></td>
                          <td className="text-xs font-medium">{o.school||'—'}</td>
                          <td><span className="pill pill-blue">Gel.{o.gelombang}</span></td>
                          <td><span className="font-bold text-indigo-600">{formatPrice(o.total)}</span></td>
                          <td><span className={`pill ${o.status==='LUNAS' ? 'pill-green' : 'pill-yellow'}`}>{o.status==='LUNAS' ? '✓ Lunas' : o.status}</span></td>
                          <td>
                            <div className="toggle-wrap" onClick={() => toggleDelivery(o.id, o.delivered, o.firebaseKey)}>
                              <div className="toggle-track" style={{ background: o.delivered ? '#16a34a' : '#d1d5db' }}>
                                <div className="toggle-thumb" style={{ transform: o.delivered ? 'translateX(18px)' : 'translateX(0)' }}></div>
                              </div>
                              <span className="text-xs font-semibold" style={{ color: o.delivered ? '#16a34a' : '#9ca3af' }}>
                                {o.delivered ? 'Selesai' : 'Proses'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <button type="button" onClick={() => deleteOrder(o.firebaseKey)} className="btn btn-danger btn-sm">
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ---- KELOLA STOK ---- */}
          {adminTab === 'stock' && (
            <>
              <div className="admin-card">
                <div className="admin-card-header">
                  <span className="admin-card-title"><i className="fa-solid fa-plus"></i>Tambah Menu Baru</span>
                </div>
                <div className="admin-card-body">
                  <div className="form-row cols-2 mb-4">
                    <div>
                      <label className="section-label">Nama Menu</label>
                      <input type="text" value={newMenuName} onChange={e => setNewMenuName(e.target.value)} placeholder="Ayam Bakar" className="input-field no-icon" />
                    </div>
                    <div>
                      <label className="section-label">Harga (Rp)</label>
                      <input type="number" min="0" value={newMenuPrice} onChange={e => setNewMenuPrice(e.target.value)} placeholder="20000" className="input-field no-icon" />
                    </div>
                    <div className="col-span-2">
                      <label className="section-label">URL Gambar</label>
                      <input type="url" value={newMenuImage} onChange={e => setNewMenuImage(e.target.value)} placeholder="https://..." className="input-field no-icon" />
                    </div>
                    <div>
                      <label className="section-label">Stok Awal</label>
                      <input type="number" min="0" value={newMenuStock} onChange={e => setNewMenuStock(+e.target.value)} className="input-field no-icon" />
                    </div>
                    <div className="flex items-center">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" id="newMenuSpicy" checked={newMenuSpicy} onChange={e => setNewMenuSpicy(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-indigo-600 cursor-pointer" />
                        <span className="text-sm font-semibold text-gray-700">Menu mendukung pilihan pedas</span>
                      </label>
                    </div>
                  </div>
                  <button type="button" onClick={addMenuItem} id="btn-add-menu" className="btn btn-primary">
                    <i className="fa-solid fa-plus"></i> Tambah Menu
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {menuData.length === 0 ? (
                  <div className="col-span-full admin-card"><div className="empty-state"><i className="fa-solid fa-utensils text-gray-200"></i><p>Belum ada menu.</p></div></div>
                ) : menuData.map(m => (
                  <div key={m.id} className="admin-card">
                    <div className="admin-card-header">
                      <span className="text-xs font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded">ID {m.id}</span>
                      <span className="admin-card-title ml-2 text-sm">{m.name||'—'}</span>
                    </div>
                    <div className="admin-card-body">
                      <div className="flex gap-3 mb-3">
                        <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                          <img src={m.image} alt={m.name} className="w-full h-full object-cover"
                            onError={e => { e.target.onerror=null; e.target.src="https://via.placeholder.com/300?text=No+Image"; }} />
                        </div>
                        <div className="text-sm">
                          <div className="font-bold text-indigo-600">{formatPrice(m.price)}</div>
                          <span className={`pill mt-1 ${m.stock > 5 ? 'pill-green' : m.stock > 0 ? 'pill-yellow' : 'pill-red'}`}>{m.stock} stok</span>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div>
                          <label className="section-label">Nama</label>
                          <input type="text" value={m.name} onChange={e => updateMenuField(m.id,'name',e.target.value)} className="input-field no-icon text-sm" style={{ padding: '8px 12px' }} />
                        </div>
                        <div className="form-row cols-2">
                          <div>
                            <label className="section-label">Harga</label>
                            <input type="number" min="0" value={m.price} onChange={e => updateMenuField(m.id,'price',e.target.value)} className="input-field no-icon text-sm" style={{ padding: '8px 12px' }} />
                          </div>
                          <div>
                            <label className="section-label">Stok</label>
                            <input type="number" min="0" value={m.stock} onChange={e => updateMenuField(m.id,'stock',e.target.value)} className="input-field no-icon text-sm" style={{ padding: '8px 12px' }} />
                          </div>
                        </div>
                        <div>
                          <label className="section-label">URL Foto</label>
                          <input type="url" value={m.image} onChange={e => updateMenuField(m.id,'image',e.target.value)} className="input-field no-icon text-sm" style={{ padding: '8px 12px' }} />
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={m.spicy||false} onChange={e => updateMenuField(m.id,'spicy',e.target.checked)} className="w-4 h-4 rounded border-gray-300" />
                          <span className="text-xs font-semibold text-gray-600">Menu Pedas</span>
                        </label>
                      </div>
                      <div className="mt-4 pt-3 border-t border-gray-100">
                        <button type="button" onClick={() => removeMenuItem(m.id)} className="btn btn-danger btn-sm btn-full">
                          <i className="fa-solid fa-trash"></i> Hapus Menu
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ---- REKAPITULASI ---- */}
          {adminTab === 'rekap' && (
            <>
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Rekapitulasi Pesanan</h2>
                  <p className="text-sm text-gray-500">Per gelombang dan sekolah</p>
                </div>
                {paidOrders.length > 0 && <span className="pill pill-green">{paidOrders.length} lunas</span>}
              </div>

              {paidOrders.length === 0 ? (
                <div className="admin-card"><div className="empty-state"><i className="fa-solid fa-chart-bar text-gray-200"></i><p>Belum ada transaksi lunas.</p></div></div>
              ) : (
                <>
                  <div className="admin-card mb-4">
                    <div className="admin-card-body">
                      <p className="text-sm text-gray-600">Terakhir update: <strong className="text-gray-900">{formatDateTime(new Date(Math.max(...paidOrders.map(o => new Date(o.timestamp).getTime()))))}</strong></p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.entries(groupedRekap).map(([key, items]) => (
                      <div key={key} className="admin-card">
                        <div className="admin-card-header">
                          <span className="admin-card-title"><i className="fa-solid fa-truck-ramp-box"></i>{key}</span>
                        </div>
                        <div className="admin-card-body">
                          {Object.entries(items).map(([name, qty]) => (
                            <div key={name} className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0">
                              <span className="text-sm text-gray-700">{name}</span>
                              <span className="pill pill-blue">{qty} Porsi</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {/* ---- LAPORAN ---- */}
          {adminTab === 'laporan' && (
            <>
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Laporan Keuangan</h2>
                  <p className="text-sm text-gray-500">{new Date().toLocaleDateString('id-ID', { weekday:'long', year:'numeric', month:'long', day:'numeric' })}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <div className="kpi-card green">
                  <i className="kpi-icon fa-solid fa-money-bill"></i>
                  <div className="kpi-label">Total Transaksi Lunas</div>
                  <div className="kpi-value sm">{formatPrice(totalTx)}</div>
                </div>
                <div className="kpi-card blue">
                  <i className="kpi-icon fa-solid fa-receipt"></i>
                  <div className="kpi-label">Jumlah Pesanan Berhasil</div>
                  <div className="kpi-value">{paidOrders.length}</div>
                </div>
              </div>

              <div className="admin-card">
                <div className="admin-card-body">
                  <button onClick={downloadReport} id="btn-download-report" className="btn btn-success mb-6">
                    <i className="fa-solid fa-download"></i> Unduh Laporan (TXT)
                  </button>

                  {paidOrders.length > 0 && (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-bold text-gray-900">Penghasilan Bersih Per Menu</h4>
                        <span className="text-xs text-gray-400">(Komisi Rp {commPer.toLocaleString()} / item)</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="data-table">
                          <thead>
                            <tr><th>Menu</th><th>Terjual</th><th>Bruto</th><th>Bersih</th></tr>
                          </thead>
                          <tbody>
                            {Object.entries(menuSummary).map(([name, s]) => (
                              <tr key={name}>
                                <td className="font-medium text-gray-900">{name}</td>
                                <td><span className="pill pill-blue">{s.quantity} Porsi</span></td>
                                <td className="font-semibold text-indigo-600">{formatPrice(s.gross)}</td>
                                <td className="font-semibold text-green-600">{formatPrice(s.net)}</td>
                              </tr>
                            ))}
                            <tr style={{ background: '#f9fafb', fontWeight: 700 }}>
                              <td className="font-bold text-gray-900">Total</td>
                              <td><span className="pill pill-blue font-bold">{Object.values(menuSummary).reduce((s,i) => s+i.quantity,0)} Porsi</span></td>
                              <td className="font-bold text-indigo-700">{formatPrice(Object.values(menuSummary).reduce((s,i) => s+i.gross,0))}</td>
                              <td className="font-bold text-green-700">{formatPrice(totalNet)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===== QRIS MODAL ===== */}
      {showQRISModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <button type="button" onClick={() => { stopPolling(); setShowQRISModal(false); }} className="modal-close">
              <i className="fa-solid fa-times"></i>
            </button>

            <div className="modal-icon" style={{ background: '#4f46e5' }}>
              <i className="fa-solid fa-qrcode"></i>
            </div>
            <h2 className="modal-title">Pembayaran QRIS</h2>
            <p className="modal-subtitle">Scan QR dengan aplikasi e-wallet atau m-banking</p>

            {/* Order detail */}
            <div className="mb-4 p-3 border border-gray-200 rounded-lg bg-gray-50">
              <label className="section-label">Detail Pesanan</label>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {cart.items.map(i => (
                  <div key={`${i.id}-${i.spiceLevel}`} className="flex justify-between text-xs text-gray-700">
                    <span>{i.name}{i.spiceLevel ? ` (Lv.${i.spiceLevel})` : ''} ×{i.quantity}</span>
                    <span className="font-semibold">{formatPrice(i.price * i.quantity)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-dashed border-gray-200">
                <label className="section-label">Catatan Tambahan</label>
                <textarea rows="2" value={orderNote} onChange={e => setOrderNote(e.target.value)}
                  placeholder="Contoh: tanpa daun bawang..."
                  className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white outline-none resize-none font-sans"
                  style={{ fontFamily: 'inherit' }}
                  disabled={pollingStatus === 'success' || paymentSuccessStatus} />
              </div>
            </div>

            {/* Total */}
            <div className="mb-4 p-3 border border-indigo-200 rounded-lg bg-indigo-50 text-center">
              <p className="text-xs text-gray-500 mb-1">Total Bayar</p>
              <p className="text-2xl font-extrabold text-indigo-600">{formatPrice(subtotal)}</p>
            </div>

            {/* QR */}
            <div className="qr-box mb-4">
              {loadingQRIS ? (
                <div className="text-center text-gray-400">
                  <i className="fa-solid fa-spinner fa-spin text-3xl text-indigo-400 block mb-2"></i>
                  <p className="text-xs">Menghubungi Midtrans...</p>
                </div>
              ) : qrUrl ? (
                <img src={qrUrl} alt="QR Code" className="w-full h-full object-contain p-2" />
              ) : (
                <div className="text-center text-gray-300">
                  <i className="fa-solid fa-qrcode text-5xl block mb-2"></i>
                  <p className="text-xs font-semibold">Mode Offline</p>
                </div>
              )}
            </div>

            {/* Status banners */}
            {pollingStatus === 'polling' && !paymentSuccessStatus && (
              <div className="alert alert-info">
                <i className="fa-solid fa-spinner fa-spin"></i>
                <div><strong className="block">Menunggu Pembayaran</strong><span>{pollingMessage}</span></div>
              </div>
            )}
            {pollingStatus === 'failed' && !paymentSuccessStatus && (
              <div className="alert alert-warning">
                <i className="fa-solid fa-triangle-exclamation"></i>
                <div><strong className="block">Verifikasi Gagal</strong><span>{pollingMessage}</span></div>
              </div>
            )}
            {paymentSuccessStatus && (
              <div className="alert alert-success">
                <i className="fa-solid fa-circle-check"></i>
                <div><strong className="block">Pembayaran Terverifikasi!</strong><span>Menyiapkan nota...</span></div>
              </div>
            )}

            {/* Buttons */}
            {!paymentSuccessStatus && (
              <div className="space-y-2 mt-2">
                {(pollingStatus === 'failed' || pollingStatus === 'idle') && (
                  <button onClick={simulatePayment} type="button" id="btn-konfirmasi-manual" className="btn btn-success btn-full btn-lg">
                    <i className="fa-solid fa-check-circle"></i> Konfirmasi Manual
                  </button>
                )}
                <button type="button" onClick={() => { stopPolling(); setShowQRISModal(false); }} className="btn btn-secondary btn-full">
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== RECEIPT MODAL ===== */}
      {showReceiptModal && currentReceiptOrder && (
        <div className="modal-overlay">
          <div className="modal-card">
            <button type="button" onClick={() => setShowReceiptModal(false)} className="modal-close">
              <i className="fa-solid fa-times"></i>
            </button>

            <div className="modal-icon" style={{ background: '#16a34a' }}>
              <i className="fa-solid fa-receipt"></i>
            </div>
            <h2 className="modal-title">Pemesanan Berhasil!</h2>
            <p className="modal-subtitle">Simpan nota ini sebagai bukti pembayaran</p>

            <div id="receiptContentBox" className="receipt-box">
              <div className="text-center mb-3">
                <strong className="text-base">Q-ORDER</strong>
                <p className="text-xs text-gray-500">Nota Pembelian Digital</p>
              </div>
              <hr className="receipt-divider" />
              <div className="space-y-1 text-xs text-gray-700">
                <p><strong>Order ID:</strong> <span className="font-mono text-indigo-600">{currentReceiptOrder.midtransOrderId || currentReceiptOrder.id}</span></p>
                <p><strong>Nama:</strong> {currentReceiptOrder.customerName}</p>
                <p><strong>WhatsApp:</strong> {currentReceiptOrder.whatsapp}</p>
                <p><strong>Drop Point:</strong> {currentReceiptOrder.school}</p>
                <p><strong>Gelombang:</strong> Gelombang {currentReceiptOrder.gelombang}</p>
                <p><strong>Tanggal:</strong> {formatDateTime(currentReceiptOrder.timestamp)}</p>
                {currentReceiptOrder.note && <p><strong>Catatan:</strong> <em>"{currentReceiptOrder.note}"</em></p>}
              </div>
              <hr className="receipt-divider" />
              <div className="space-y-1 text-xs text-gray-700">
                {(currentReceiptOrder.items||[]).map((i,idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{i.name}{i.spiceLevel ? ` (Lv.${i.spiceLevel})` : ''} ×{i.quantity}</span>
                    <span className="font-semibold">{formatPrice(i.price * i.quantity)}</span>
                  </div>
                ))}
              </div>
              <hr className="receipt-divider" />
              <div className="flex justify-between items-center">
                <strong className="text-sm">TOTAL BAYAR</strong>
                <strong className="text-lg text-indigo-600">{formatPrice(currentReceiptOrder.total)}</strong>
              </div>
              <div className="text-center mt-3">
                <span className="pill pill-green">✓ LUNAS · QRIS</span>
              </div>
            </div>

            <div className="space-y-2">
              <button type="button" onClick={downloadReceiptPNG} id="btn-download-nota" className="btn btn-success btn-full btn-lg">
                <i className="fa-solid fa-download"></i> Unduh Nota (PNG)
              </button>
              <button type="button" onClick={() => setShowReceiptModal(false)} className="btn btn-primary btn-full">
                <i className="fa-solid fa-check"></i> Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
