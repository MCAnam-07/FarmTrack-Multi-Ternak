import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalNumber = z.preprocess(
  (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v)),
  z.number().nullable()
);

const optionalPositiveNumber = z.preprocess(
  (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v)),
  z.number().nonnegative('Nilai tidak boleh negatif.').nullable()
);

const optionalUuid = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : String(v)),
  z.string().uuid('Format ID tidak valid.').nullable()
);

// 1. PETERNAKAN, LOKASI, DAN KANDANG
export const farmSchema = z.object({
  code: z.string().trim().min(2, 'Kode peternakan minimal 2 karakter.'),
  name: z.string().trim().min(3, 'Nama peternakan minimal 3 karakter.'),
  owner_name: z.string().trim().min(2, 'Nama pemilik wajib diisi.'),
  address: z.string().trim().min(5, 'Alamat lengkap wajib diisi.'),
  province: z.string().trim().min(2, 'Provinsi wajib diisi.'),
  regency_city: z.string().trim().min(2, 'Kabupaten/Kota wajib diisi.'),
  district: z.string().trim().min(2, 'Kecamatan wajib diisi.'),
  village: z.string().trim().min(2, 'Desa/Kelurahan wajib diisi.'),
  contact_phone: z.string().trim().optional().nullable(),
  area_sqm: optionalPositiveNumber,
  is_active: z.boolean().default(true),
});

export const farmLocationSchema = z.object({
  code: z.string().trim().min(2, 'Kode lokasi wajib diisi.'),
  name: z.string().trim().min(2, 'Nama lokasi wajib diisi.'),
  location_type: z.enum([
    'housing_zone',
    'quarantine_area',
    'feed_storage',
    'medicine_storage',
    'production_unit',
    'general',
  ]),
  description: z.string().trim().optional().nullable(),
  area_sqm: optionalPositiveNumber,
});

export const housingUnitSchema = z.object({
  code: z.string().trim().min(2, 'Kode kandang wajib diisi.'),
  name: z.string().trim().min(2, 'Nama kandang wajib diisi.'),
  location_id: optionalUuid,
  housing_type: z.enum([
    'open_house',
    'closed_house',
    'battery_cage',
    'postal_litter',
    'individual_stall',
    'colony_pen',
    'paddock',
    'quarantine',
    'maternity_pen',
    'hutch',
    'other',
  ]),
  capacity: z.coerce.number().int().positive('Kapasitas kandang harus lebih besar dari 0 ekor.'),
  status: z.enum(['active', 'maintenance', 'quarantine', 'resting', 'inactive']).default('active'),
  allowed_livestock_groups: z
    .array(z.enum(['avian', 'ruminant', 'monogastric']))
    .min(1, 'Pilih minimal satu kelompok komoditas yang diperbolehkan.'),
  notes: z.string().trim().optional().nullable(),
  confirm_capacity_override: z.boolean().optional(),
});

// 2. KELOMPOK / BATCH TERNAK (UNGGAS & KELOMPOK MONOGASTRIK)
export const animalGroupSchema = z.object({
  code: z.string().trim().min(2, 'Kode batch/kelompok wajib diisi.'),
  name: z.string().trim().min(2, 'Nama batch/kelompok wajib diisi.'),
  species_id: z.string().uuid('Pilih spesies/jenis ternak.'),
  breed_id: optionalUuid,
  housing_unit_id: optionalUuid,
  group_classification: z
    .enum([
      'batch',
      'indukan',
      'pejantan',
      'pembibitan',
      'anakan',
      'pembesaran',
      'penggemukan',
      'siap_jual',
      'afkir',
      'laktasi',
      'kering_kandang',
    ])
    .default('batch'),
  origin_source: z.string().trim().optional().nullable(),
  supplier_name: z.string().trim().optional().nullable(),
  entry_date: z.string().regex(isoDateRegex, 'Format tanggal masuk harus YYYY-MM-DD.'),
  initial_age_days: z.coerce.number().int().min(0, 'Umur awal minimal 0 hari.'),
  initial_population: z.coerce.number().int().positive('Populasi awal minimal 1 ekor.'),
  initial_avg_weight_kg: optionalPositiveNumber,
  seed_unit_price: optionalPositiveNumber,
  target_harvest_date: z.string().optional().nullable(),
  target_harvest_weight_kg: optionalPositiveNumber,
  status: z.enum(['active', 'harvested', 'closed', 'quarantine']).default('active'),
  notes: z.string().trim().optional().nullable(),
  allow_capacity_warning: z.boolean().optional(),
});

// 3. TERNAK INDIVIDU (RUMINANSIA & MONOGASTRIK)
export const animalSchema = z.object({
  animal_code: z.string().trim().min(2, 'Nomor identitas ternak wajib diisi.'),
  ear_tag: z.string().trim().optional().nullable(),
  name: z.string().trim().optional().nullable(),
  species_id: z.string().uuid('Pilih spesies ternak.'),
  breed_id: optionalUuid,
  group_id: optionalUuid,
  housing_unit_id: optionalUuid,
  sex: z.enum(['male', 'female']),
  birth_date: z.string().optional().nullable(),
  entry_date: z.string().regex(isoDateRegex, 'Tanggal masuk wajib diisi.'),
  origin_type: z.enum(['birth', 'purchase', 'grant', 'transfer']).default('purchase'),
  origin_source: z.string().trim().optional().nullable(),
  initial_weight_kg: optionalPositiveNumber,
  color_markings: z.string().trim().optional().nullable(),
  dam_code: z.string().trim().optional().nullable(),
  sire_code: z.string().trim().optional().nullable(),
  production_stage: z
    .enum([
      'pedet',
      'anakan',
      'pembesaran',
      'penggemukan',
      'dara',
      'indukan',
      'laktasi',
      'kering',
      'pejantan',
      'pembibitan',
      'siap_jual',
      'afkir',
    ])
    .default('pembesaran'),
  purchase_price: optionalPositiveNumber,
  notes: z.string().trim().optional().nullable(),
  allow_capacity_warning: z.boolean().optional(),
});

// 4. EVENT POPULASI & PERPINDAHAN INTERNAL KANDANG
export const populationEventSchema = z
  .object({
    target_mode: z.enum(['group', 'animal']),
    group_id: optionalUuid,
    animal_id: optionalUuid,
    housing_unit_id: optionalUuid,
    event_date: z.string().regex(isoDateRegex, 'Tanggal wajib diisi.'),
    event_type: z.enum([
      'addition',
      'birth',
      'mortality',
      'cull',
      'sale',
      'transfer_out',
      'transfer_in',
    ]),
    quantity: z.coerce.number().int().positive('Jumlah ekor harus minimal 1.'),
    total_weight_kg: optionalPositiveNumber,
    cause_or_reason: z.string().trim().min(2, 'Penyebab atau keterangan wajib diisi.'),
    notes: z.string().trim().optional().nullable(),
    idempotency_key: z.string().optional(),
  })
  .refine(
    (d) =>
      (d.target_mode === 'group' && Boolean(d.group_id) && !d.animal_id) ||
      (d.target_mode === 'animal' && Boolean(d.animal_id) && !d.group_id && d.quantity === 1),
    {
      message:
        'Pilih tepat satu target (Kelompok ATAU Individu dengan jumlah 1 ekor), tidak boleh keduanya.',
    }
  );

export const animalMovementSchema = z
  .object({
    target_mode: z.enum(['group', 'animal']),
    group_id: optionalUuid,
    animal_id: optionalUuid,
    from_housing_unit_id: optionalUuid,
    to_housing_unit_id: z.string().uuid('Pilih kandang tujuan perpindahan.'),
    movement_date: z.string().regex(isoDateRegex, 'Tanggal perpindahan wajib diisi.'),
    quantity: z.coerce.number().int().positive('Jumlah ekor minimal 1.'),
    reason: z.string().trim().min(2, 'Alasan perpindahan kandang wajib diisi.'),
  })
  .refine(
    (d) =>
      (d.target_mode === 'group' && Boolean(d.group_id) && !d.animal_id) ||
      (d.target_mode === 'animal' && Boolean(d.animal_id) && !d.group_id && d.quantity === 1),
    {
      message: 'Pilih tepat satu target perpindahan (Kelompok atau Individu).',
    }
  );

// 5. PENIMBANGAN & PERTUMBUHAN
export const weightRecordSchema = z
  .object({
    measurement_mode: z.enum(['individual', 'group_sampling', 'group_bulk']),
    animal_id: optionalUuid,
    group_id: optionalUuid,
    record_date: z.string().regex(isoDateRegex, 'Tanggal penimbangan wajib diisi.'),
    age_days: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().int().min(0).nullable()
    ),
    sample_size: z.coerce.number().int().positive('Jumlah sampel minimal 1 ekor.'),
    weight_kg: z.coerce.number().positive('Bobot (kg) harus lebih besar dari 0.'),
    min_weight_kg: optionalPositiveNumber,
    max_weight_kg: optionalPositiveNumber,
    height_cm: optionalPositiveNumber,
    body_condition_score: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().min(1.0, 'BCS minimal 1,0').max(5.0, 'BCS maksimal 5,0').nullable()
    ),
    weighing_method: z.string().trim().optional().nullable(),
    recorded_by_name: z.string().trim().min(2, 'Nama petugas pencatat wajib diisi.'),
    notes: z.string().trim().optional().nullable(),
    idempotency_key: z.string().optional(),
  })
  .refine(
    (d) =>
      (d.measurement_mode === 'individual' && Boolean(d.animal_id) && !d.group_id && d.sample_size === 1) ||
      (d.measurement_mode !== 'individual' && Boolean(d.group_id) && !d.animal_id),
    {
      message:
        'Penimbangan individu wajib memilih ternak individu (sampel 1), sedangkan sampling kelompok wajib memilih batch/kelompok.',
    }
  );

// 6. BAHAN PAKAN, FORMULASI RANSUM, DAN PEMBERIAN PAKAN
export const feedMaterialSchema = z.object({
  code: z.string().trim().min(2, 'Kode bahan pakan wajib diisi.'),
  name: z.string().trim().min(2, 'Nama bahan pakan wajib diisi.'),
  category: z.enum([
    'hijauan',
    'rumput',
    'leguminosa',
    'silase',
    'hay',
    'konsentrat',
    'biji_bijian',
    'sumber_protein',
    'pakan_jadi',
    'mineral',
    'suplemen',
    'lainnya',
  ]),
  unit: z.string().trim().default('kg'),
  dry_matter_pct: optionalNumber,
  energy_kcal_per_kg: optionalNumber,
  tdn_pct: optionalNumber,
  crude_protein_pct: optionalNumber,
  crude_fiber_pct: optionalNumber,
  crude_fat_pct: optionalNumber,
  unit_price: z.coerce.number().min(0, 'Harga per satuan tidak boleh negatif.'),
  supplier_name: z.string().trim().optional().nullable(),
});

export const feedFormulationSchema = z.object({
  code: z.string().trim().min(2, 'Kode resep ransum wajib diisi.'),
  name: z.string().trim().min(3, 'Nama resep ransum wajib diisi.'),
  target_livestock_group: z.enum(['avian', 'ruminant', 'monogastric']),
  production_phase: z.string().trim().min(2, 'Fase produksi wajib diisi.'),
  batch_size_kg: z.coerce.number().positive('Ukuran batch minimal 1 kg.'),
  notes: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        feed_material_id: z.string().uuid('Pilih bahan pakan.'),
        percentage: z.coerce.number().positive('Persentase harus > 0%.').max(100),
      })
    )
    .min(1, 'Tambahkan minimal satu bahan penyusun ransum.'),
});

export const feedRecordSchema = z
  .object({
    target_mode: z.enum(['group', 'animal']),
    group_id: optionalUuid,
    animal_id: optionalUuid,
    feed_material_id: optionalUuid,
    inventory_item_id: optionalUuid,
    feed_date: z.string().regex(isoDateRegex, 'Tanggal pemberian pakan wajib diisi.'),
    feed_name: z.string().trim().min(2, 'Nama/jenis pakan wajib diisi.'),
    feed_category: z.string().trim().min(2, 'Kategori pakan wajib diisi.'),
    quantity_offered_kg: z.coerce.number().positive('Jumlah pakan diberikan harus > 0 kg.'),
    quantity_leftover_kg: z.coerce.number().min(0).default(0),
    water_consumed_liters: optionalPositiveNumber,
    unit_cost: z.coerce.number().min(0, 'Harga pakan tidak boleh negatif.'),
    deduct_inventory: z.boolean().default(false),
    notes: z.string().trim().optional().nullable(),
    idempotency_key: z.string().optional(),
  })
  .refine((d) => d.quantity_leftover_kg <= d.quantity_offered_kg, {
    path: ['quantity_leftover_kg'],
    message: 'Pakan tersisa tidak boleh melebihi jumlah pakan yang diberikan.',
  })
  .refine(
    (d) =>
      (d.target_mode === 'group' && Boolean(d.group_id) && !d.animal_id) ||
      (d.target_mode === 'animal' && Boolean(d.animal_id) && !d.group_id),
    {
      message: 'Pilih tepat satu sasaran pemberian pakan (Kelompok atau Individu).',
    }
  );

// 7. KESEHATAN, PENGOBATAN & VAKSINASI
export const healthRecordSchema = z
  .object({
    target_mode: z.enum(['group', 'animal']),
    group_id: optionalUuid,
    animal_id: optionalUuid,
    checkup_date: z.string().regex(isoDateRegex, 'Tanggal pemeriksaan wajib diisi.'),
    record_type: z.enum(['examination', 'illness', 'reproductive_health', 'quarantine', 'follow_up']),
    affected_count: z.coerce.number().int().positive('Jumlah terdampak minimal 1 ekor.'),
    symptoms: z.string().trim().min(3, 'Gejala atau hasil observasi wajib dicatat.'),
    tentative_diagnosis: z.string().trim().optional().nullable(),
    diagnosis_status: z.enum(['observation', 'suspected', 'confirmed_vet']).default('observation'),
    action_taken: z.string().trim().optional().nullable(),
    recovery_status: z
      .enum(['under_treatment', 'improving', 'recovered', 'chronic', 'deceased'])
      .default('under_treatment'),
    examiner_name: z.string().trim().min(2, 'Nama dokter hewan atau petugas wajib diisi.'),
    follow_up_date: z.string().optional().nullable(),
    // Pengobatan opsional terintegrasi
    medicine_name: z.string().trim().optional().nullable(),
    dosage: z.string().trim().optional().nullable(),
    withdrawal_period_days: z.coerce.number().int().min(0).default(0),
    treatment_cost: z.coerce.number().min(0).default(0),
    notes: z.string().trim().optional().nullable(),
    idempotency_key: z.string().optional(),
  })
  .refine(
    (d) =>
      (d.target_mode === 'group' && Boolean(d.group_id) && !d.animal_id) ||
      (d.target_mode === 'animal' && Boolean(d.animal_id) && !d.group_id && d.affected_count === 1),
    {
      message: 'Catatan kesehatan individu hanya boleh memiliki jumlah terdampak 1 ekor.',
    }
  );

export const vaccinationRecordSchema = z
  .object({
    target_mode: z.enum(['group', 'animal']),
    group_id: optionalUuid,
    animal_id: optionalUuid,
    vaccination_date: z.string().regex(isoDateRegex, 'Tanggal vaksinasi wajib diisi.'),
    vaccine_name: z.string().trim().min(2, 'Nama vaksin wajib diisi.'),
    disease_target: z.string().trim().min(2, 'Target penyakit wajib diisi.'),
    batch_number: z.string().trim().optional().nullable(),
    dosage: z.string().trim().min(1, 'Dosis wajib diisi.'),
    method: z.string().trim().optional().nullable(),
    vaccinated_count: z.coerce.number().int().positive('Jumlah ternak divaksin minimal 1 ekor.'),
    administered_by: z.string().trim().min(2, 'Nama petugas/vaksinator wajib diisi.'),
    next_schedule_date: z.string().optional().nullable(),
    cost: z.coerce.number().min(0).default(0),
    notes: z.string().trim().optional().nullable(),
  })
  .refine(
    (d) =>
      (d.target_mode === 'group' && Boolean(d.group_id) && !d.animal_id) ||
      (d.target_mode === 'animal' && Boolean(d.animal_id) && !d.group_id && d.vaccinated_count === 1),
    {
      message: 'Pilih tepat satu target vaksinasi (Kelompok atau Individu 1 ekor).',
    }
  );

// 8. REPRODUKSI (PERKAWINAN/IB, PKB, KELAHIRAN, PENYAPIHAN)
export const reproductionMatingSchema = z.object({
  female_animal_id: z.string().uuid('Pilih induk betina.'),
  male_animal_id: optionalUuid,
  sire_straw_or_code: z.string().trim().optional().nullable(),
  estrus_date: z.string().optional().nullable(),
  mating_date: z.string().regex(isoDateRegex, 'Tanggal perkawinan/IB wajib diisi.'),
  mating_method: z.enum(['natural', 'artificial_insemination']),
  inseminator_name: z.string().trim().optional().nullable(),
  service_number: z.coerce.number().int().min(1).default(1),
  expected_birth_date: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const pregnancyCheckSchema = z.object({
  reproduction_record_id: z.string().uuid('Pilih catatan perkawinan/IB.'),
  check_date: z.string().regex(isoDateRegex, 'Tanggal pemeriksaan kebuntingan wajib diisi.'),
  method: z.enum([
    'rectal_palpation',
    'ultrasound_usg',
    'abdominal_palpation',
    'non_return_estrus',
    'hormone_test',
    'visual',
  ]),
  result: z.enum(['positive', 'negative', 'doubtful']),
  estimated_gestation_days: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0).nullable()
  ),
  examiner_name: z.string().trim().min(2, 'Nama pemeriksa wajib diisi.'),
  notes: z.string().trim().optional().nullable(),
});

export const birthRecordSchema = z
  .object({
    reproduction_record_id: optionalUuid,
    female_animal_id: z.string().uuid('Pilih induk yang melahirkan.'),
    male_animal_id: optionalUuid,
    birth_date: z.string().regex(isoDateRegex, 'Tanggal kelahiran wajib diisi.'),
    born_alive: z.coerce.number().int().min(0, 'Jumlah lahir hidup minimal 0.'),
    stillborn: z.coerce.number().int().min(0, 'Jumlah lahir mati minimal 0.'),
    dam_condition: z
      .enum(['normal', 'assisted_dystocia', 'weak', 'retained_placenta', 'critical'])
      .default('normal'),
    offspring_condition: z.string().trim().optional().nullable(),
    avg_birth_weight_kg: optionalPositiveNumber,
    target_weaning_date: z.string().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  })
  .refine((d) => d.born_alive + d.stillborn > 0, {
    message: 'Jumlah anak lahir (hidup + mati) harus minimal 1 ekor.',
  });

export const weaningRecordSchema = z.object({
  birth_record_id: z.string().uuid('Pilih riwayat kelahiran yang disapih.'),
  weaning_date: z.string().regex(isoDateRegex, 'Tanggal penyapihan wajib diisi.'),
  weaned_count: z.coerce.number().int().min(0, 'Jumlah anak disapih tidak boleh negatif.'),
  pre_weaning_mortality: z.coerce.number().int().min(0).default(0),
  avg_weaning_weight_kg: optionalPositiveNumber,
  destination_group_id: optionalUuid,
  notes: z.string().trim().optional().nullable(),
});

// 9. PRODUKSI TELUR & SUSU
export const eggProductionSchema = z
  .object({
    group_id: z.string().uuid('Pilih kelompok/flock unggas petelur.'),
    record_date: z.string().regex(isoDateRegex, 'Tanggal produksi wajib diisi.'),
    live_hen_population: z.coerce.number().int().positive('Populasi ayam/unggas hidup harus > 0.'),
    eggs_normal: z.coerce.number().int().min(0),
    eggs_cracked: z.coerce.number().int().min(0).default(0),
    eggs_abnormal: z.coerce.number().int().min(0).default(0),
    eggs_culled: z.coerce.number().int().min(0).default(0),
    eggs_weight_kg: optionalPositiveNumber,
    eggs_sold: z.coerce.number().int().min(0).default(0),
    notes: z.string().trim().optional().nullable(),
    idempotency_key: z.string().optional(),
  })
  .refine((d) => d.eggs_normal + d.eggs_cracked + d.eggs_abnormal + d.eggs_culled > 0, {
    message: 'Total produksi telur harus lebih dari 0 butir.',
  });

export const milkProductionSchema = z.object({
  animal_id: z.string().uuid('Pilih individu ternak perah laktasi.'),
  record_date: z.string().regex(isoDateRegex, 'Tanggal pemerahan wajib diisi.'),
  lactation_period: z.coerce.number().int().min(1).default(1),
  milk_morning_liters: z.coerce.number().min(0).default(0),
  milk_noon_liters: z.coerce.number().min(0).default(0),
  milk_evening_liters: z.coerce.number().min(0).default(0),
  marketable_liters: z.coerce.number().min(0),
  milk_quality_grade: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  idempotency_key: z.string().optional(),
});

// 10. PERSEDIAAN & MUTASI STOK LEDGER
export const inventoryItemSchema = z.object({
  code: z.string().trim().min(2, 'Kode barang wajib diisi.'),
  name: z.string().trim().min(2, 'Nama persediaan wajib diisi.'),
  item_category: z.enum([
    'raw_feed',
    'finished_feed',
    'medicine',
    'vaccine',
    'vitamin',
    'equipment',
    'barn_supplies',
  ]),
  unit: z.string().trim().min(1, 'Satuan wajib diisi.'),
  min_stock: z.coerce.number().min(0, 'Batas stok minimum tidak boleh negatif.'),
  initial_stock: z.coerce.number().min(0).default(0),
  initial_unit_cost: z.coerce.number().min(0).default(0),
  nearest_expiry_date: z.string().optional().nullable(),
});

export const inventoryTransactionSchema = z.object({
  inventory_item_id: z.string().uuid('Pilih item persediaan.'),
  transaction_date: z.string().regex(isoDateRegex, 'Tanggal mutasi wajib diisi.'),
  transaction_type: z.enum([
    'initial_stock',
    'in_purchase',
    'out_usage',
    'out_other',
    'transfer_mutation',
    'adjustment_plus',
    'adjustment_minus',
  ]),
  quantity: z.coerce.number().positive('Jumlah mutasi harus > 0.'),
  unit_cost: z.coerce.number().min(0).default(0),
  allocate_to_group_id: optionalUuid,
  target_output_type: z
    .enum(['live_weight_kg', 'eggs_butir', 'milk_liter', 'head_ekor'])
    .optional()
    .nullable(),
  notes: z.string().trim().min(2, 'Catatan/keterangan mutasi stok wajib diisi.'),
});

// 11. KEUANGAN & ALOKASI BIAYA PRODUKSI
export const financialTransactionSchema = z.object({
  category_id: z.string().uuid('Pilih kategori transaksi.'),
  transaction_date: z.string().regex(isoDateRegex, 'Tanggal transaksi wajib diisi.'),
  flow_type: z.enum(['income', 'expense']),
  amount: z.coerce.number().positive('Nominal transaksi harus lebih dari Rp 0.'),
  payment_method: z.enum(['cash', 'transfer', 'credit', 'other']).default('transfer'),
  counterparty: z.string().trim().optional().nullable(),
  group_id: optionalUuid,
  animal_id: optionalUuid,
  allocate_to_hpp: z.boolean().default(false),
  target_output_type: z
    .enum(['live_weight_kg', 'eggs_butir', 'milk_liter', 'head_ekor'])
    .optional()
    .nullable(),
  description: z.string().trim().min(3, 'Deskripsi transaksi wajib diisi.'),
});

// 12. TUGAS & PENGINGAT
export const taskSchema = z.object({
  task_category: z.enum([
    'vaccination',
    'health_checkup',
    'reproduction',
    'feeding',
    'weighing',
    'harvest',
    'inventory',
    'other',
  ]),
  title: z.string().trim().min(3, 'Judul jadwal/pengingat wajib diisi.'),
  description: z.string().trim().optional().nullable(),
  due_date: z.string().regex(isoDateRegex, 'Tanggal jatuh tempo wajib diisi.'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  group_id: optionalUuid,
  animal_id: optionalUuid,
});
