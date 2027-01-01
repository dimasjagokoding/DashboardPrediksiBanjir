# Master Plan: Dashboard Prediksi Banjir Surabaya & Sidoarjo

Dokumen ini adalah panduan eksekusi (*blueprint*) untuk membangun dan men-deploy aplikasi **Dashboard Prediksi Banjir Surabaya & Sidoarjo** ke repositori `dashboardprediksibanjir`.

## 1. Tujuan Sistem
Membangun aplikasi web (Backend Python FastAPI + Frontend Peta Interaktif Leaflet.js) yang mampu:
1. Mengambil data curah hujan per jam, elevasi tanah (MDPL), debit sungai, dan status pasang surut laut untuk wilayah **Surabaya** dan **Sidoarjo**.
2. Memprediksi apakah curah hujan berpotensi menyebabkan banjir.
3. Menampilkan **daftar wilayah terdampak**, **estimasi ketinggian air (cm)**, dan **estimasi waktu surut (jam)**.
4. Melakukan *push* kode secara otomatis dan aman (tanpa membocorkan `.env`) ke repositori `dashboardprediksibanjir`.

---

## 2. Fase 1: Riset & Konfigurasi API Key

Agen harus mengonfigurasi sumber data berikut. Prioritaskan API tanpa *key* terlebih dahulu agar aplikasi langsung berjalan, lalu integrasikan API ber-*key* melalui file `.env`.

### A. API Tanpa API Key (Wajib Langsung Aktif)
1. **Open-Meteo Weather API** (`https://api.open-meteo.com/v1/forecast`)
   - **Data:** `precipitation`, `rain` (per jam, timezone `Asia/Jakarta`).
2. **Open-Meteo Elevation API** (`https://api.open-meteo.com/v1/elevation`)
   - **Data:** Ketinggian permukaan tanah (MDPL) untuk faktor cekungan topografi.
3. **Open-Meteo Flood API / GloFAS** (`https://flood-api.open-meteo.com/v1/flood`)
   - **Data:** Proyeksi debit sungai (`river_discharge`) untuk deteksi luapan sungai.

### B. API Memerlukan API Key (Cari / Daftarkan & Simpan di `.env`)
Instruksi untuk agen: Cek apakah kredensial sudah tersedia di *environment* lokal. Jika belum, buka halaman registrasi *free tier* atau minta input dari pengguna untuk mengisi variabel di `.env`:
1. **Stormglass.io** (`STORMGLASS_API_KEY`) *atau* **WorldTides** (`WORLDTIDES_API_KEY`)
   - **Tujuan:** Data pasang surut air laut (*tide extremes*) pesisir Surabaya–Sidoarjo.
   - **Fallback:** Jika belum ada key, gunakan parameter simulasi manual (`is_high_tide` & `hours_until_low_tide`) di API/UI.
2. **OpenWeatherMap One Call 3.0** (`OPENWEATHER_API_KEY`) *(Opsional)*
   - **Tujuan:** Peringatan hujan ekstrem (*weather alerts*) dan prakiraan per menit.
3. **API Indonesia / BMKG JSON** (`API_INDONESIA_KEY`) *(Opsional)*
   - **Tujuan:** Prakiraan cuaca resmi BMKG level kelurahan (`adm4`).

### C. Konfigurasi File `.env` & `.env.example`
Buat file `.env.example` (untuk di-push ke Git) dan `.env` (masuk ke `.gitignore`):
```env
STORMGLASS_API_KEY=your_stormglass_key_here
OPENWEATHER_API_KEY=your_openweather_key_here
API_INDONESIA_KEY=your_api_indonesia_key_here
APP_ENV=development
```

---

## 3. Fase 2: Struktur Repositori `dashboardprediksibanjir`

Buat struktur direktori berikut di dalam proyek:
```text
dashboardprediksibanjir/
├── .gitignore                 # Wajib mencantumkan .env, __pycache__/, venv/
├── .env.example               # Template environment variables
├── README.md                  # Dokumentasi cara instalasi & penggunaan
├── plan.md                    # Dokumen rencana ini
├── backend/
│   ├── requirements.txt       # fastapi, uvicorn, requests, python-dotenv
│   ├── locations.py           # Dataset koordinat & profil drainase Surabaya–Sidoarjo
│   ├── services.py            # Fetcher Open-Meteo (Weather, Elevation, Flood) + Tide API
│   ├── flood_engine.py        # Engine kalkulasi banjir, elevasi air (cm), & waktu surut (jam)
│   └── main.py                # FastAPI server + CORS middleware + static file serving
└── frontend/
    └── index.html             # Single-file dashboard (Tailwind CSS + Leaflet.js + Fetch API)
```

---

## 4. Fase 3: Implementasi Backend & Logika Prediksi

### A. Titik Pantau Awal (`backend/locations.py`)
Masukkan minimal 5 titik rawan banjir berikut (bisa diperluas):
- **Surabaya:** Jl. Ngagel (`-7.2914, 112.7420`), Ketintang & Gayungsari (`-7.3168, 112.7289`), Jl. Simo (`-7.2654, 112.7112`).
- **Sidoarjo:** Kecamatan Waru (`-7.3526, 112.7290`), Kecamatan Taman / Sungai Buntung (`-7.3481, 112.6953`).

### B. Rumus Kalkulasi (`backend/flood_engine.py`)
1. **Faktor Topografi ($k_{\text{topo}}$):**
   - Elevasi $\le 3.0$ MDPL $\rightarrow 1.35$
   - Elevasi $3.1 - 6.0$ MDPL $\rightarrow 1.15$
   - Elevasi $> 6.0$ MDPL $\rightarrow 1.0$
2. **Efektivitas Drainase:**
   - Jika laut sedang pasang (`is_high_tide = True`), kapasitas drainase turun menjadi $60\%$ akibat *backwater*.
3. **Ketinggian Air (cm):**
   - Akumulasi kelebihan hujan per jam selama 12 jam ke depan dikalikan $k_{\text{topo}}$, lalu dibagi $10$.
   - Klasifikasi: `< 5 cm` (Aman), `5–14.9 cm` (Genangan Ringan), `15–29.9 cm` (Banjir Sedang), `>= 30 cm` (Banjir Tinggi).
4. **Estimasi Waktu Surut (jam):**
   - Dihitung dari rasio ketinggian genangan (mm) terhadap total laju drainase + rumah pompa, ditambah jeda waktu tunggu surut laut jika sedang pasang.

### C. Endpoint API (`backend/main.py`)
- `GET /api/predict`: Mengembalikan JSON berisi status pasang surut, jumlah titik banjir, daftar nama wilayah terdampak, dan detail prediksi per titik.
- Aktifkan `CORSMiddleware` agar frontend dapat mengakses API tanpa kendala.

---

## 5. Fase 4: Implementasi Frontend Dashboard (`frontend/index.html`)

Bangun antarmuka dashboard modern dalam satu file HTML menggunakan **Tailwind CSS** dan **Leaflet.js**:
1. **Peta Interaktif:** Berpusat di antara Surabaya & Sidoarjo (`-7.32, 112.73`), menampilkan *marker* berwarna sesuai status (Hijau: Aman, Kuning: Genangan Ringan, Oranye: Banjir Sedang, Merah: Banjir Tinggi).
2. **Popup Detail:** Menampilkan nama lokasi, elevasi tanah (MDPL), total curah hujan 12 jam (mm), estimasi tinggi air (cm), dan estimasi waktu surut (jam).
3. **Panel Kontrol Simulasi Pasang Laut:** *Toggle* status pasang/surut dan *slider* jam menuju surut untuk menguji skenario *backwater* secara *real-time*.
4. **Ringkasan Statistik:** Kartu metrik di bagian atas untuk total titik pantau, jumlah wilayah berpotensi banjir, dan titik dengan genangan tertinggi.

---

## 6. Fase 5: Pengujian Lokal (Verification)

Sebelum melakukan *push*, agen wajib menjalankan verifikasi berikut:
1. Instal dependensi: `pip install -r backend/requirements.txt`
2. Jalankan server: `uvicorn backend.main:app --reload --port 8000`
3. Uji endpoint: `curl "http://127.0.0.1:8000/api/predict?is_high_tide=true&hours_until_low_tide=2.5"` dan pastikan status HTTP `200 OK` dengan format JSON valid.
4. Pastikan file `.env` tidak ikut ter-track oleh Git (`git status`).

---

## 7. Fase 6: Git Push ke `dashboardprediksibanjir`

Eksekusi perintah berikut setelah seluruh kode selesai dibuat dan lolos pengujian:
```bash
# Inisialisasi git jika belum ada
git init

# Pastikan .env diabaikan
echo -e ".env\n__pycache__/\n*.pyc\nvenv/" >> .gitignore

# Tambahkan remote repositori (sesuaikan username/URL GitHub jika belum terpasang)
# git remote add origin https://github.com/<USERNAME>/dashboardprediksibanjir.git

# Stage, commit, dan push
git add .
git commit -m "feat: initial release dashboard prediksi banjir Surabaya-Sidoarjo"
git branch -M main
git push -u origin main
```

---

## Checklist Penyelesaian untuk Agen
- [ ] API Open-Meteo (Weather, Elevation, Flood) terintegrasi.
- [ ] File `.env.example` dan `.gitignore` sudah dibuat.
- [ ] Backend FastAPI berjalan normal tanpa error di port `8000`.
- [ ] Frontend peta Leaflet.js menampilkan data *real-time* dari backend.
- [ ] Kode berhasil di-push ke repositori `dashboardprediksibanjir` tanpa membocorkan API Key.