"""Dataset koordinat dan profil drainase titik rawan banjir Surabaya & Sidoarjo."""

from typing import TypedDict


class MonitoringLocation(TypedDict):
    id: str
    name: str
    region: str
    district: str
    latitude: float
    longitude: float
    drainage_capacity_mm_hr: float
    pump_capacity_mm_hr: float
    river_threshold_m3s: float
    fallback_elevation_m: float
    watershed: str
    notes: str


MONITORING_LOCATIONS: list[MonitoringLocation] = [
    {
        "id": "sby-ngagel",
        "name": "Jl. Ngagel",
        "region": "Surabaya",
        "district": "Wonokromo",
        "latitude": -7.2914,
        "longitude": 112.7420,
        "drainage_capacity_mm_hr": 16.0,
        "pump_capacity_mm_hr": 10.0,
        "river_threshold_m3s": 280.0,
        "fallback_elevation_m": 3.5,
        "watershed": "Kali Jagir / Brantas",
        "notes": "Koridor komersial dekat pintu air Jagir, rentan genangan saat hujan lebat bersamaan pasang laut.",
    },
    {
        "id": "sby-ketintang",
        "name": "Ketintang & Gayungsari",
        "region": "Surabaya",
        "district": "Gayungan",
        "latitude": -7.3168,
        "longitude": 112.7289,
        "drainage_capacity_mm_hr": 14.0,
        "pump_capacity_mm_hr": 8.0,
        "river_threshold_m3s": 120.0,
        "fallback_elevation_m": 3.0,
        "watershed": "Saluran Kebon Agung",
        "notes": "Cekungan padat permukiman dan kampus di selatan Surabaya dengan limpasan permukaan tinggi.",
    },
    {
        "id": "sby-simo",
        "name": "Jl. Simo",
        "region": "Surabaya",
        "district": "Sukomanunggal",
        "latitude": -7.2654,
        "longitude": 112.7112,
        "drainage_capacity_mm_hr": 13.0,
        "pump_capacity_mm_hr": 9.0,
        "river_threshold_m3s": 220.0,
        "fallback_elevation_m": 2.8,
        "watershed": "Kali Greges / Banyu Urip",
        "notes": "Titik rawan genangan Surabaya Barat yang dipengaruhi kapasitas saluran sekunder dan pompa Greges.",
    },
    {
        "id": "sby-wonokromo",
        "name": "Wonokromo & Darmo",
        "region": "Surabaya",
        "district": "Wonokromo",
        "latitude": -7.2989,
        "longitude": 112.7380,
        "drainage_capacity_mm_hr": 18.0,
        "pump_capacity_mm_hr": 11.0,
        "river_threshold_m3s": 300.0,
        "fallback_elevation_m": 4.2,
        "watershed": "Kali Mas / Wonokromo",
        "notes": "Simpul pertemuan Kali Mas dan Kali Jagir dengan dukungan rumah pompa utama.",
    },
    {
        "id": "sda-waru",
        "name": "Kecamatan Waru",
        "region": "Sidoarjo",
        "district": "Waru",
        "latitude": -7.3526,
        "longitude": 112.7290,
        "drainage_capacity_mm_hr": 11.0,
        "pump_capacity_mm_hr": 6.0,
        "river_threshold_m3s": 110.0,
        "fallback_elevation_m": 2.4,
        "watershed": "Kali Buntung Hilir",
        "notes": "Perbatasan Surabaya-Sidoarjo bertopografi rendah, sangat sensitif terhadap backwater pasang laut.",
    },
    {
        "id": "sda-taman",
        "name": "Kecamatan Taman / Sungai Buntung",
        "region": "Sidoarjo",
        "district": "Taman",
        "latitude": -7.3481,
        "longitude": 112.6953,
        "drainage_capacity_mm_hr": 10.5,
        "pump_capacity_mm_hr": 5.5,
        "river_threshold_m3s": 140.0,
        "fallback_elevation_m": 2.9,
        "watershed": "Sungai Buntung",
        "notes": "Bantaran Sungai Buntung dengan risiko luapan ketika debit hulu dan hujan lokal meningkat bersamaan.",
    },
    {
        "id": "sda-porong",
        "name": "Porong & Tanggulangin",
        "region": "Sidoarjo",
        "district": "Porong",
        "latitude": -7.5262,
        "longitude": 112.7072,
        "drainage_capacity_mm_hr": 10.0,
        "pump_capacity_mm_hr": 5.0,
        "river_threshold_m3s": 950.0,
        "fallback_elevation_m": 2.2,
        "watershed": "Kali Porong",
        "notes": "Kawasan cekungan selatan Sidoarjo yang rawan genangan berkepanjangan saat hujan deras.",
    },
]
