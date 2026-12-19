# Spesifikasi Rumus Perhitungan & HPP — FarmTrack Multi-Ternak

Seluruh rumus diimplementasikan pada `src/lib/calculations/livestock-metrics.ts` dan `src/lib/calculations/finance-hpp.ts`, serta diuji pada `tests/unit/calculations.test.ts`.

## 1. Populasi Akhir
$$\text{Populasi Akhir} = \text{Populasi Awal} + \text{Masuk} + \text{Kelahiran} - \text{Kematian} - \text{Afkir} - \text{Penjualan} - \text{Transfer Keluar} + \text{Transfer Masuk}$$
- **Satuan**: `ekor`
- **Aturan**: Perpindahan internal antarkandang (`animal_movements`) di dalam peternakan yang sama memiliki efek bersih `0` terhadap total populasi peternakan. Hasil negatif ditolak sebagai error validasi.

## 2. Tingkat Mortalitas
$$\text{Mortalitas (\%)} = \frac{\text{Jumlah Kematian}}{\text{Populasi Berisiko}} \times 100\%$$
- **Definisi Populasi Berisiko (`initial_plus_additions`)**: $\text{Populasi Awal} + \text{Ternak Masuk} + \text{Kelahiran} + \text{Transfer Masuk}$ selama periode pengukuran.

## 3. Average Daily Gain (ADG)
$$\text{ADG} = \frac{\text{Bobot Akhir} - \text{Bobot Awal}}{\text{Jumlah Hari}}$$
- **Satuan**: `g/ekor/hari` (Unggas & Monogastrik) atau `kg/ekor/hari` (Ruminansia).
- **Validasi**: Ditolak (`value: null`) apabila jumlah hari $\le 0$ atau data bobot kosong/tidak valid.

## 4. Feed Conversion Ratio (FCR) Teradjust Biomassa
$$\text{FCR} = \frac{\text{Total Konsumsi Pakan (kg)}}{(\text{Biomassa Hidup Akhir} + \text{Bobot Panen/Terjual} + \text{Bobot Deplesi Tercatat}) - (\text{Biomassa Awal} + \text{Bobot Masuk})}$$
- **Aturan Kejujuran Data**: Apabila terdapat penjualan/panen tanpa catatan bobot hidup total, perhitungan ditolak (`null`) agar tidak menghasilkan FCR palsu. Apabila terjadi kematian tanpa catatan bobot mati, hasil ditandai `isComplete: false` dengan peringatan estimasi konservatif.

## 5. Hen Day Production (HDP)
$$\text{HDP (\%)} = \frac{\sum \text{Telur Harian}}{\sum \text{Populasi Ayam Betina Hidup Harian}} \times 100\%$$
- **Satuan**: `%`

## 6. Produktivitas Susu
$$\text{Produktivitas Susu} = \frac{\text{Total Produksi Susu (liter)}}{\text{Jumlah Ternak Laktasi} \times \text{Jumlah Hari Pengukuran}}$$
- **Satuan**: `liter/ekor/hari`

## 7. Ledger Stok Weighted Average Cost (WAC) & Harga Pokok Produksi (HPP)
$$\text{WAC Baru} = \frac{(\text{Saldo Lama} \times \text{WAC Lama}) + (\text{Kuantitas Masuk} \times \text{Harga Beli})}{\text{Saldo Lama} + \text{Kuantitas Masuk}}$$

$$\text{HPP per Satuan} = \frac{\text{Total Biaya Produksi Teralokasi}}{\text{Total Output Layak Jual}}$$
- **Pencegahan Hitung Ganda**: Pembelian stok persediaan (`is_inventory_purchase = true`) dicatat sebagai arus kas perolehan aset gudang dan **dikecualikan** dari biaya produksi HPP. Biaya produksi diakui saat stok dipakai (`inventory_usage`) menggunakan nilai WAC berjalan.
- **Larangan Pencampuran Satuan**: Mesin perhitungan melempar error apabila output mencampurkan satuan berbeda (`kg`, `butir`, `liter`, `ekor`).
