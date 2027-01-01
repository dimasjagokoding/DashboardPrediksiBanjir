# Dashboard Prediksi Banjir Surabaya & Sidoarjo

Aplikasi web prediksi banjir *real-time* untuk kawasan rawan genangan **Surabaya** dan **Sidoarjo**. Mengintegrasikan data curah hujan per jam, elevasi topografi (MDPL), proyeksi debit sungai (*GloFAS*), serta simulasi pasang surut laut (*backwater*) untuk mengestimasi ketinggian air (cm) dan waktu surut (jam).

Proyek ini mendukung **dua mode eksekusi** dengan formula prediksi yang konsisten:
1. **Next.js Fullstack (siap deploy Vercel)**: Frontend peta interaktif Leaflet.js + Route Handler `GET /api/predict`.
2. **Python FastAPI (`backend/`)**: REST API FastAPI sesuai `plan.md` yang juga menyajikan antarmuka standalone (`frontend/index.html`).

---

## Fitur Utama
- **Integrasi Open-Meteo (Tanpa API Key)**:
  - Open-Meteo Weather API (`precipitation`, `rain` per jam, timezone `Asia/Jakarta`).
  - Open-Meteo Elevation API (elevasi tanah MDPL untuk faktor cekungan $k_{\text{topo}}$).
  - Open-Meteo Flood API / GloFAS (`river_discharge` harian untuk deteksi potensi luapan sungai).
- **Integrasi Opsional via `.env`**:
  - Stormglass.io / WorldTides (data pasang surut laut otomatis).
  - OpenWeatherMap One Call 3.0 & API Indonesia / BMKG (peringatan cuaca tambahan).
- **Simulasi Pasang Laut Real-Time**:
  - Kontrol interaktif status pasang (`is_high_tide`) dan estimasi jam menuju surut (`hours_until_low_tide`) untuk menguji dampak *backwater* (kapasitas drainase turun menjadi 60% saat laut pasang).
- **Peta Interaktif & Daftar Wilayah Terdampak**:
  - Visualisasi titik pantau Surabaya (Jl. Ngagel, Ketintang & Gayungsari, Jl. Simo, Wonokromo & Darmo) dan Sidoarjo (Kec. Waru, Kec. Taman / Sungai Buntung, Porong & Tanggulangin) lengkap dengan estimasi tinggi air (cm) dan waktu surut (jam).

---

## Struktur Direktori

```text
DashboardPrediksiBanjir/
├── .env.example               # Template variabel environment
├── .gitignore                 # Mengabaikan .env, node_modules, venv/, __pycache__/
├── plan.md                    # Blueprint pengembangan proyek
├── app/                       # Next.js App Router (Frontend + Route Handler /api/predict)
│   ├── api/predict/route.ts
│   ├── layout.tsx
│   ├── globals.css
│   └── page.tsx
├── components/                # Komponen UI Dashboard & Peta Leaflet
├── lib/                       # Dataset lokasi, Open-Meteo services, & Flood Engine (TS)
├── backend/                   # Python FastAPI sesuai plan.md
│   ├── requirements.txt
│   ├── locations.py
│   ├── services.py
│   ├── flood_engine.py
│   └── main.py
└── frontend/
    └── index.html             # Standalone HTML dashboard untuk dijalankan bersama FastAPI
```

---

## Cara Menjalankan

### 1. Konfigurasi Environment
Salin `.env.example` menjadi `.env` (opsional, aplikasi tetap berjalan penuh dengan Open-Meteo tanpa API key):
```bash
cp .env.example .env
```

### 2. Mode Next.js (Direkomendasikan untuk Development & Vercel)
```bash
npm install
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000). Endpoint API tersedia di:
`GET http://localhost:3000/api/predict?is_high_tide=true&hours_until_low_tide=2.5`

### 3. Mode Python FastAPI (Sesuai `plan.md`)
```bash
python -m venv venv
# Windows:
.\venv\Scripts\activate
# macOS / Linux:
# source venv/bin/activate

pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```
Buka [http://127.0.0.1:8000](http://127.0.0.1:8000). Uji endpoint API:
```bash
curl "http://127.0.0.1:8000/api/predict?is_high_tide=true&hours_until_low_tide=2.5"
```

---

## Metodologi Singkat Prediksi
- **Faktor Topografi ($k_{\text{topo}}$)**:
  - $\le 3.0$ MDPL $\rightarrow 1.35$
  - $3.1 - 6.0$ MDPL $\rightarrow 1.15$
  - $> 6.0$ MDPL $\rightarrow 1.0$
- **Efektivitas Drainase**: Turun menjadi $60\%$ saat laut pasang (`is_high_tide = true`).
- **Ketinggian Air (cm)**: Akumulasi kelebihan hujan per jam selama 12 jam ke depan $\times k_{\text{topo}} / 10$, ditambah kontribusi luapan sungai jika debit GloFAS melampaui ambang batas lokal.
- **Klasifikasi Status**:
  - `< 5 cm`: **Aman**
  - `5 – 14.9 cm`: **Genangan Ringan**
  - `15 – 29.9 cm`: **Banjir Sedang**
  - `>= 30 cm`: **Banjir Tinggi**
- **Waktu Surut (jam)**: Rasio ketinggian genangan (mm) terhadap total laju drainase efektif + rumah pompa, ditambah jeda tunggu surut laut saat pasang.
