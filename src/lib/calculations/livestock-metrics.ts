import type { CalculationResult, LivestockGroup } from '@/types/domain';
import { diffDays } from '@/lib/utils/format';

export interface PopulationCalculationInput {
  initialPopulation: number;
  additions?: number;
  births?: number;
  mortalities?: number;
  culls?: number;
  sales?: number;
  transfersOut?: number;
  transfersIn?: number;
  /** Perpindahan internal antarkandang dalam satu peternakan tidak mengubah total populasi peternakan */
  internalMovementsCount?: number;
  periodStart?: string | null;
  periodEnd?: string | null;
}

/**
 * Rumus Bagian 13A — Populasi Akhir:
 * Populasi akhir = Populasi awal + ternak masuk + kelahiran - kematian - afkir - penjualan - transfer keluar + transfer masuk.
 * Perpindahan internal antarkandang tidak menambah atau mengurangi populasi total peternakan.
 */
export function calculateEndingPopulation(
  input: PopulationCalculationInput
): CalculationResult<number | null> {
  const {
    initialPopulation,
    additions = 0,
    births = 0,
    mortalities = 0,
    culls = 0,
    sales = 0,
    transfersOut = 0,
    transfersIn = 0,
    internalMovementsCount = 0,
    periodStart = null,
    periodEnd = null,
  } = input;

  const components = [
    initialPopulation,
    additions,
    births,
    mortalities,
    culls,
    sales,
    transfersOut,
    transfersIn,
  ];

  if (components.some((v) => !Number.isFinite(v) || v < 0)) {
    return {
      value: null,
      unit: 'ekor',
      periodStart,
      periodEnd,
      formula:
        'Populasi Awal + Masuk + Kelahiran - Kematian - Afkir - Penjualan - Transfer Keluar + Transfer Masuk',
      method: 'event_ledger_balance',
      inputs: {
        initialPopulation,
        additions,
        births,
        mortalities,
        culls,
        sales,
        transfersOut,
        transfersIn,
      },
      isComplete: false,
      warnings: ['Terdapat komponen perubahan populasi bernilai negatif atau tidak valid.'],
    };
  }

  const ending =
    initialPopulation +
    additions +
    births -
    mortalities -
    culls -
    sales -
    transfersOut +
    transfersIn;

  if (ending < 0) {
    return {
      value: null,
      unit: 'ekor',
      periodStart,
      periodEnd,
      formula:
        'Populasi Awal + Masuk + Kelahiran - Kematian - Afkir - Penjualan - Transfer Keluar + Transfer Masuk',
      method: 'event_ledger_balance',
      inputs: {
        initialPopulation,
        additions,
        births,
        mortalities,
        culls,
        sales,
        transfersOut,
        transfersIn,
      },
      isComplete: false,
      warnings: [
        `Pengurangan populasi (${mortalities + culls + sales + transfersOut} ekor) melebihi populasi tersedia (${initialPopulation + additions + births + transfersIn} ekor).`,
      ],
    };
  }

  const warnings: string[] = [];
  if (internalMovementsCount > 0) {
    warnings.push(
      `${internalMovementsCount} ekor perpindahan internal antarkandang tercatat tanpa mengubah total populasi peternakan.`
    );
  }

  return {
    value: ending,
    unit: 'ekor',
    periodStart,
    periodEnd,
    formula:
      'Populasi Awal + Masuk + Kelahiran - Kematian - Afkir - Penjualan - Transfer Keluar + Transfer Masuk',
    method: 'event_ledger_balance',
    inputs: {
      initialPopulation,
      additions,
      births,
      mortalities,
      culls,
      sales,
      transfersOut,
      transfersIn,
      internalMovementsNetEffect: 0,
    },
    isComplete: true,
    warnings,
  };
}

/**
 * Rumus Bagian 13B — Mortalitas (%):
 * Mortalitas (%) = (Jumlah kematian / Populasi berisiko selama periode) × 100%.
 * Populasi berisiko didefinisikan eksplisit menggunakan metode `initial_plus_additions`:
 *   Populasi Berisiko = Populasi Awal + Penambahan + Kelahiran + Transfer Masuk selama periode.
 */
export function calculateMortalityRate(input: {
  mortalities: number;
  initialPopulation: number;
  additions?: number;
  births?: number;
  transfersIn?: number;
  periodStart?: string | null;
  periodEnd?: string | null;
}): CalculationResult<number | null> {
  const {
    mortalities,
    initialPopulation,
    additions = 0,
    births = 0,
    transfersIn = 0,
    periodStart = null,
    periodEnd = null,
  } = input;

  const populationAtRisk = initialPopulation + additions + births + transfersIn;

  if (!Number.isFinite(mortalities) || mortalities < 0 || populationAtRisk <= 0 || mortalities > populationAtRisk) {
    return {
      value: null,
      unit: '%',
      periodStart,
      periodEnd,
      formula: '(Jumlah Kematian / Populasi Berisiko) × 100%',
      method: 'initial_plus_additions',
      inputs: { mortalities, populationAtRisk },
      isComplete: false,
      warnings: ['Populasi berisiko nol atau jumlah kematian tidak valid.'],
    };
  }

  const rate = Number(((mortalities / populationAtRisk) * 100).toFixed(2));
  return {
    value: rate,
    unit: '%',
    periodStart,
    periodEnd,
    formula: '(Jumlah Kematian / (Populasi Awal + Masuk + Kelahiran + Transfer Masuk)) × 100%',
    method: 'initial_plus_additions',
    inputs: {
      mortalities,
      initialPopulation,
      additions,
      births,
      transfersIn,
      populationAtRisk,
    },
    isComplete: true,
    warnings: [],
  };
}

/**
 * Rumus Bagian 13C — Average Daily Gain (ADG):
 * ADG = (Bobot Akhir - Bobot Awal) / Jumlah Hari
 * Menolak perhitungan jika tanggal terbalik, hari <= 0, atau bobot tidak valid.
 */
export function calculateADG(input: {
  startWeightKg: number | null | undefined;
  endWeightKg: number | null | undefined;
  startDate: string;
  endDate: string;
  outputUnit?: 'kg/ekor/hari' | 'g/ekor/hari';
}): CalculationResult<number | null> {
  const {
    startWeightKg,
    endWeightKg,
    startDate,
    endDate,
    outputUnit = 'kg/ekor/hari',
  } = input;

  if (
    startWeightKg === null ||
    startWeightKg === undefined ||
    endWeightKg === null ||
    endWeightKg === undefined ||
    !Number.isFinite(startWeightKg) ||
    !Number.isFinite(endWeightKg) ||
    startWeightKg <= 0 ||
    endWeightKg <= 0
  ) {
    return {
      value: null,
      unit: outputUnit,
      periodStart: startDate || null,
      periodEnd: endDate || null,
      formula: '(Bobot Akhir - Bobot Awal) / Jumlah Hari',
      method: 'two_point_weight_delta',
      inputs: { startWeightKg: startWeightKg ?? null, endWeightKg: endWeightKg ?? null },
      isComplete: false,
      warnings: ['Data bobot awal atau bobot akhir belum lengkap atau tidak valid.'],
    };
  }

  const days = diffDays(startDate, endDate);
  if (!Number.isFinite(days) || days <= 0) {
    return {
      value: null,
      unit: outputUnit,
      periodStart: startDate,
      periodEnd: endDate,
      formula: '(Bobot Akhir - Bobot Awal) / Jumlah Hari',
      method: 'two_point_weight_delta',
      inputs: { startWeightKg, endWeightKg, days },
      isComplete: false,
      warnings: ['Rentang tanggal penimbangan tidak valid (jumlah hari harus > 0).'],
    };
  }

  const deltaKgPerDay = (endWeightKg - startWeightKg) / days;
  const rawValue = outputUnit === 'g/ekor/hari' ? deltaKgPerDay * 1000 : deltaKgPerDay;
  const rounded = Number(rawValue.toFixed(outputUnit === 'g/ekor/hari' ? 1 : 3));

  const warnings: string[] = [];
  if (deltaKgPerDay < 0) {
    warnings.push('Terjadi penurunan bobot badan pada periode pengukuran.');
  }

  return {
    value: rounded,
    unit: outputUnit,
    periodStart: startDate,
    periodEnd: endDate,
    formula: '(Bobot Akhir - Bobot Awal) / Jumlah Hari',
    method: 'two_point_weight_delta',
    inputs: { startWeightKg, endWeightKg, days },
    isComplete: true,
    warnings,
  };
}

/**
 * Rumus Bagian 13D — Feed Conversion Ratio (FCR):
 * FCR = Total Konsumsi Pakan (kg) / Pertambahan Bobot Hidup (kg)
 *
 * Untuk kelompok dengan mortalitas, afkir, atau penjualan selama periode, menggunakan
 * metode penyesuaian biomassa terdokumentasi:
 *   Biomassa Keluar & Akhir = (Populasi Akhir × Bobot Rata-rata Akhir) + Bobot Panen/Terjual/Afkir + Bobot Tercatat Ternak Mati
 *   Biomassa Awal & Masuk  = (Populasi Awal × Bobot Rata-rata Awal) + Bobot Ternak Masuk
 *   Pertambahan Bobot Hidup = Biomassa Keluar & Akhir - Biomassa Awal & Masuk
 *
 * Apabila terjadi kematian/penjualan tanpa pencatatan bobotnya, hasil ditandai `isComplete = false`
 * beserta peringatan eksplisit agar tidak menghasilkan presisi semu.
 */
export function calculateFCR(input: {
  totalFeedConsumedKg: number | null | undefined;
  initialCount: number;
  initialAvgWeightKg: number | null | undefined;
  endingCount: number;
  endingAvgWeightKg: number | null | undefined;
  harvestedOrSoldCount?: number;
  harvestedOrSoldTotalWeightKg?: number | null;
  mortalityOrCullCount?: number;
  mortalityOrCullTotalWeightKg?: number | null;
  addedTotalWeightKg?: number;
  periodStart?: string | null;
  periodEnd?: string | null;
}): CalculationResult<number | null> {
  const {
    totalFeedConsumedKg,
    initialCount,
    initialAvgWeightKg,
    endingCount,
    endingAvgWeightKg,
    harvestedOrSoldCount = 0,
    harvestedOrSoldTotalWeightKg = 0,
    mortalityOrCullCount = 0,
    mortalityOrCullTotalWeightKg = null,
    addedTotalWeightKg = 0,
    periodStart = null,
    periodEnd = null,
  } = input;

  if (
    totalFeedConsumedKg === null ||
    totalFeedConsumedKg === undefined ||
    totalFeedConsumedKg <= 0 ||
    initialAvgWeightKg === null ||
    initialAvgWeightKg === undefined ||
    initialAvgWeightKg <= 0 ||
    endingAvgWeightKg === null ||
    endingAvgWeightKg === undefined ||
    endingAvgWeightKg <= 0 ||
    initialCount <= 0
  ) {
    return {
      value: null,
      unit: 'kg pakan / kg pertambahan bobot',
      periodStart,
      periodEnd,
      formula: 'Total Konsumsi Pakan (kg) / Pertambahan Biomassa Hidup (kg)',
      method: 'adjusted_group_biomass',
      inputs: {
        totalFeedConsumedKg: totalFeedConsumedKg ?? null,
        initialCount,
        initialAvgWeightKg: initialAvgWeightKg ?? null,
        endingCount,
        endingAvgWeightKg: endingAvgWeightKg ?? null,
      },
      isComplete: false,
      warnings: ['Data konsumsi pakan atau penimbangan awal/akhir belum lengkap untuk menghitung FCR.'],
    };
  }

  if (harvestedOrSoldCount > 0 && (!harvestedOrSoldTotalWeightKg || harvestedOrSoldTotalWeightKg <= 0)) {
    return {
      value: null,
      unit: 'kg pakan / kg pertambahan bobot',
      periodStart,
      periodEnd,
      formula: 'Total Konsumsi Pakan (kg) / Pertambahan Biomassa Hidup (kg)',
      method: 'adjusted_group_biomass',
      inputs: { harvestedOrSoldCount, harvestedOrSoldTotalWeightKg: harvestedOrSoldTotalWeightKg ?? null },
      isComplete: false,
      warnings: [
        'Terdapat ternak terjual/panen tanpa catatan total bobot hidup, sehingga FCR ditolak agar tidak bias.',
      ],
    };
  }

  const warnings: string[] = [];
  let isComplete = true;
  let method = 'adjusted_biomass_with_depletion';

  let deadWeightIncluded = 0;
  if (mortalityOrCullCount > 0) {
    if (mortalityOrCullTotalWeightKg !== null && mortalityOrCullTotalWeightKg > 0) {
      deadWeightIncluded = mortalityOrCullTotalWeightKg;
    } else {
      isComplete = false;
      method = 'surviving_plus_harvested_net_biomass';
      warnings.push(
        `Terdapat ${mortalityOrCullCount} ekor kematian/afkir tanpa catatan bobot mati; FCR dihitung berdasarkan biomassa hidup bertahan + panen (estimasi konservatif).`
      );
    }
  }

  const initialBiomassKg = initialCount * initialAvgWeightKg + addedTotalWeightKg;
  const finalBiomassKg =
    endingCount * endingAvgWeightKg + (harvestedOrSoldTotalWeightKg ?? 0) + deadWeightIncluded;
  const weightGainKg = finalBiomassKg - initialBiomassKg;

  if (weightGainKg <= 0) {
    return {
      value: null,
      unit: 'kg pakan / kg pertambahan bobot',
      periodStart,
      periodEnd,
      formula: 'Total Konsumsi Pakan (kg) / Pertambahan Biomassa Hidup (kg)',
      method,
      inputs: {
        totalFeedConsumedKg,
        initialBiomassKg: Number(initialBiomassKg.toFixed(2)),
        finalBiomassKg: Number(finalBiomassKg.toFixed(2)),
        weightGainKg: Number(weightGainKg.toFixed(2)),
      },
      isComplete: false,
      warnings: ['Pertambahan biomassa hidup <= 0 kg; FCR tidak dapat dihitung.'],
    };
  }

  const fcr = Number((totalFeedConsumedKg / weightGainKg).toFixed(3));
  return {
    value: fcr,
    unit: 'kg pakan / kg bobot hidup',
    periodStart,
    periodEnd,
    formula: 'Total Konsumsi Pakan (kg) / ((Biomassa Akhir + Panen + Bobot Deplesi Tercatat) - Biomassa Awal)',
    method,
    inputs: {
      totalFeedConsumedKg: Number(totalFeedConsumedKg.toFixed(2)),
      initialBiomassKg: Number(initialBiomassKg.toFixed(2)),
      finalBiomassKg: Number(finalBiomassKg.toFixed(2)),
      weightGainKg: Number(weightGainKg.toFixed(2)),
    },
    isComplete,
    warnings,
  };
}

/**
 * Rumus Bagian 13E — Hen Day Production (HDP %):
 * HDP (%) = (Jumlah telur pada periode / Total hari-ayam hidup pada periode terkait) × 100%.
 * Untuk 1 hari: Total telur harian / Populasi ayam hidup × 100%.
 */
export function calculateHDP(input: {
  dailyRecords: Array<{ date: string; eggsTotal: number; liveHenPopulation: number }>;
}): CalculationResult<number | null> {
  const { dailyRecords } = input;
  if (!dailyRecords || dailyRecords.length === 0) {
    return {
      value: null,
      unit: '%',
      periodStart: null,
      periodEnd: null,
      formula: '(Total Telur / Rata-rata Ayam Hidup × Hari) × 100%',
      method: 'hen_day_production',
      inputs: { recordCount: 0 },
      isComplete: false,
      warnings: ['Belum ada catatan produksi telur harian.'],
    };
  }

  let totalEggs = 0;
  let totalHenDays = 0;
  const sortedDates = dailyRecords.map((r) => r.date).sort();

  for (const rec of dailyRecords) {
    if (rec.liveHenPopulation <= 0 || rec.eggsTotal < 0) {
      return {
        value: null,
        unit: '%',
        periodStart: sortedDates[0] ?? null,
        periodEnd: sortedDates[sortedDates.length - 1] ?? null,
        formula: '(Total Telur / Total Hen-Days) × 100%',
        method: 'hen_day_production',
        inputs: { invalidDate: rec.date },
        isComplete: false,
        warnings: [`Populasi ayam hidup atau jumlah telur tidak valid pada tanggal ${rec.date}.`],
      };
    }
    totalEggs += rec.eggsTotal;
    totalHenDays += rec.liveHenPopulation;
  }

  const hdp = Number(((totalEggs / totalHenDays) * 100).toFixed(2));
  const avgLiveHens = Number((totalHenDays / dailyRecords.length).toFixed(1));

  return {
    value: hdp,
    unit: '%',
    periodStart: sortedDates[0] ?? null,
    periodEnd: sortedDates[sortedDates.length - 1] ?? null,
    formula: '(Total Telur Periode / Total Hari-Ayam Hidup) × 100%',
    method: 'hen_day_production',
    inputs: {
      totalEggs,
      totalHenDays,
      avgLiveHens,
      daysCount: dailyRecords.length,
    },
    isComplete: true,
    warnings: hdp > 100 ? ['HDP melebihi 100%; periksa kembali populasi ayam hidup atau telur ganda.'] : [],
  };
}

/**
 * Konsumsi Pakan per Ekor per Hari.
 */
export function calculateFeedPerHead(input: {
  totalFeedConsumedKg: number;
  averagePopulation: number;
  days: number;
  unit?: 'g/ekor/hari' | 'kg/ekor/hari';
  periodStart?: string | null;
  periodEnd?: string | null;
}): CalculationResult<number | null> {
  const {
    totalFeedConsumedKg,
    averagePopulation,
    days,
    unit = 'g/ekor/hari',
    periodStart = null,
    periodEnd = null,
  } = input;

  if (totalFeedConsumedKg < 0 || averagePopulation <= 0 || days <= 0) {
    return {
      value: null,
      unit,
      periodStart,
      periodEnd,
      formula: 'Total Konsumsi Pakan / (Rata-rata Populasi × Jumlah Hari)',
      method: 'animal_days_average',
      inputs: { totalFeedConsumedKg, averagePopulation, days },
      isComplete: false,
      warnings: ['Populasi rata-rata atau jumlah hari tidak valid.'],
    };
  }

  const kgPerHeadDay = totalFeedConsumedKg / (averagePopulation * days);
  const val = unit === 'g/ekor/hari' ? Number((kgPerHeadDay * 1000).toFixed(1)) : Number(kgPerHeadDay.toFixed(3));

  return {
    value: val,
    unit,
    periodStart,
    periodEnd,
    formula: 'Total Konsumsi Pakan / (Rata-rata Populasi × Jumlah Hari)',
    method: 'animal_days_average',
    inputs: { totalFeedConsumedKg, averagePopulation, days },
    isComplete: true,
    warnings: [],
  };
}

/**
 * Rumus Bagian 13F — Produktivitas Susu:
 * Produktivitas susu = Total produksi susu (liter) / Jumlah ternak laktasi / Jumlah hari pengukuran.
 */
export function calculateMilkProductivity(input: {
  totalMilkLiters: number | null | undefined;
  lactatingAnimalsCount: number;
  measurementDays: number;
  periodStart?: string | null;
  periodEnd?: string | null;
}): CalculationResult<number | null> {
  const {
    totalMilkLiters,
    lactatingAnimalsCount,
    measurementDays,
    periodStart = null,
    periodEnd = null,
  } = input;

  if (
    totalMilkLiters === null ||
    totalMilkLiters === undefined ||
    totalMilkLiters < 0 ||
    lactatingAnimalsCount <= 0 ||
    measurementDays <= 0
  ) {
    return {
      value: null,
      unit: 'liter/ekor/hari',
      periodStart,
      periodEnd,
      formula: 'Total Produksi Susu (liter) / Jumlah Ternak Laktasi / Jumlah Hari Pengukuran',
      method: 'lactating_animal_days',
      inputs: {
        totalMilkLiters: totalMilkLiters ?? null,
        lactatingAnimalsCount,
        measurementDays,
      },
      isComplete: false,
      warnings: ['Jumlah ternak laktasi atau hari pengukuran belum tersedia.'],
    };
  }

  const productivity = Number(
    (totalMilkLiters / lactatingAnimalsCount / measurementDays).toFixed(2)
  );

  return {
    value: productivity,
    unit: 'liter/ekor/hari',
    periodStart,
    periodEnd,
    formula: 'Total Produksi Susu (liter) / Jumlah Ternak Laktasi / Jumlah Hari Pengukuran',
    method: 'lactating_animal_days',
    inputs: {
      totalMilkLiters,
      lactatingAnimalsCount,
      measurementDays,
    },
    isComplete: true,
    warnings: [],
  };
}

/**
 * Indikator Reproduksi Ruminansia & Monogastrik (Bagian 8G & 9F):
 * - Tingkat Kebuntingan (%)
 * - Rata-rata Jumlah Anak per Kelahiran (Litter Size)
 * - Tingkat Kematian Anak Pra-Sapih (%)
 * - Tingkat Keberhasilan Penyapihan (%)
 * - Jarak Antar Kelahiran (hari) — hanya dihitung apabila induk memiliki >= 2 kelahiran berurutan!
 */
export interface ReproductionSummaryMetrics {
  pregnancyRatePct: number | null;
  avgLitterSize: number | null;
  avgBornAlive: number | null;
  preWeaningMortalityPct: number | null;
  weaningSuccessRatePct: number | null;
  avgBirthIntervalDays: number | null;
  warnings: string[];
}

export function calculateReproductionMetrics(input: {
  checkedMatingsCount: number;
  positivePregnanciesCount: number;
  births: Array<{
    femaleAnimalId: string;
    birthDate: string;
    totalBorn: number;
    bornAlive: number;
  }>;
  weanings: Array<{
    weanedCount: number;
    preWeaningMortality: number;
    correspondingBornAlive: number;
  }>;
}): ReproductionSummaryMetrics {
  const warnings: string[] = [];

  const pregnancyRatePct =
    input.checkedMatingsCount > 0
      ? Number(((input.positivePregnanciesCount / input.checkedMatingsCount) * 100).toFixed(1))
      : null;

  const avgLitterSize =
    input.births.length > 0
      ? Number(
          (
            input.births.reduce((acc, b) => acc + b.totalBorn, 0) / input.births.length
          ).toFixed(2)
        )
      : null;

  const avgBornAlive =
    input.births.length > 0
      ? Number(
          (
            input.births.reduce((acc, b) => acc + b.bornAlive, 0) / input.births.length
          ).toFixed(2)
        )
      : null;

  let preWeaningMortalityPct: number | null = null;
  let weaningSuccessRatePct: number | null = null;

  const totalBornAliveForWeaned = input.weanings.reduce(
    (acc, w) => acc + w.correspondingBornAlive,
    0
  );
  if (totalBornAliveForWeaned > 0) {
    const totalPreWeanDeaths = input.weanings.reduce((acc, w) => acc + w.preWeaningMortality, 0);
    const totalWeaned = input.weanings.reduce((acc, w) => acc + w.weanedCount, 0);
    preWeaningMortalityPct = Number(
      ((totalPreWeanDeaths / totalBornAliveForWeaned) * 100).toFixed(1)
    );
    weaningSuccessRatePct = Number(((totalWeaned / totalBornAliveForWeaned) * 100).toFixed(1));
  }

  // Hitung jarak antar kelahiran per induk (minimal 2 kelahiran)
  const birthsByDam = new Map<string, string[]>();
  for (const b of input.births) {
    const arr = birthsByDam.get(b.femaleAnimalId) ?? [];
    arr.push(b.birthDate);
    birthsByDam.set(b.femaleAnimalId, arr);
  }

  const intervals: number[] = [];
  for (const [, dates] of birthsByDam.entries()) {
    if (dates.length >= 2) {
      const sorted = [...dates].sort();
      for (let i = 1; i < sorted.length; i++) {
        const d = diffDays(sorted[i - 1], sorted[i]);
        if (d > 0) intervals.push(d);
      }
    }
  }

  let avgBirthIntervalDays: number | null = null;
  if (intervals.length > 0) {
    avgBirthIntervalDays = Math.round(
      intervals.reduce((acc, d) => acc + d, 0) / intervals.length
    );
  } else {
    warnings.push(
      'Jarak antar kelahiran belum dapat dihitung karena belum ada induk dengan minimal 2 riwayat kelahiran.'
    );
  }

  return {
    pregnancyRatePct,
    avgLitterSize,
    avgBornAlive,
    preWeaningMortalityPct,
    weaningSuccessRatePct,
    avgBirthIntervalDays,
    warnings,
  };
}

/**
 * Validasi Kapasitas & Komoditas Kandang (Bagian 6).
 */
export function validateHousingCapacity(input: {
  capacity: number;
  currentOccupied: number;
  incomingCount: number;
  allowedLivestockGroups: LivestockGroup[];
  targetLivestockGroup: LivestockGroup;
}): {
  isAllowedCommodity: boolean;
  exceedsCapacity: boolean;
  projectedOccupancy: number;
  occupancyPct: number;
  warnings: string[];
} {
  const projectedOccupancy = input.currentOccupied + input.incomingCount;
  const occupancyPct =
    input.capacity > 0 ? Number(((projectedOccupancy / input.capacity) * 100).toFixed(1)) : 0;
  const isAllowedCommodity = input.allowedLivestockGroups.includes(input.targetLivestockGroup);
  const exceedsCapacity = projectedOccupancy > input.capacity;

  const warnings: string[] = [];
  if (!isAllowedCommodity) {
    warnings.push(
      `Komoditas "${input.targetLivestockGroup}" tidak termasuk komoditas yang diizinkan pada kandang ini.`
    );
  }
  if (exceedsCapacity) {
    warnings.push(
      `Peringatan kapasitas kandang terlampaui: proyeksi terisi ${projectedOccupancy} ekor melebihi kapasitas maksimal ${input.capacity} ekor (${occupancyPct}%).`
    );
  } else if (occupancyPct >= 90) {
    warnings.push(
      `Kepadatan kandang mendekati batas maksimum (${occupancyPct}% dari kapasitas ${input.capacity} ekor).`
    );
  }

  return {
    isAllowedCommodity,
    exceedsCapacity,
    projectedOccupancy,
    occupancyPct,
    warnings,
  };
}
