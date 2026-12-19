---
description: Standar arsitektur, keamanan RLS, rumus peternakan, dan sinkronisasi offline FarmTrack Multi-Ternak
---

# Aturan Pengembangan FarmTrack Multi-Ternak

1. Patuhi seluruh ketentuan pada `GEMINI.md` di root repositori.
2. Pisahkan logika perhitungan (`src/lib/calculations/`), validasi (`src/lib/validations/`), izin akses (`src/lib/permissions/`), dan komponen antarmuka (`src/components/` & `src/features/`).
3. Pastikan setiap halaman memiliki dukungan responsif desktop & mobile, loading state, empty state, dan validasi input berbahasa Indonesia.
4. Jangan pernah mencampur satuan produksi (`kg`, `liter`, `butir`, `ekor`) atau mengisi nilai nutrisi yang tidak diketahui dengan angka `0`.
5. Setiap penambahan tabel wajib disertai foreign key, index pencarian, constraint integritas, dan kebijakan Row Level Security (RLS) berbasis keanggotaan `farm_members`.
