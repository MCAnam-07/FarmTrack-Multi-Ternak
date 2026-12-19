import { describe, expect, it } from 'vitest';
import {
  calculateADG,
  calculateEndingPopulation,
  calculateFCR,
  calculateFeedPerHead,
  calculateHDP,
  calculateMilkProductivity,
  calculateMortalityRate,
  calculateReproductionMetrics,
  validateHousingCapacity,
} from '@/lib/calculations/livestock-metrics';
import {
  calculateFormulationNutrients,
  calculateHPP,
  computeNextInventoryLedgerStep,
} from '@/lib/calculations/finance-hpp';

describe('Calculation Engine — Rumus Domain Peternakan & HPP', () => {
  it('menghitung Populasi Akhir secara tepat dan tidak mengubah populasi total saat ada perpindahan internal kandang', () => {
    const res = calculateEndingPopulation({
      initialPopulation: 2000,
      additions: 50,
      births: 0,
      mortalities: 32,
      culls: 20,
      sales: 100,
      transfersOut: 10,
      transfersIn: 12,
      internalMovementsCount: 150,
      periodStart: '2026-11-20',
      periodEnd: '2026-12-18',
    });

    expect(res.value).toBe(1900);
    expect(res.unit).toBe('ekor');
    expect(res.inputs.internalMovementsNetEffect).toBe(0);
    expect(res.isComplete).toBe(true);

    // Menolak populasi negatif
    const invalid = calculateEndingPopulation({
      initialPopulation: 100,
      sales: 120,
    });
    expect(invalid.value).toBeNull();
    expect(invalid.isComplete).toBe(false);
  });

  it('menghitung Mortalitas (%) dengan definisi eksplisit populasi berisiko (initial_plus_additions)', () => {
    const res = calculateMortalityRate({
      mortalities: 32,
      initialPopulation: 2000,
      additions: 0,
      births: 0,
    });
    expect(res.value).toBe(1.6);
    expect(res.unit).toBe('%');
    expect(res.method).toBe('initial_plus_additions');
  });

  it('menghitung ADG (kg/ekor/hari & g/ekor/hari) dan menolak tanggal tidak valid', () => {
    const broilerAdg = calculateADG({
      startWeightKg: 0.042,
      endWeightKg: 1.715,
      startDate: '2026-11-20',
      endDate: '2026-12-18', // 28 hari
      outputUnit: 'g/ekor/hari',
    });
    expect(broilerAdg.value).toBe(59.8);
    expect(broilerAdg.unit).toBe('g/ekor/hari');

    const cattleAdg = calculateADG({
      startWeightKg: 310,
      endWeightKg: 456,
      startDate: '2026-07-01',
      endDate: '2026-12-15', // 167 hari
      outputUnit: 'kg/ekor/hari',
    });
    expect(cattleAdg.value).toBe(0.874);

    const badDate = calculateADG({
      startWeightKg: 100,
      endWeightKg: 120,
      startDate: '2026-12-18',
      endDate: '2026-12-10',
    });
    expect(badDate.value).toBeNull();
    expect(badDate.isComplete).toBe(false);
  });

  it('menghitung FCR teradjust biomassa dan menandai tidak lengkap jika bobot mati/panen tidak tercatat', () => {
    // Kasus lengkap: bobot kematian/afkir tercatat
    const completeFcr = calculateFCR({
      totalFeedConsumedKg: 4450,
      initialCount: 2000,
      initialAvgWeightKg: 0.042,
      endingCount: 1948,
      endingAvgWeightKg: 1.715,
      mortalityOrCullCount: 52,
      mortalityOrCullTotalWeightKg: 45.96,
    });
    // Biomassa awal = 84 kg; Biomassa akhir = 1948*1.715 + 45.96 = 3340.82 + 45.96 = 3386.78 kg; Gain = 3302.78 kg
    // FCR = 4450 / 3302.78 = 1.347
    expect(completeFcr.value).toBeCloseTo(1.347, 3);
    expect(completeFcr.isComplete).toBe(true);

    // Kasus ada penjualan tanpa catatan bobot -> DITOLAK agar tidak menghasilkan FCR palsu
    const missingHarvestWeight = calculateFCR({
      totalFeedConsumedKg: 4450,
      initialCount: 2000,
      initialAvgWeightKg: 0.042,
      endingCount: 1500,
      endingAvgWeightKg: 1.715,
      harvestedOrSoldCount: 450,
      harvestedOrSoldTotalWeightKg: null,
    });
    expect(missingHarvestWeight.value).toBeNull();
    expect(missingHarvestWeight.isComplete).toBe(false);
  });

  it('menghitung HDP (%), Konsumsi Pakan per Ekor, Produktivitas Susu, dan Indikator Reproduksi', () => {
    const hdp = calculateHDP({
      dailyRecords: [
        { date: '2026-12-16', eggsTotal: 904, liveHenPopulation: 985 },
        { date: '2026-12-17', eggsTotal: 901, liveHenPopulation: 985 },
        { date: '2026-12-18', eggsTotal: 908, liveHenPopulation: 985 },
      ],
    });
    expect(hdp.value).toBe(91.81);
    expect(hdp.unit).toBe('%');

    const feedHead = calculateFeedPerHead({
      totalFeedConsumedKg: 113.2,
      averagePopulation: 985,
      days: 1,
      unit: 'g/ekor/hari',
    });
    expect(feedHead.value).toBe(114.9);

    const milk = calculateMilkProductivity({
      totalMilkLiters: 72.8,
      lactatingAnimalsCount: 2,
      measurementDays: 2,
    });
    expect(milk.value).toBe(18.2);
    expect(milk.unit).toBe('liter/ekor/hari');

    const repro = calculateReproductionMetrics({
      checkedMatingsCount: 4,
      positivePregnanciesCount: 3,
      births: [
        {
          femaleAnimalId: 'sow-1',
          birthDate: '2026-03-10',
          totalBorn: 11,
          bornAlive: 10,
        },
        {
          femaleAnimalId: 'sow-1',
          birthDate: '2026-08-27',
          totalBorn: 12,
          bornAlive: 11,
        },
      ],
      weanings: [
        { weanedCount: 10, preWeaningMortality: 0, correspondingBornAlive: 10 },
        { weanedCount: 10, preWeaningMortality: 1, correspondingBornAlive: 11 },
      ],
    });
    expect(repro.pregnancyRatePct).toBe(75.0);
    expect(repro.avgLitterSize).toBe(11.5);
    expect(repro.weaningSuccessRatePct).toBe(95.2);
    expect(repro.avgBirthIntervalDays).toBe(170);
  });

  it('menghitung Weighted Average Cost (WAC) ledger stok dan menolak stok negatif', () => {
    const step1 = computeNextInventoryLedgerStep({
      currentStock: 1000,
      currentWac: 8000,
      transactionType: 'in_purchase',
      quantity: 1000,
      unitCost: 9000,
    });
    expect(step1.balanceAfter).toBe(2000);
    expect(step1.wacAfter).toBe(8500);

    const step2 = computeNextInventoryLedgerStep({
      currentStock: step1.balanceAfter,
      currentWac: step1.wacAfter,
      transactionType: 'out_usage',
      quantity: 400,
    });
    expect(step2.balanceAfter).toBe(1600);
    expect(step2.totalCost).toBe(3400000);
    expect(step2.wacAfter).toBe(8500);

    expect(() =>
      computeNextInventoryLedgerStep({
        currentStock: 100,
        currentWac: 8500,
        transactionType: 'out_usage',
        quantity: 150,
      })
    ).toThrow(/Stok tidak mencukupi/);
  });

  it('menghitung HPP tanpa hitung ganda pembelian stok dan menolak pencampuran satuan output', () => {
    const hppRes = calculateHPP({
      costLines: [
        {
          id: 'c1',
          sourceType: 'seed_acquisition',
          amount: 17000000,
          costBehavior: 'variable',
          costTraceability: 'direct',
        },
        {
          id: 'c2',
          sourceType: 'inventory_purchase_cash',
          amount: 59150000,
          costBehavior: 'variable',
          costTraceability: 'direct',
          isInventoryPurchaseCash: true,
        },
        {
          id: 'c3',
          sourceType: 'inventory_usage',
          amount: 40495000,
          costBehavior: 'variable',
          costTraceability: 'direct',
        },
        {
          id: 'c4',
          sourceType: 'overhead_allocation',
          amount: 2500000,
          costBehavior: 'fixed',
          costTraceability: 'indirect',
        },
      ],
      outputs: [{ marketableQuantity: 3340.82, unit: 'kg' }],
      requireSeedCost: true,
      requireFeedOrUsageCost: true,
    });

    // Total biaya produksi = 17.000.000 + 40.495.000 + 2.500.000 = 59.995.000 (pembelian stok 59.150.000 TIDAK dihitung ganda!)
    expect(hppRes.value.totalAllocatedCost).toBe(59995000);
    expect(hppRes.value.excludedInventoryPurchasesAmount).toBe(59150000);
    expect(hppRes.value.hppPerUnit).toBeCloseTo(17958.17, 2);
    expect(hppRes.unit).toBe('IDR / kg');

    // Mengembalikan null (bukan 0) disertai peringatan apabila belum ada biaya produksi teralokasi
    const incompleteHpp = calculateHPP({
      costLines: [],
      outputs: [{ marketableQuantity: 1200, unit: 'butir' }],
    });
    expect(incompleteHpp.value.hppPerUnit).toBeNull();
    expect(incompleteHpp.isComplete).toBe(false);

    // Menolak pencampuran kg daging dengan butir telur
    expect(() =>
      calculateHPP({
        costLines: [],
        outputs: [
          { marketableQuantity: 1000, unit: 'kg' },
          { marketableQuantity: 5000, unit: 'butir' },
        ],
      })
    ).toThrow(/tidak boleh mencampurkan satuan/);
  });

  it('menjaga nutrien yang tidak diketahui tetap null (bukan 0) pada kalkulator formulasi pakan', () => {
    const analysis = calculateFormulationNutrients({
      targetLivestockGroup: 'ruminant',
      items: [
        {
          materialName: 'Silase Pakchong',
          percentage: 70,
          unitPrice: 1150,
          dryMatterPct: 31.5,
          energyKcalPerKg: null,
          tdnPct: 61.0,
          crudeProteinPct: 10.8,
          crudeFiberPct: 29.4,
          crudeFatPct: 2.1,
        },
        {
          materialName: 'Mineral Premix (Tanpa Data PK)',
          percentage: 30,
          unitPrice: 5000,
          dryMatterPct: 95.0,
          energyKcalPerKg: null,
          tdnPct: null,
          crudeProteinPct: null,
          crudeFiberPct: null,
          crudeFatPct: null,
        },
      ],
    });

    expect(analysis.nutrients.dryMatterPct).toBeCloseTo(50.55, 2);
    // Protein kasar dan TDN TIDAK BOLEH dianggap 0 pada Mineral Premix karena nilainya null!
    expect(analysis.nutrients.crudeProteinPct).toBeNull();
    expect(analysis.unknownNutrientFields['Protein Kasar (PK)']).toContain(
      'Mineral Premix (Tanpa Data PK)'
    );
  });

  it('memberi peringatan apabila kapasitas kandang terlampaui atau komoditas tidak sesuai', () => {
    const check = validateHousingCapacity({
      capacity: 2500,
      currentOccupied: 1948,
      incomingCount: 700,
      allowedLivestockGroups: ['avian'],
      targetLivestockGroup: 'ruminant',
    });
    expect(check.isAllowedCommodity).toBe(false);
    expect(check.exceedsCapacity).toBe(true);
    expect(check.warnings.length).toBe(2);
  });
});
