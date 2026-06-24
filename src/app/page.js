"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import html2canvas from "html2canvas";

// Default Menu Data for Seeding if Supabase is empty
const defaultMenuData = [
  { id: 1, name: 'Ayam Goreng Crispy', price: 25000, image: 'https://images.unsplash.com/photo-1599599810694-b5ac4dd37e2d?w=400&h=400&fit=crop', stock: 20, spicy: false },
  { id: 2, name: 'Mie Goreng Special', price: 18000, image: 'https://images.unsplash.com/photo-1612874742237-415221675de3?w=400&h=400&fit=crop', stock: 25, spicy: true },
  { id: 3, name: 'Burger Jumbo Cheese', price: 22000, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&h=400&fit=crop', stock: 15, spicy: false },
  { id: 4, name: 'Es Teh Manis', price: 8000, image: 'https://images.unsplash.com/photo-1556742757-7e9f5e18f1d2?w=400&h=400&fit=crop', stock: 50, spicy: false },
  { id: 5, name: 'Nasi Goreng Kampung', price: 20000, image: 'https://images.unsplash.com/photo-1596103442097-8ac26a78d92d?w=400&h=400&fit=crop', stock: 18, spicy: true },
  { id: 6, name: 'Soto Ayam Gurih', price: 16000, image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=400&fit=crop', stock: 22, spicy: true }
];

export default function Home() {
  // Global States
  const [currentUser, setCurrentUser] = useState(null);
  const [systemTime, setSystemTime] = useState({ hour: 8, minute: 30, totalMinutes: 8 * 60 + 30 });
  const [storeStatusMode, setStoreStatusMode] = useState("auto");
  const [menuData, setMenuData] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState({ items: [], selectedGelombang: 1, selectedSchool: "" });
  
  // Tab & Modal States
  const [adminTab, setAdminTab] = useState("dashboard");
  const [showQRISModal, setShowQRISModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [currentReceiptOrder, setCurrentReceiptOrder] = useState(null);
  const [orderNote, setOrderNote] = useState("");
  const [paymentSuccessStatus, setPaymentSuccessStatus] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [currentOrderIdStr, setCurrentOrderIdStr] = useState("");
  const [loadingQRIS, setLoadingQRIS] = useState(false);

  // Login Form States
  const [loginTab, setLoginTab] = useState("siswa"); // 'siswa' | 'admin'
  const [loginUsername, setLoginUsername] = useState("");
  const [loginWhatsapp, setLoginWhatsapp] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Admin New Menu Form States
  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuPrice, setNewMenuPrice] = useState("");
  const [newMenuImage, setNewMenuImage] = useState("");
  const [newMenuStock, setNewMenuStock] = useState(10);
  const [newMenuSpicy, setNewMenuSpicy] = useState(false);

  // Payment Polling State
  const [pollingStatus, setPollingStatus] = useState('idle'); // 'idle' | 'polling' | 'success' | 'failed'
  const [pollingMessage, setPollingMessage] = useState('');

  // Refs for checking changes
  const prevOrdersCountRef = useRef(-1);
  const pollingIntervalRef = useRef(null);
  const pollingAttemptsRef = useRef(0);

  // 1. Sync storeStatusMode from LocalStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("qorder_store_status_mode");
      if (stored) {
        setStoreStatusMode(stored);
      }
    } catch (e) {
      console.error("Gagal membaca localStorage:", e);
    }
  }, []);

  // 2. Clock system ticking every second
  useEffect(() => {
    const getWIBTime = () => {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta'
      });
      const parts = formatter.formatToParts(now);
      let hour = 0;
      let minute = 0;
      parts.forEach(part => {
        if (part.type === 'hour') hour = Number(part.value);
        if (part.type === 'minute') minute = Number(part.value);
      });
      return { hour, minute, totalMinutes: hour * 60 + minute };
    };

    const wib = getWIBTime();
    setSystemTime(wib);

    const interval = setInterval(() => {
      const currentWIB = getWIBTime();
      setSystemTime(currentWIB);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // 3. Fetch menus from Supabase
  const fetchMenus = async () => {
    const { data, error } = await supabase
      .from("menus")
      .select("*")
      .order("id");
    if (error) {
      console.error("Gagal menarik data menu dari Supabase:", error.message);
    } else {
      if (data.length === 0) {
        // Seed default menus
        const { error: seedError } = await supabase
          .from("menus")
          .insert(defaultMenuData);
        if (!seedError) {
          fetchMenus();
        }
      } else {
        setMenuData(data);
      }
    }
  };

  // 4. Fetch orders from Supabase (relational tables orders and order_items)
  const fetchOrders = async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("id");
    if (error) {
      console.error("Gagal menarik data pesanan dari Supabase:", error.message);
    } else {
      // Map Supabase relation format to frontend expected format
      const formatted = data.map(order => ({
        id: order.id,
        firebaseKey: order.id.toString(), // map key for deletion
        customerName: order.customer_name,
        whatsapp: order.whatsapp,
        gelombang: order.gelombang,
        school: order.school,
        note: order.note,
        total: order.total,
        status: order.status,
        delivered: order.delivered,
        paymentMethod: order.payment_method,
        midtransOrderId: order.midtrans_order_id,
        timestamp: order.timestamp,
        items: (order.order_items || []).map(item => ({
          id: item.menu_id,
          name: item.menu_name,
          price: item.price,
          quantity: item.quantity,
          spiceLevel: item.spice_level
        }))
      }));
      setOrders(formatted);
    }
  };

  // 5. Database Fetch & Real-time Subscription handlers
  useEffect(() => {
    fetchMenus();
    fetchOrders();

    // Subscribe to menu changes
    const menuChannel = supabase
      .channel("menus-db-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "menus" }, () => {
        fetchMenus();
      })
      .subscribe();

    // Subscribe to order changes
    const orderChannel = supabase
      .channel("orders-db-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        fetchOrders();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, () => {
        fetchOrders();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(menuChannel);
      supabase.removeChannel(orderChannel);
    };
  }, []);

  // 6. Detect new orders for admin notification & sound
  useEffect(() => {
    if (orders.length > 0) {
      if (prevOrdersCountRef.current !== -1 && orders.length > prevOrdersCountRef.current) {
        if (currentUser && currentUser.role === "admin") {
          const latestOrder = orders[orders.length - 1];
          showAdminNotification(latestOrder);
          playNotificationSound();
        }
      }
      prevOrdersCountRef.current = orders.length;
    } else {
      if (prevOrdersCountRef.current === -1) {
        prevOrdersCountRef.current = 0;
      }
    }
  }, [orders, currentUser]);

  // 7. Handle automatic cut-off gelombang switching
  useEffect(() => {
    const currentMinutes = systemTime.totalMinutes;
    const cutoffI = 9 * 60; // 09:00 WIB
    const cutoffII = 11 * 60; // 11:00 WIB

    if (storeStatusMode !== "open" && currentMinutes >= cutoffI && currentMinutes < cutoffII && cart.selectedGelombang === 1) {
      setCart(prev => ({ ...prev, selectedGelombang: 2 }));
    }
  }, [systemTime, storeStatusMode, cart.selectedGelombang]);

  // Utility: Format Currency to IDR Rupiah
  const formatPrice = (price) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(price);
  };

  // Utility: Format time in HH:MM
  const formatTime = (totalMinutes) => {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  };

  // Utility: Format Date & Time locally
  const formatDateTime = (dateStr) => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta'
      }).format(new Date(dateStr));
    } catch (e) {
      return new Date(dateStr).toLocaleString('id-ID');
    }
  };

  // Sound Beep System
  const playNotificationSound = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      
      // Beep 1
      let osc1 = audioCtx.createOscillator();
      let gain1 = audioCtx.createGain();
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      gain1.gain.setValueAtTime(0.08, audioCtx.currentTime);
      osc1.start();
      osc1.stop(audioCtx.currentTime + 0.15);
      
      // Beep 2
      setTimeout(() => {
        let osc2 = audioCtx.createOscillator();
        let gain2 = audioCtx.createGain();
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(880.00, audioCtx.currentTime); // A5
        gain2.gain.setValueAtTime(0.08, audioCtx.currentTime);
        osc2.start();
        osc2.stop(audioCtx.currentTime + 0.25);
      }, 150);
    } catch (e) {
      console.error("Gagal memainkan suara notifikasi:", e);
    }
  };

  // Notification Toast for Admin
  const showAdminNotification = (order) => {
    const toast = document.createElement('div');
    toast.className = 'fixed bottom-5 right-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-4 rounded-2xl shadow-2xl z-50 flex items-center gap-3 border border-blue-400 page-transition';
    toast.style.minWidth = '320px';
    toast.innerHTML = `
        <div class="bg-white text-blue-600 p-2.5 rounded-xl flex items-center justify-center">
            <i class="fa-solid fa-bell text-xl animate-bounce"></i>
        </div>
        <div class="flex-grow">
            <p class="font-bold text-sm">Pesanan Baru Masuk! 🍕</p>
            <p class="text-xs text-blue-100">${order.customerName} (${order.school})</p>
            <p class="text-xs font-bold mt-1 text-yellow-300">Total: ${formatPrice(order.total)}</p>
        </div>
        <button class="text-white hover:text-gray-200 ml-2 focus:outline-none close-btn">
            <i class="fa-solid fa-times text-sm"></i>
        </button>
    `;
    document.body.appendChild(toast);
    
    const closeBtn = toast.querySelector('.close-btn');
    if (closeBtn) closeBtn.onclick = () => toast.remove();

    setTimeout(() => {
      if (toast.parentElement) {
        toast.classList.add('cart-item-fade');
        setTimeout(() => toast.remove(), 300);
      }
    }, 10000);
  };

  // Calculate store status
  const currentMinutes = systemTime.totalMinutes;
  const openMinutes = 5 * 60; // 05:00
  const cutoffI = 9 * 60; // 09:00 (cutoff gelombang I)
  const cutoffII = 11 * 60; // 11:00 (cutoff gelombang II)
  const closeMinutes = 12 * 60; // 12:00 (tutup)

  let isStoreOpen = false;
  let statusText = 'TUTUP';
  let statusClass = 'status-closed';

  if (storeStatusMode === 'open') {
    isStoreOpen = true;
    statusText = 'BUKA (MANUAL)';
    statusClass = 'status-open';
  } else if (storeStatusMode === 'closed') {
    isStoreOpen = false;
    statusText = 'TUTUP (MANUAL)';
    statusClass = 'status-closed';
  } else {
    if (currentMinutes >= openMinutes && currentMinutes < closeMinutes) {
      isStoreOpen = true;
      statusText = 'BUKA';
      statusClass = 'status-open';
    }
  }

  const isGelombang1Disabled = storeStatusMode === 'closed' || (storeStatusMode !== 'open' && currentMinutes >= cutoffI);
  const isGelombang2Disabled = storeStatusMode === 'closed' || (storeStatusMode !== 'open' && currentMinutes >= cutoffII);

  // Store mode controller helper
  const handleStoreStatusModeChange = (mode) => {
    setStoreStatusMode(mode);
    try {
      localStorage.setItem("qorder_store_status_mode", mode);
    } catch (e) {
      console.error(e);
    }
  };

  // Authentication logic
  const handleLoginSiswa = (e) => {
    e.preventDefault();
    if (!loginUsername.trim()) {
      alert("Nama pengguna harus diisi.");
      return;
    }
    if (!loginWhatsapp.trim() || !/^\+?\d{8,15}$/.test(loginWhatsapp.replace(/\s+/g, ""))) {
      alert("Masukkan nomor WhatsApp yang valid (contoh: 08123456789).");
      return;
    }
    setCurrentUser({
      id: Date.now(),
      name: loginUsername.trim(),
      whatsapp: loginWhatsapp.trim(),
      role: "siswa"
    });
  };

  const handleLoginAdmin = (e) => {
    e.preventDefault();
    if (adminUsername.trim() === "sahriel" && adminPassword === "1922") {
      setCurrentUser({
        id: 999,
        name: "Admin UMKM",
        username: "sahriel",
        role: "admin"
      });
      setAdminTab("dashboard");
    } else {
      alert("Username atau password salah! Gunakan: sahriel / 1922");
    }
  };

  const handleLogout = () => {
    if (confirm("Yakin ingin keluar dari sistem?")) {
      setCurrentUser(null);
      setCart({ items: [], selectedGelombang: 1, selectedSchool: "" });
    }
  };

  // Cart logic
  const addToCart = (menuId, spiceLevel = null) => {
    const menu = menuData.find(m => m.id === menuId);
    if (!menu || menu.stock === 0) {
      alert("Menu tidak tersedia atau stok habis!");
      return;
    }

    const level = spiceLevel ? String(spiceLevel) : null;
    const existingIndex = cart.items.findIndex(item => item.id === menuId && item.spiceLevel === level);

    const updatedItems = [...cart.items];
    if (existingIndex !== -1) {
      updatedItems[existingIndex].quantity += 1;
    } else {
      updatedItems.push({
        id: menuId,
        name: menu.name,
        price: menu.price,
        quantity: 1,
        spiceLevel: level
      });
    }

    // Reactively reduce stock locally for current session
    const updatedMenuData = menuData.map(m => {
      if (m.id === menuId) return { ...m, stock: m.stock - 1 };
      return m;
    });
    setMenuData(updatedMenuData);

    setCart(prev => ({
      ...prev,
      items: updatedItems
    }));
  };

  const decreaseCartItem = (menuId, spiceLevel = null) => {
    const level = spiceLevel ? String(spiceLevel) : null;
    const existingIndex = cart.items.findIndex(item => item.id === menuId && item.spiceLevel === level);
    if (existingIndex === -1) return;

    const updatedItems = [...cart.items];
    const item = updatedItems[existingIndex];

    if (item.quantity > 1) {
      item.quantity -= 1;
    } else {
      updatedItems.splice(existingIndex, 1);
    }

    // Refund stock locally
    const updatedMenuData = menuData.map(m => {
      if (m.id === menuId) return { ...m, stock: m.stock + 1 };
      return m;
    });
    setMenuData(updatedMenuData);

    setCart(prev => ({
      ...prev,
      items: updatedItems
    }));
  };

  const removeFromCart = (menuId, spiceLevel = null) => {
    const level = spiceLevel ? String(spiceLevel) : null;
    const existingIndex = cart.items.findIndex(item => item.id === menuId && item.spiceLevel === level);
    if (existingIndex === -1) return;

    const item = cart.items[existingIndex];
    const qty = item.quantity;

    const updatedItems = cart.items.filter((_, idx) => idx !== existingIndex);

    // Refund stock locally
    const updatedMenuData = menuData.map(m => {
      if (m.id === menuId) return { ...m, stock: m.stock + qty };
      return m;
    });
    setMenuData(updatedMenuData);

    setCart(prev => ({
      ...prev,
      items: updatedItems
    }));
  };

  const subtotalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  // Payment handlers

  // Stop polling interval helper
  const stopPolling = () => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    pollingAttemptsRef.current = 0;
  };

  // Start auto-polling Midtrans status every 3 seconds (max 40 attempts = 2 menit)
  const startPaymentPolling = (orderIdStr, orderNoteValue) => {
    stopPolling();
    pollingAttemptsRef.current = 0;
    setPollingStatus('polling');
    setPollingMessage('Menunggu konfirmasi pembayaran dari Midtrans...');

    pollingIntervalRef.current = setInterval(async () => {
      pollingAttemptsRef.current += 1;

      // Timeout after 40 attempts (2 menit)
      if (pollingAttemptsRef.current > 40) {
        stopPolling();
        setPollingStatus('failed');
        setPollingMessage('Waktu habis. Klik konfirmasi manual jika sudah bayar.');
        return;
      }

      try {
        const res = await fetch(`/api/status?orderId=${encodeURIComponent(orderIdStr)}`);
        const data = await res.json();

        // Midtrans transaction_status yang berarti lunas
        const successStatuses = ['settlement', 'capture'];
        const pendingStatuses = ['pending', 'authorize'];
        const failStatuses = ['deny', 'cancel', 'expire', 'failure'];

        if (successStatuses.includes(data.transaction_status)) {
          stopPolling();
          setPollingStatus('success');
          setPollingMessage('Pembayaran terdeteksi! Memproses pesanan...');
          // Auto trigger save order to Supabase
          handleConfirmPaymentAfterPoll(orderIdStr, orderNoteValue);
        } else if (failStatuses.includes(data.transaction_status)) {
          stopPolling();
          setPollingStatus('failed');
          setPollingMessage(`Pembayaran gagal/ditolak (${data.transaction_status}). Silakan coba lagi.`);
        } else if (pendingStatuses.includes(data.transaction_status)) {
          setPollingMessage(`Menunggu pembayaran... (${pollingAttemptsRef.current}/${40})`);
        }
      } catch (err) {
        console.error('Polling error:', err.message);
      }
    }, 3000);
  };

  const handleOpenQRISModal = () => {
    if (cart.items.length === 0) {
      alert("Keranjang masih kosong!");
      return;
    }
    if (!cart.selectedSchool) {
      alert("Pilih sekolah asal terlebih dahulu!");
      return;
    }

    setOrderNote("");
    setPaymentSuccessStatus(false);
    setQrUrl("");
    setCurrentOrderIdStr("");
    setPollingStatus('idle');
    setPollingMessage('');
    setShowQRISModal(true);

    // Fetch the QRIS data from API route handler in background
    setLoadingQRIS(true);
    const nextOrderId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
    
    fetch('/api/charge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        orderId: nextOrderId,
        total: subtotalPrice,
        customerName: currentUser.name,
        whatsapp: currentUser.whatsapp || '-',
        items: cart.items
      })
    })
    .then(res => {
      if (!res.ok) {
        throw new Error("HTTP error " + res.status);
      }
      return res.json();
    })
    .then(data => {
      setLoadingQRIS(false);
      if (data.qr_url) {
        setQrUrl(data.qr_url);
        setCurrentOrderIdStr(data.order_id);
        // Mulai auto-polling setelah QR berhasil didapat
        // orderNote belum bisa diakses dari closure ini, pakai ref agar up-to-date
        startPaymentPolling(data.order_id, orderNote);
      } else {
        // Jika QR gagal didapat (mis. server key belum dikonfigurasi), aktifkan mode manual
        setPollingStatus('failed');
        setPollingMessage(data.error || 'Gagal mendapatkan QR. Gunakan konfirmasi manual.');
      }
    })
    .catch(err => {
      setLoadingQRIS(false);
      setPollingStatus('failed');
      setPollingMessage('Gagal menghubungi Midtrans. Gunakan konfirmasi manual.');
      console.error("Gagal menghubungi API charge Midtrans:", err);
    });
  };

  // Dipanggil setelah polling sukses ATAU konfirmasi manual
  const handleConfirmPaymentAfterPoll = async (orderIdStr, noteValue) => {
    const finalOrderIdStr = orderIdStr || currentOrderIdStr || `QORDER-manual-${Math.round(Date.now() / 1000)}`;
    const finalNote = noteValue !== undefined ? noteValue : orderNote;

    try {
      // 1. Insert order to Supabase orders table
      const { data: insertedOrder, error: orderError } = await supabase
        .from("orders")
        .insert([{
          customer_name: currentUser.name,
          whatsapp: currentUser.whatsapp || '-',
          gelombang: cart.selectedGelombang,
          school: cart.selectedSchool,
          note: finalNote,
          total: subtotalPrice,
          status: 'LUNAS',
          delivered: false,
          payment_method: 'QRIS',
          midtrans_order_id: finalOrderIdStr
        }])
        .select()
        .single();

      if (orderError) throw orderError;

      // 2. Insert items to Supabase order_items table
      const itemsToInsert = cart.items.map(item => ({
        order_id: insertedOrder.id,
        menu_id: item.id,
        menu_name: item.name,
        price: item.price,
        quantity: item.quantity,
        spice_level: item.spiceLevel
      }));

      const { error: itemsError } = await supabase
        .from("order_items")
        .insert(itemsToInsert);

      if (itemsError) throw itemsError;

      // 3. Update stock in Supabase table menus
      for (const item of cart.items) {
        const dbMenu = menuData.find(m => m.id === item.id);
        if (dbMenu) {
          const { error: stockError } = await supabase
            .from("menus")
            .update({ stock: dbMenu.stock })
            .eq("id", item.id);
          if (stockError) console.error("Gagal update stok menu:", stockError.message);
        }
      }

      const receiptOrder = {
        id: insertedOrder.id,
        customerName: currentUser.name,
        whatsapp: currentUser.whatsapp || '-',
        items: [...cart.items],
        gelombang: cart.selectedGelombang,
        school: cart.selectedSchool,
        note: finalNote,
        total: subtotalPrice,
        status: 'LUNAS',
        delivered: false,
        timestamp: new Date().toISOString(),
        paymentMethod: 'QRIS',
        midtransOrderId: finalOrderIdStr
      };

      setPaymentSuccessStatus(true);
      setCurrentReceiptOrder(receiptOrder);
      fetchOrders();

      setTimeout(() => {
        stopPolling();
        setShowQRISModal(false);
        setCart({ items: [], selectedGelombang: 1, selectedSchool: "" });
        setShowReceiptModal(true);
      }, 1500);

    } catch (err) {
      alert("Gagal memproses pesanan ke database Supabase: " + err.message);
      setPaymentSuccessStatus(false);
    }
  };

  // Konfirmasi manual (fallback jika polling timeout atau QRIS tidak tersedia)
  const simulateQRISPayment = () => {
    stopPolling();
    const finalOrderIdStr = currentOrderIdStr || `QORDER-manual-${Math.round(Date.now() / 1000)}`;
    handleConfirmPaymentAfterPoll(finalOrderIdStr, orderNote);
  };

  // Receipt capture PNG download handler
  const downloadReceiptPNG = async () => {
    const receiptBox = document.getElementById('receiptContentBox');
    if (!receiptBox) {
      alert('Konten nota tidak ditemukan.');
      return;
    }

    try {
      const canvas = await html2canvas(receiptBox, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      canvas.toBlob((blob) => {
        if (!blob) {
          alert('Gagal membuat gambar nota.');
          return;
        }
        const a = document.createElement('a');
        const url = URL.createObjectURL(blob);
        a.href = url;
        a.download = `nota-qorder-${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        alert('Nota berhasil diunduh!');
      }, 'image/png');
    } catch (e) {
      alert('Gagal mengonversi nota ke PNG: ' + e.message);
    }
  };

  // Admin: CRUD stock management
  const addMenuItem = async () => {
    if (!newMenuName.trim()) {
      alert("Nama menu harus diisi.");
      return;
    }

    const price = Number(newMenuPrice) || 0;
    const image = newMenuImage.trim() || 'https://via.placeholder.com/400x400?text=No+Image';
    const stock = Math.max(0, Number(newMenuStock) || 0);

    const { error } = await supabase
      .from("menus")
      .insert([{
        name: newMenuName.trim(),
        price,
        image,
        stock,
        spicy: newMenuSpicy
      }]);

    if (error) {
      alert("Gagal menambahkan menu ke Supabase: " + error.message);
    } else {
      setNewMenuName("");
      setNewMenuPrice("");
      setNewMenuImage("");
      setNewMenuStock(10);
      setNewMenuSpicy(false);
      alert("Menu baru berhasil ditambahkan.");
      fetchMenus();
    }
  };

  const handleUpdateMenuField = async (menuId, field, value) => {
    let finalValue = value;
    if (field === 'price' || field === 'stock') {
      finalValue = Math.max(0, Number(value) || 0);
    } else if (field === 'spicy') {
      finalValue = Boolean(value);
    } else {
      finalValue = String(value);
    }

    const { error } = await supabase
      .from("menus")
      .update({ [field]: finalValue })
      .eq("id", menuId);

    if (error) {
      console.error("Gagal update menu:", error.message);
    } else {
      fetchMenus();
    }
  };

  const removeMenuItem = async (menuId) => {
    if (!confirm("Hapus menu ini dari katalog?")) return;
    const { error } = await supabase
      .from("menus")
      .delete()
      .eq("id", menuId);

    if (error) {
      alert("Gagal menghapus menu: " + error.message);
    } else {
      fetchMenus();
    }
  };

  const handleDeleteOrder = async (firebaseKey) => {
    if (!firebaseKey) return;
    if (confirm("Apakah Anda yakin ingin menghapus pesanan ini secara permanen?")) {
      const { error } = await supabase
        .from("orders")
        .delete()
        .eq("id", Number(firebaseKey));

      if (error) {
        alert("Gagal menghapus pesanan dari Supabase: " + error.message);
      } else {
        alert("Pesanan berhasil dihapus.");
        fetchOrders();
      }
    }
  };

  const handleToggleDeliveryStatus = async (orderId, currentStatus, firebaseKey) => {
    if (!firebaseKey) return;
    const { error } = await supabase
      .from("orders")
      .update({ delivered: !currentStatus })
      .eq("id", Number(firebaseKey));

    if (error) {
      console.error("Gagal mengubah status pengantaran:", error.message);
    } else {
      fetchOrders();
    }
  };

  // Admin Laporan Keuangan
  const paidOrders = orders.filter(o => o.status === 'LUNAS');
  const totalTransactions = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const commissionPerItem = 4000;

  const menuSummary = paidOrders.reduce((summary, order) => {
    (order.items || []).forEach(item => {
      if (!summary[item.name]) {
        summary[item.name] = { quantity: 0, gross: 0, net: 0 };
      }
      summary[item.name].quantity += item.quantity;
      summary[item.name].gross += item.price * item.quantity;
      summary[item.name].net += commissionPerItem * item.quantity;
    });
    return summary;
  }, {});

  const totalNetIncome = Object.values(menuSummary).reduce((sum, item) => sum + item.net, 0);

  const downloadFinancialReport = () => {
    let report = `LAPORAN KEUANGAN HARIAN - Q-ORDER\n`;
    report += `Tanggal: ${new Date().toLocaleDateString('id-ID')}\n`;
    report += `Jam: ${formatTime(systemTime.totalMinutes)} WIB\n\n`;
    report += `========================================\n`;
    report += `RINGKASAN TRANSAKSI\n`;
    report += `========================================\n`;
    report += `Total Pesanan (Lunas): ${paidOrders.length}\n`;
    report += `Total Pendapatan: ${formatPrice(totalTransactions)}\n`;
    report += `Total Penghasilan Bersih (Komisi 4000/item): ${formatPrice(totalNetIncome)}\n`;
    report += `Status: Semua transaksi VERIFIED & LUNAS\n\n`;

    report += `========================================\n`;
    report += `PENGHASILAN BERSIH PER MENU\n`;
    report += `========================================\n`;
    Object.entries(menuSummary).forEach(([name, summary]) => {
      report += `  - ${name}: Terjual ${summary.quantity}, Bruto ${formatPrice(summary.gross)}, Bersih ${formatPrice(summary.net)}\n`;
    });
    report += `\n`;

    report += `========================================\n`;
    report += `DETAIL PESANAN\n`;
    report += `========================================\n`;

    paidOrders.forEach((order) => {
      report += `\n[Pesanan #${order.id}]\n`;
      report += `Pemesan: ${order.customerName}\n`;
      report += `Sekolah: ${order.school}\n`;
      report += `Gelombang: ${order.gelombang}\n`;
      report += `Items:\n`;
      (order.items || []).forEach(item => {
        report += `  - ${item.name} x${item.quantity} = ${formatPrice(item.price * item.quantity)}\n`;
      });
      report += `Total: ${formatPrice(order.total)}\n`;
    });

    report += `\n========================================\n`;
    report += `TOTAL OMZET HARIAN: ${formatPrice(totalTransactions)}\n`;
    report += `========================================\n`;

    // Download text block
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(report));
    element.setAttribute('download', `Q-Order-Laporan-${Date.now()}.txt`);
    document.body.appendChild(element);
    element.click();
    element.remove();
    alert('Laporan berhasil diunduh!');
  };

  // Grouped Rekapitulasi orders per Gelombang & School
  const groupedRekap = {};
  paidOrders.forEach(order => {
    const key = `Gelombang ${order.gelombang} - ${order.school}`;
    if (!groupedRekap[key]) {
      groupedRekap[key] = {};
    }

    (order.items || []).forEach(item => {
      const menuName = item.name;
      if (!groupedRekap[key][menuName]) {
        groupedRekap[key][menuName] = 0;
      }
      groupedRekap[key][menuName] += item.quantity;
    });
  });

  return (
    <>
      {/* ========== NAVBAR ========== */}
      <nav className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 text-white shadow-lg sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            {/* Logo & Brand */}
            <div className="flex items-center space-x-3">
              <div className="bg-white text-blue-600 p-2.5 rounded-xl font-bold shadow-lg">
                <i className="fa-solid fa-utensils text-xl"></i>
              </div>
              <div>
                <span className="font-bold text-xl block leading-tight">Q-Order</span>
                <span className="text-xs text-blue-200 font-medium hidden sm:inline">Sistem Pemesanan Terjadwal</span>
              </div>
            </div>

            {/* System Clock Indicator */}
            <div className="flex items-center space-x-3 bg-blue-900 bg-opacity-35 px-4 py-2 rounded-full border border-blue-400">
              <i className="fa-regular fa-clock text-amber-300 text-lg"></i>
              <span className="font-medium text-sm hidden md:inline">Jam Sistem:</span>
              <span className="font-bold text-sm">{formatTime(systemTime.totalMinutes)} WIB</span>
            </div>

            {/* Status Indikator */}
            <div className="hidden sm:flex items-center space-x-3">
              <div className="text-right">
                <span className="block text-xs text-blue-200">Status Toko</span>
                <span className={`status-badge ${statusClass}`}>{statusText}</span>
              </div>
            </div>

            {/* User Info & Logout */}
            <div className="flex items-center space-x-4">
              {currentUser && (
                <>
                  <div className="flex items-center space-x-2 bg-white bg-opacity-10 px-3 py-1.5 rounded-lg">
                    <i className="fa-solid fa-user-circle text-lg"></i>
                    <div>
                      <span className="font-semibold text-sm block leading-tight">{currentUser.name}</span>
                      <span className="text-[10px] text-blue-200 block uppercase font-bold">{currentUser.role}</span>
                    </div>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="bg-red-500 hover:bg-red-600 text-white text-sm px-4 py-2 rounded-lg font-medium shadow-md transition transform hover:scale-105 active:scale-95"
                  >
                    <i className="fa-solid fa-sign-out-alt mr-1"></i> Keluar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* ========== LOGIN PAGE ========== */}
        {!currentUser && (
          <section className="page-transition min-h-[calc(100vh-120px)] flex items-center justify-center py-8">
            <div className="bg-white rounded-3xl shadow-2xl border border-gray-200 max-w-md w-full p-8">
              {/* Header */}
              <div className="text-center mb-8">
                <div className="bg-gradient-to-br from-blue-600 to-indigo-600 text-white p-4 rounded-2xl w-16 h-16 flex items-center justify-center mx-auto mb-4">
                  <i className="fa-solid fa-utensils text-3xl"></i>
                </div>
                <h1 className="text-3xl font-bold text-gray-900">Q-Order</h1>
                <p className="text-gray-500 text-sm mt-2">Pemesanan Makanan Terjadwal Terpercaya</p>
              </div>

              {/* Tab Selection */}
              <div className="flex bg-gray-100 p-1.5 rounded-xl mb-8">
                <button
                  onClick={() => setLoginTab("siswa")}
                  className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all duration-200 border-2 border-transparent ${
                    loginTab === "siswa"
                      ? "bg-white text-blue-600 shadow-sm border-blue-600"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <i className="fa-solid fa-user-graduate mr-2"></i> Siswa
                </button>
                <button
                  onClick={() => setLoginTab("admin")}
                  className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all duration-200 border-2 border-transparent ${
                    loginTab === "admin"
                      ? "bg-white text-orange-600 shadow-sm border-orange-600"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <i className="fa-solid fa-user-tie mr-2"></i> Admin/UMKM
                </button>
              </div>

              {/* Login Form Siswa */}
              {loginTab === "siswa" ? (
                <form onSubmit={handleLoginSiswa} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Username</label>
                    <div className="relative">
                      <i className="fa-solid fa-user absolute left-4 top-3.5 text-gray-400"></i>
                      <input
                        type="text"
                        required
                        value={loginUsername}
                        onChange={(e) => setLoginUsername(e.target.value)}
                        placeholder="Nama panggilan atau username"
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Nomor WhatsApp</label>
                    <div className="relative">
                      <i className="fa-solid fa-phone absolute left-4 top-3.5 text-gray-400"></i>
                      <input
                        type="tel"
                        required
                        value={loginWhatsapp}
                        onChange={(e) => setLoginWhatsapp(e.target.value)}
                        placeholder="0812xxxxxxx"
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg hover:shadow-xl transition transform hover:scale-105 active:scale-95"
                  >
                    <i className="fa-solid fa-sign-in-alt mr-2"></i> Masuk Sebagai Siswa
                  </button>
                </form>
              ) : (
                /* Login Form Admin */
                <form onSubmit={handleLoginAdmin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Username Admin</label>
                    <div className="relative">
                      <i className="fa-solid fa-user-tie absolute left-4 top-3.5 text-gray-400"></i>
                      <input
                        type="text"
                        required
                        value={adminUsername}
                        onChange={(e) => setAdminUsername(e.target.value)}
                        placeholder="sahriel"
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Kata Sandi</label>
                    <div className="relative">
                      <i className="fa-solid fa-lock absolute left-4 top-3.5 text-gray-400"></i>
                      <input
                        type={showAdminPassword ? "text" : "password"}
                        required
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="••••••"
                        className="w-full pl-10 pr-12 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute right-3 top-3.5 text-gray-500 hover:text-gray-700"
                      >
                        <i className={`fa-solid ${showAdminPassword ? "fa-eye-slash" : "fa-eye"}`}></i>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-700 hover:to-red-700 text-white font-bold py-3 rounded-xl shadow-lg hover:shadow-xl transition transform hover:scale-105 active:scale-95"
                  >
                    <i className="fa-solid fa-sign-in-alt mr-2"></i> Masuk Sebagai Admin
                  </button>
                </form>
              )}

              {/* Demo Credentials */}
              <div className="mt-6 pt-6 border-t border-gray-200 text-center text-xs text-gray-500">
                <p className="font-semibold mb-2">Akun Demo:</p>
                <p><strong>Siswa:</strong> Bebas masukkan username + WhatsApp</p>
                <p><strong>Admin:</strong> sahriel / 1922</p>
              </div>
            </div>
          </section>
        )}

        {/* ========== STUDENT PAGE ========== */}
        {currentUser && currentUser.role === "siswa" && (
          <section className="page-transition">
            {/* System Clock Info (Mobile) */}
            <div className="md:hidden bg-gradient-to-r from-amber-50 to-orange-50 border-l-4 border-amber-500 p-3 rounded mb-6">
              <p className="text-xs text-amber-900">
                <i className="fa-solid fa-info-circle mr-2"></i>
                <strong>Waktu Pemesanan:</strong> {formatTime(systemTime.totalMinutes)} WIB
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Katalog Menu */}
              <div className="lg:col-span-2">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-2 font-sans">Katalog Menu</h2>
                  <p className="text-gray-600">Pilih makanan yang ingin Anda pesan secara terjadwal</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {menuData.map(menu => {
                    const isOutOfStock = menu.stock === 0;
                    return (
                      <div
                        key={menu.id}
                        className={`menu-card bg-white rounded-2xl shadow-md overflow-hidden border border-gray-200 ${
                          isOutOfStock ? "menu-card-disabled" : ""
                        }`}
                      >
                        <div className="relative overflow-hidden bg-gray-200 h-40">
                          <img
                            src={menu.image}
                            alt={menu.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = "https://via.placeholder.com/400x400?text=No+Image";
                            }}
                          />
                          <div className="absolute top-3 right-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-3 py-1 rounded-full text-xs font-bold">
                            {menu.stock > 0 ? `Stok: ${menu.stock}` : "Stok Habis"}
                          </div>
                        </div>

                        <div className="p-4">
                          <h3 className="font-bold text-gray-900 text-sm mb-2">{menu.name}</h3>
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-lg font-bold text-blue-600">{formatPrice(menu.price)}</span>
                          </div>

                          {menu.spicy && (
                            <div className="mb-3">
                              <label className="text-xs font-semibold text-gray-600">Kepedasan</label>
                              <select
                                id={`spice-select-${menu.id}`}
                                className="w-full mt-1 px-2 py-1 border border-gray-300 rounded text-sm bg-white"
                                defaultValue="1"
                              >
                                <option value="1">Level 1</option>
                                <option value="2">Level 2</option>
                                <option value="3">Level 3</option>
                                <option value="4">Level 4</option>
                                <option value="5">Level 5</option>
                              </select>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={isOutOfStock}
                            onClick={() => {
                              const selectEl = document.getElementById(`spice-select-${menu.id}`);
                              addToCart(menu.id, selectEl ? selectEl.value : null);
                            }}
                            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-2 rounded-lg transition transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <i className="fa-solid fa-cart-plus mr-1"></i>
                            {isOutOfStock ? "Stok Habis" : "Tambah ke Keranjang"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Keranjang Belanja */}
              <div className="lg:col-span-1">
                <div className="bg-white rounded-2xl shadow-lg border border-gray-200 sticky top-24 z-30">
                  {/* Header Keranjang */}
                  <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-5 rounded-t-2xl">
                    <h3 className="font-bold text-lg flex items-center">
                      <i className="fa-solid fa-shopping-cart mr-2"></i>
                      Keranjang Belanja
                    </h3>
                    <p className="text-sm text-blue-100 mt-1">
                      Total Item: <span className="font-bold">{cart.items.reduce((sum, item) => sum + item.quantity, 0)}</span>
                    </p>
                  </div>

                  {/* Pilihan Gelombang */}
                  <div className="p-5 border-b border-gray-200">
                    <label className="block text-sm font-bold text-gray-700 mb-3">Pilih Gelombang Pengiriman</label>
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={isGelombang1Disabled}
                        onClick={() => setCart(prev => ({ ...prev, selectedGelombang: 1 }))}
                        className={`w-full text-center gelombang-badge ${
                          cart.selectedGelombang === 1 ? "active" : "inactive"
                        } ${isGelombang1Disabled ? "disabled" : ""}`}
                      >
                        <i className="fa-solid fa-clock mr-2"></i> Gelombang I - 10.00 WIB (Cut-off: 09.00)
                      </button>
                      <button
                        type="button"
                        disabled={isGelombang2Disabled}
                        onClick={() => setCart(prev => ({ ...prev, selectedGelombang: 2 }))}
                        className={`w-full text-center gelombang-badge ${
                          cart.selectedGelombang === 2 ? "active" : "inactive"
                        } ${isGelombang2Disabled ? "disabled" : ""}`}
                      >
                        <i className="fa-solid fa-clock mr-2"></i> Gelombang II - 12.00 WIB (Cut-off: 11.00)
                      </button>
                    </div>
                  </div>

                  {/* Pilihan Sekolah */}
                  <div className="p-5 border-b border-gray-200">
                    <label className="block text-sm font-bold text-gray-700 mb-3">Sekolah Asal (Drop Point)</label>
                    <select
                      value={cart.selectedSchool}
                      onChange={(e) => setCart(prev => ({ ...prev, selectedSchool: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                    >
                      <option value="">-- Pilih Sekolah --</option>
                      <option value="SMP 1 BANGKALAN">SMP 1 BANGKALAN (Pos Satpam)</option>
                      <option value="SMP 2 BANGKALAN">SMP 2 BANGKALAN (Pos Satpam)</option>
                      <option value="SMA 1 BANGKALAN">SMA 1 BANGKALAN (Pos Satpam)</option>
                      <option value="SMA 2 BANGKALAN">SMA 2 BANGBATAN (Pos Satpam)</option>
                    </select>
                  </div>

                  {/* Items Keranjang */}
                  <div className="p-5 max-h-80 overflow-y-auto border-b border-gray-200">
                    {cart.items.length === 0 ? (
                      <div className="text-center text-gray-500 py-8">
                        <i className="fa-solid fa-inbox text-3xl text-gray-300 mb-3 block"></i>
                        Keranjang kosong. Mulai tambahkan menu.
                      </div>
                    ) : (
                      cart.items.map(item => (
                        <div
                          key={`${item.id}-${item.spiceLevel}`}
                          className="flex items-center justify-between py-3 px-3 bg-gray-50 rounded-lg mb-2 border border-gray-200"
                        >
                          <div className="flex-1">
                            <p className="font-semibold text-gray-900 text-sm">
                              {item.name}
                              {item.spiceLevel ? ` (Level ${item.spiceLevel})` : ""}
                            </p>
                            <p className="text-xs text-gray-600">{formatPrice(item.price)}</p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => decreaseCartItem(item.id, item.spiceLevel)}
                              className="bg-gray-300 hover:bg-gray-400 text-gray-800 px-2 py-1 rounded text-xs font-bold"
                            >
                              −
                            </button>
                            <span className="text-sm font-bold text-gray-900 w-6 text-center">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => addToCart(item.id, item.spiceLevel)}
                              className="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded text-xs font-bold"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.id, item.spiceLevel)}
                              className="bg-red-500 hover:bg-red-600 text-white px-2 py-1.5 rounded text-xs ml-2"
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Ringkasan Harga */}
                  <div className="p-5 bg-gray-50 rounded-b-2xl">
                    <div className="space-y-3 mb-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Subtotal:</span>
                        <span className="font-semibold text-gray-900">{formatPrice(subtotalPrice)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Ongkos Kirim:</span>
                        <span className="font-semibold text-green-600">Gratis</span>
                      </div>
                      <div className="border-t border-gray-300 pt-3 flex justify-between">
                        <span className="font-bold text-gray-900">Total Bayar:</span>
                        <span className="font-bold text-xl text-blue-600">{formatPrice(subtotalPrice)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!isStoreOpen || cart.items.length === 0}
                      onClick={handleOpenQRISModal}
                      className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-bold py-3 rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fa-solid fa-qrcode mr-2"></i>
                      {!isStoreOpen ? "Pemesanan Ditutup" : "Bayar Via QRIS"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ========== ADMIN PAGE ========== */}
        {currentUser && currentUser.role === "admin" && (
          <section className="page-transition">
            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-2 mb-6 bg-white p-4 rounded-xl shadow border border-gray-200">
              <button
                onClick={() => setAdminTab("dashboard")}
                className={`px-4 py-2 font-semibold rounded-lg transition ${
                  adminTab === "dashboard" ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <i className="fa-solid fa-chart-line mr-2"></i> Dashboard
              </button>
              <button
                onClick={() => setAdminTab("stock")}
                className={`px-4 py-2 font-semibold rounded-lg transition ${
                  adminTab === "stock" ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <i className="fa-solid fa-warehouse mr-2"></i> Kelola Stok
              </button>
              <button
                onClick={() => setAdminTab("rekap")}
                className={`px-4 py-2 font-semibold rounded-lg transition ${
                  adminTab === "rekap" ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <i className="fa-solid fa-list mr-2"></i> Rekapitulasi
              </button>
              <button
                onClick={() => setAdminTab("laporan")}
                className={`px-4 py-2 font-semibold rounded-lg transition ${
                  adminTab === "laporan" ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <i className="fa-solid fa-file-excel mr-2"></i> Laporan Keuangan
              </button>
            </div>

            {/* Dashboard Tab */}
            {adminTab === "dashboard" && (
              <div className="space-y-6">
                {/* KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl shadow p-5 border-l-4 border-blue-500 border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-600 font-semibold uppercase">Total Pesanan</p>
                        <p className="text-3xl font-bold text-gray-900 mt-1">{orders.length}</p>
                      </div>
                      <i className="fa-solid fa-shopping-bag text-4xl text-blue-100"></i>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow p-5 border-l-4 border-green-500 border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-600 font-semibold uppercase">Pesanan Lunas</p>
                        <p className="text-3xl font-bold text-gray-900 mt-1">{paidOrders.length}</p>
                      </div>
                      <i className="fa-solid fa-check-circle text-4xl text-green-100"></i>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow p-5 border-l-4 border-amber-500 border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-600 font-semibold uppercase">Total Pendapatan</p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">{formatPrice(totalTransactions)}</p>
                      </div>
                      <i className="fa-solid fa-wallet text-4xl text-amber-100"></i>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl shadow p-5 border-l-4 border-orange-500 border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-600 font-semibold uppercase">Jam Simulator</p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">{formatTime(systemTime.totalMinutes)}</p>
                      </div>
                      <i className="fa-solid fa-clock text-4xl text-orange-100"></i>
                    </div>
                  </div>
                </div>

                {/* Status Sistem Control */}
                <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
                  <h3 className="font-bold text-lg mb-4">Status & Kontrol Toko</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg">
                      <p className="text-sm text-gray-700 font-semibold mb-2">Status Penerimaan Pesanan</p>
                      <p className="text-2xl font-bold text-blue-600">
                        {isStoreOpen ? "SISTEM BUKA" : "SISTEM TUTUP"}
                      </p>
                    </div>
                    <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-4 rounded-lg">
                      <p className="text-sm text-gray-700 font-semibold mb-2">Gelombang Aktif</p>
                      <p className="text-2xl font-bold text-orange-600">
                        {storeStatusMode === "open"
                          ? "Manual Mode - Semua Gelombang Aktif"
                          : storeStatusMode === "closed"
                          ? "Semua Gelombang Tutup"
                          : systemTime.totalMinutes < cutoffI
                          ? "Gelombang I (10.00)"
                          : systemTime.totalMinutes < cutoffII
                          ? "Gelombang II (12.00)"
                          : "Semua Gelombang Tutup"}
                      </p>
                    </div>
                  </div>

                  {/* Manual Controls */}
                  <div className="border-t pt-4">
                    <p className="text-sm font-semibold text-gray-700 mb-3">Atur Status Toko Secara Manual:</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStoreStatusModeChange("open")}
                        className={`px-4 py-2 text-sm font-bold rounded-lg border shadow transition transform active:scale-95 ${
                          storeStatusMode === "open"
                            ? "bg-green-600 text-white border-transparent hover:bg-green-700"
                            : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                        }`}
                      >
                        <i className="fa-solid fa-door-open mr-2"></i> Paksa Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStoreStatusModeChange("closed")}
                        className={`px-4 py-2 text-sm font-bold rounded-lg border shadow transition transform active:scale-95 ${
                          storeStatusMode === "closed"
                            ? "bg-red-600 text-white border-transparent hover:bg-red-700"
                            : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                        }`}
                      >
                        <i className="fa-solid fa-door-closed mr-2"></i> Paksa Tutup
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStoreStatusModeChange("auto")}
                        className={`px-4 py-2 text-sm font-bold rounded-lg border shadow transition transform active:scale-95 ${
                          storeStatusMode === "auto"
                            ? "bg-blue-600 text-white border-transparent hover:bg-blue-700"
                            : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                        }`}
                      >
                        <i className="fa-solid fa-calendar mr-2"></i> Otomatis (Ikuti Jam)
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-2 font-medium">
                      Mode aktif saat ini:{" "}
                      {storeStatusMode === "open"
                        ? "Paksa Buka (Manual)"
                        : storeStatusMode === "closed"
                        ? "Paksa Tutup (Manual)"
                        : "Otomatis (Mengikuti Jam)"}
                    </p>
                  </div>
                </div>

                {/* Orders List Table */}
                <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
                  <h3 className="font-bold text-lg mb-4">Daftar Pesanan Masuk</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm text-left text-gray-700 border-collapse">
                      <thead>
                        <tr className="border-b border-gray-200 bg-gray-50">
                          <th className="px-4 py-3">#</th>
                          <th className="px-4 py-3">Pemesan</th>
                          <th className="px-4 py-3">WhatsApp</th>
                          <th className="px-4 py-3">Pesanan</th>
                          <th className="px-4 py-3">Catatan</th>
                          <th className="px-4 py-3">Tujuan Drop Point</th>
                          <th className="px-4 py-3">Gelombang</th>
                          <th className="px-4 py-3">Total</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Pengantaran</th>
                          <th className="px-4 py-3 text-center">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan="11" className="px-4 py-6 text-center text-gray-500">
                              Belum ada pesanan masuk.
                            </td>
                          </tr>
                        ) : (
                          orders.map((order, idx) => (
                            <tr key={order.firebaseKey || order.id} className="border-b border-gray-200 align-top hover:bg-gray-50">
                              <td className="px-4 py-3 font-semibold">{order.id}</td>
                              <td className="px-4 py-3 font-medium">{order.customerName}</td>
                              <td className="px-4 py-3">{order.whatsapp || "-"}</td>
                              <td className="px-4 py-3 text-xs">
                                {(order.items || []).map((item, i) => (
                                  <div key={i} className="mb-0.5">
                                    {item.name} {item.spiceLevel ? `(Lv. ${item.spiceLevel})` : ""} x{item.quantity}
                                  </div>
                                ))}
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-600 max-w-[150px] truncate" title={order.note || "-"}>
                                {order.note || "-"}
                              </td>
                              <td className="px-4 py-3 font-medium">{order.school || "-"}</td>
                              <td className="px-4 py-3 text-xs">Gelombang {order.gelombang}</td>
                              <td className="px-4 py-3 font-bold text-blue-600">{formatPrice(order.total)}</td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                                    order.status === "LUNAS" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
                                  }`}
                                >
                                  {order.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <label className="inline-flex items-center text-xs cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={order.delivered || false}
                                    onChange={() => handleToggleDeliveryStatus(order.id, order.delivered, order.firebaseKey)}
                                    className="form-checkbox h-4 w-4 text-green-600 rounded border-gray-300 focus:ring-green-500"
                                  />
                                  <span className="ml-1.5 font-medium">
                                    {order.delivered ? "Selesai" : "Proses"}
                                  </span>
                                </label>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrder(order.firebaseKey)}
                                  className="bg-red-500 hover:bg-red-600 text-white font-bold px-2.5 py-1.5 rounded-lg text-xs transition transform active:scale-95"
                                >
                                  <i className="fa-solid fa-trash"></i> Hapus
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Kelola Stok Tab */}
            {adminTab === "stock" && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
                  <h4 className="font-bold text-lg text-gray-900 mb-4">Tambah Menu Baru</h4>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Nama Menu</label>
                      <input
                        type="text"
                        value={newMenuName}
                        onChange={(e) => setNewMenuName(e.target.value)}
                        placeholder="Contoh: Ayam Bakar"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Harga</label>
                      <input
                        type="number"
                        min="0"
                        value={newMenuPrice}
                        onChange={(e) => setNewMenuPrice(e.target.value)}
                        placeholder="20000"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="block text-sm font-semibold text-gray-700 mb-2">URL Gambar</label>
                      <input
                        type="url"
                        value={newMenuImage}
                        onChange={(e) => setNewMenuImage(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Stok</label>
                      <input
                        type="number"
                        min="0"
                        value={newMenuStock}
                        onChange={(e) => setNewMenuStock(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm bg-white"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        id="newMenuSpicy"
                        type="checkbox"
                        checked={newMenuSpicy}
                        onChange={(e) => setNewMenuSpicy(e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                      />
                      <label htmlFor="newMenuSpicy" className="text-sm text-gray-700 font-semibold select-none cursor-pointer">
                        Menu mendukung level kepedasan
                      </label>
                    </div>
                  </div>
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={addMenuItem}
                      className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow transition transform hover:-translate-y-0.5"
                    >
                      <i className="fa-solid fa-plus mr-2"></i> Tambah Menu Baru
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {menuData.length === 0 ? (
                    <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-white rounded-xl shadow p-6 text-center text-gray-500 border border-gray-200">
                      Belum ada menu. Tambahkan menu baru menggunakan formulir di atas.
                    </div>
                  ) : (
                    menuData.map(menu => (
                      <div key={menu.id} className="bg-white rounded-xl shadow p-5 border border-gray-200 flex flex-col md:flex-row gap-4">
                        <div className="flex-1 space-y-3">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded">ID: {menu.id}</span>
                            <h3 className="font-bold text-gray-900 text-base mt-1">{menu.name || "Menu Tanpa Nama"}</h3>
                          </div>
                          
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 mb-1">Nama Menu</label>
                            <input
                              type="text"
                              value={menu.name}
                              onChange={(e) => handleUpdateMenuField(menu.id, "name", e.target.value)}
                              className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs font-semibold text-gray-500 mb-1">Harga (Rp)</label>
                              <input
                                type="number"
                                min="0"
                                value={menu.price}
                                onChange={(e) => handleUpdateMenuField(menu.id, "price", e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-gray-500 mb-1">Stok</label>
                              <input
                                type="number"
                                min="0"
                                value={menu.stock}
                                onChange={(e) => handleUpdateMenuField(menu.id, "stock", e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-gray-500 mb-1">URL Foto</label>
                            <input
                              type="url"
                              value={menu.image}
                              onChange={(e) => handleUpdateMenuField(menu.id, "image", e.target.value)}
                              className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            />
                          </div>

                          <label className="flex items-center gap-2 text-xs text-gray-700 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={menu.spicy || false}
                              onChange={(e) => handleUpdateMenuField(menu.id, "spicy", e.target.checked)}
                              className="h-3.5 w-3.5 text-blue-600 rounded border-gray-300"
                            />
                            Menu Pedas
                          </label>
                        </div>

                        <div className="w-full md:w-[130px] flex-shrink-0 flex flex-row md:flex-col justify-between items-center md:items-stretch gap-2">
                          <div className="bg-gray-100 rounded-xl overflow-hidden h-28 w-28 md:w-full">
                            <img
                              src={menu.image}
                              alt={menu.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = "https://via.placeholder.com/300x300?text=No+Image";
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeMenuItem(menu.id)}
                            className="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-3 rounded-lg text-xs transition active:scale-95"
                          >
                            <i className="fa-solid fa-trash mr-1"></i> Hapus
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Rekapitulasi Tab */}
            {adminTab === "rekap" && (
              <div className="space-y-6">
                <h3 className="text-xl font-bold text-gray-900">Rekapitulasi Pesanan Per Gelombang & Sekolah</h3>
                
                {paidOrders.length === 0 ? (
                  <p className="text-center text-gray-500 py-8 bg-white rounded-xl shadow border border-gray-200">
                    Belum ada transaksi lunas untuk direkap.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {/* Last payment update banner */}
                    <div className="bg-white rounded-xl shadow p-4 border border-gray-200">
                      <p className="text-sm text-gray-600">
                        Terakhir Update Transaksi:{" "}
                        <strong className="text-gray-900">
                          {formatDateTime(new Date(Math.max(...paidOrders.map(o => new Date(o.timestamp).getTime()))))}
                        </strong>
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {Object.entries(groupedRekap).map(([key, items]) => (
                        <div key={key} className="bg-white rounded-xl shadow p-5 border border-gray-200">
                          <h3 className="font-bold text-lg text-indigo-700 mb-3 border-b pb-2"><i className="fa-solid fa-truck-ramp-box mr-2"></i>{key}</h3>
                          <div className="space-y-2">
                            {Object.entries(items).map(([menuName, qty]) => (
                              <div key={menuName} className="flex justify-between py-2 border-b border-gray-100 last:border-0">
                                <span className="text-gray-700 font-medium">{menuName}</span>
                                <span className="font-bold text-gray-900 bg-indigo-50 text-indigo-700 px-3 py-0.5 rounded-full text-sm">
                                  {qty} Porsi
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Laporan Keuangan Tab */}
            {adminTab === "laporan" && (
              <div className="space-y-6">
                <h3 className="text-xl font-bold text-gray-900">Laporan Keuangan</h3>
                <p className="text-sm text-gray-600 -mt-4">
                  Tanggal Laporan: {new Date().toLocaleDateString("id-ID")}
                </p>

                <div className="bg-white rounded-xl shadow p-6 border border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                    <div className="bg-green-50 p-5 rounded-2xl border border-green-150">
                      <p className="text-gray-600 text-sm font-semibold mb-2">Total Transaksi Lunas (QRIS)</p>
                      <p className="text-3xl font-extrabold text-green-600">{formatPrice(totalTransactions)}</p>
                    </div>
                    <div className="bg-blue-50 p-5 rounded-2xl border border-blue-150">
                      <p className="text-gray-600 text-sm font-semibold mb-2">Jumlah Pesanan Berhasil</p>
                      <p className="text-3xl font-extrabold text-blue-600">{paidOrders.length}</p>
                    </div>
                  </div>

                  <button
                    onClick={downloadFinancialReport}
                    className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold py-3.5 rounded-xl shadow-lg transition transform hover:scale-[1.01]"
                  >
                    <i className="fa-solid fa-download mr-2"></i> Unduh Laporan Keuangan (TXT)
                  </button>

                  {paidOrders.length > 0 && (
                    <div className="mt-6 bg-white rounded-xl shadow p-4 border border-gray-200">
                      <div className="flex items-center justify-between mb-4 border-b pb-2">
                        <h4 className="font-bold text-gray-900">Penghasilan Bersih Per Menu</h4>
                        <span className="text-sm text-gray-500 font-bold">{new Date().toLocaleDateString("id-ID")}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left text-gray-700 border-collapse">
                          <thead>
                            <tr className="border-b border-gray-200 bg-gray-50 font-bold">
                              <th className="px-4 py-3">Menu</th>
                              <th className="px-4 py-3">Jumlah Terjual</th>
                              <th className="px-4 py-3">Pendapatan Bruto</th>
                              <th className="px-4 py-3">Penghasilan Bersih (Komisi Rp {commissionPerItem})</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(menuSummary).map(([name, summary]) => (
                              <tr key={name} className="border-b border-gray-200">
                                <td className="px-4 py-3 font-medium">{name}</td>
                                <td className="px-4 py-3 font-semibold">{summary.quantity} Porsi</td>
                                <td className="px-4 py-3 text-blue-600 font-bold">{formatPrice(summary.gross)}</td>
                                <td className="px-4 py-3 text-green-600 font-bold">{formatPrice(summary.net)}</td>
                              </tr>
                            ))}
                            <tr className="bg-gray-100 font-bold text-gray-900">
                              <td className="px-4 py-3 text-base">Total Keseluruhan</td>
                              <td className="px-4 py-3 text-base">
                                {Object.values(menuSummary).reduce((sum, item) => sum + item.quantity, 0)} Porsi
                              </td>
                              <td className="px-4 py-3 text-base text-blue-700">
                                {formatPrice(Object.values(menuSummary).reduce((sum, item) => sum + item.gross, 0))}
                              </td>
                              <td className="px-4 py-3 text-base text-green-700">{formatPrice(totalNetIncome)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* ========== MODAL QRIS ========== */}
      {showQRISModal && (
        <div className="modal-overlay fixed inset-0 bg-black bg-opacity-65 flex items-center justify-center z-50 p-4 transition-all">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 transform scale-100 transition-all relative">
            <button
              type="button"
              onClick={() => {
                stopPolling();
                setShowQRISModal(false);
              }}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-2xl"></i>
            </button>

            <div className="text-center">
              <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-6 rounded-2xl mb-6 shadow-md">
                <i className="fa-solid fa-qrcode text-5xl mb-3"></i>
                <h2 className="text-xl font-bold">Metode Pembayaran QRIS</h2>
              </div>

              {/* Order Summary */}
              <div className="bg-gray-50 p-4 rounded-xl mb-6 text-left border border-gray-200">
                <p className="text-gray-700 text-sm font-bold mb-2">Detail Pemesanan:</p>
                <div className="text-xs text-gray-600 space-y-1.5 max-h-32 overflow-y-auto">
                  {cart.items.map(item => (
                    <div key={`${item.id}-${item.spiceLevel}`} className="flex justify-between">
                      <span>
                        {item.name}
                        {item.spiceLevel ? ` (Level ${item.spiceLevel})` : ""} x{item.quantity}
                      </span>
                      <span className="font-semibold text-gray-800">{formatPrice(item.price * item.quantity)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Catatan Tambahan</label>
                  <textarea
                    rows="2"
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder="Contoh: Tanpa daun bawang, extra pedas..."
                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                    disabled={pollingStatus === 'success' || paymentSuccessStatus}
                  ></textarea>
                </div>
              </div>

              {/* Total Harga */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-xl mb-6 border-2 border-blue-200">
                <p className="text-gray-500 text-xs mb-1">Total yang Harus Dibayar</p>
                <p className="text-3xl font-extrabold text-blue-600">{formatPrice(subtotalPrice)}</p>
              </div>

              {/* QR Code Container */}
              <div className="bg-white border-4 border-gray-200 p-4 rounded-xl mb-4 mx-auto w-48 h-48 flex items-center justify-center shadow-inner relative">
                {loadingQRIS ? (
                  <div className="text-center space-y-2">
                    <i className="fa-solid fa-spinner fa-spin text-4xl text-blue-600"></i>
                    <p className="text-[10px] text-gray-500">Menghubungi Midtrans...</p>
                  </div>
                ) : qrUrl ? (
                  <img src={qrUrl} alt="Midtrans QRIS Code" className="w-full h-full object-contain" />
                ) : (
                  <div className="text-center">
                    <i className="fa-solid fa-qrcode text-6xl text-gray-300 mb-1"></i>
                    <p className="text-xs font-bold text-gray-400">Offline QRIS</p>
                    <p className="text-[9px] text-gray-400 mt-1">Pembayaran Simulasi Aktif</p>
                  </div>
                )}
              </div>

              {/* Polling Status Banner */}
              {pollingStatus === 'polling' && !paymentSuccessStatus && (
                <div className="bg-blue-50 border border-blue-300 p-3 rounded-xl mb-4 flex items-center gap-3">
                  <i className="fa-solid fa-spinner fa-spin text-blue-500 text-lg"></i>
                  <div className="text-left">
                    <p className="text-blue-700 font-semibold text-xs">Menunggu Pembayaran</p>
                    <p className="text-blue-500 text-[10px]">{pollingMessage}</p>
                  </div>
                </div>
              )}

              {pollingStatus === 'failed' && !paymentSuccessStatus && (
                <div className="bg-amber-50 border border-amber-300 p-3 rounded-xl mb-4 flex items-center gap-3">
                  <i className="fa-solid fa-triangle-exclamation text-amber-500 text-lg"></i>
                  <div className="text-left">
                    <p className="text-amber-700 font-semibold text-xs">Verifikasi Otomatis Gagal</p>
                    <p className="text-amber-600 text-[10px]">{pollingMessage}</p>
                  </div>
                </div>
              )}

              {/* Payment Success Status banner inside modal */}
              {paymentSuccessStatus && (
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-4 rounded-xl mb-4 border-2 border-green-500 page-transition">
                  <p className="text-green-700 font-bold text-base">✓ Pembayaran Terverifikasi!</p>
                  <p className="text-green-600 text-xs mt-1">Menyiapkan nota transaksi Anda...</p>
                </div>
              )}

              {/* Action Buttons */}
              {!paymentSuccessStatus && (
                <div className="space-y-2.5">
                  {/* Tombol konfirmasi manual — muncul jika polling timeout/gagal atau QR tidak tersedia */}
                  {(pollingStatus === 'failed' || pollingStatus === 'idle') && (
                    <button
                      onClick={simulateQRISPayment}
                      type="button"
                      className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-bold py-3 rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95"
                    >
                      <i className="fa-solid fa-check-circle mr-2"></i> Konfirmasi Pembayaran Manual
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      stopPolling();
                      setShowQRISModal(false);
                    }}
                    className="w-full bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold py-3 rounded-xl transition transform hover:scale-105 active:scale-95"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========== RECEIPT MODAL ========== */}
      {showReceiptModal && currentReceiptOrder && (
        <div className="modal-overlay fixed inset-0 bg-black bg-opacity-65 flex items-center justify-center z-50 p-4 transition-all">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 transform scale-100 transition-all relative">
            <button
              type="button"
              onClick={() => setShowReceiptModal(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-times text-2xl"></i>
            </button>

            <div className="text-center mb-4">
              <div className="bg-gradient-to-br from-green-500 to-emerald-600 text-white p-4 rounded-2xl inline-flex items-center justify-center mx-auto mb-4 shadow-md">
                <i className="fa-solid fa-receipt text-3xl"></i>
              </div>
              <h2 className="text-xl font-bold text-gray-900">Nota Pembelian Sukses</h2>
              <p className="text-xs text-gray-500 mt-1">
                Silakan simpan nota ini. Status pemesanan dapat ditanyakan via WhatsApp.
              </p>
            </div>

            {/* Receipt Box for html2canvas capture */}
            <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200 mb-5 text-left" id="receiptContentBox">
              <div className="border-b-2 border-dashed border-gray-300 pb-3 mb-3 text-xs text-gray-600 space-y-1">
                <p><strong>Order ID:</strong> <span className="text-indigo-600 font-mono font-bold">{currentReceiptOrder.midtransOrderId || currentReceiptOrder.id}</span></p>
                <p><strong>Nama:</strong> <span>{currentReceiptOrder.customerName}</span></p>
                <p><strong>WhatsApp:</strong> <span>{currentReceiptOrder.whatsapp}</span></p>
                <p><strong>Drop Point:</strong> <span className="font-semibold text-gray-800">{currentReceiptOrder.school}</span></p>
                <p><strong>Gelombang:</strong> <span className="font-semibold text-gray-800">Gelombang {currentReceiptOrder.gelombang}</span></p>
                <p><strong>Tanggal:</strong> <span>{formatDateTime(currentReceiptOrder.timestamp)}</span></p>
                {currentReceiptOrder.note && <p><strong>Catatan:</strong> <span className="italic text-gray-700">"{currentReceiptOrder.note}"</span></p>}
              </div>

              {/* Items in Receipt */}
              <div className="space-y-2 text-xs text-gray-700">
                {(currentReceiptOrder.items || []).map((item, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {item.name}
                      {item.spiceLevel ? ` (Level ${item.spiceLevel})` : ""} x{item.quantity}
                    </span>
                    <span className="font-semibold">{formatPrice(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t-2 border-dashed border-gray-300 pt-3 mt-3 flex justify-between items-center">
                <span className="font-bold text-gray-850">Total Bayar (Lunas)</span>
                <span className="font-extrabold text-lg text-blue-600">{formatPrice(currentReceiptOrder.total)}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={downloadReceiptPNG}
                className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold py-3 rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95"
              >
                <i className="fa-solid fa-download mr-2"></i> Unduh Nota (PNG)
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg transition transform hover:scale-105 active:scale-95"
              >
                Tutup Nota
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
