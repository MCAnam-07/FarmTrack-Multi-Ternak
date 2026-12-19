import type { CalculationResult, InventoryTransactionType, LivestockGroup } from '@/types/domain';

export interface LedgerEntryInput {
  transactionType: InventoryTransactionType;
  quantity: number;
  unitCost?: number;
}

export interface LedgerComputedStep {
  signedQuantity: number;
  appliedUnitCost: number;
  totalCost: number;
  balanceAfter: number;
  wacAfter: number;
}

/**
 * Bagian 10D & 11 — Perhitungan Ledger Stok & Weighted Average Cost (WAC):
 * - Barang masuk (`initial_stock`, `in_purchase`, `adjustment_plus`): memperbarui saldo & WAC:
 *     WAC baru = ((Saldo Lama × WAC Lama) + (Qty Masuk × Harga Masuk)) / (Saldo Lama + Qty Masuk)
 * - Barang keluar (`out_usage`, `out_other`, `adjustment_minus`, `transfer_mutation`):
 *     mengurangi saldo menggunakan WAC berjalan (menolak stok negatif!).
 */
export function computeNextInventoryLedgerStep(input: {
  currentStock: number;
  currentWac: number;
  transactionType: InventoryTransactionType;
  quantity: number;
  unitCost?: number;
}): LedgerComputedStep {
  const { currentStock, currentWac, transactionType, quantity, unitCost } = input;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Jumlah transaksi persediaan harus lebih besar dari 0.');
  }

  const isInbound =
    transactionType === 'initial_stock' ||
    transactionType === 'in_purchase' ||
    transactionType === 'adjustment_plus';

  if (isInbound) {
    const inCost = unitCost !== undefined && unitCost >= 0 ? unitCost : currentWac;
    const balanceAfter = Number((currentStock + quantity).toFixed(3));
    const totalValueBefore = currentStock * currentWac;
    const inboundValue = quantity * inCost;
    const wacAfter =
      balanceAfter > 0 ? Number(((totalValueBefore + inboundValue) / balanceAfter).toFixed(2)) : 0;

    return {
      signedQuantity: quantity,
      appliedUnitCost: inCost,
      totalCost: Number(inboundValue.toFixed(2)),
      balanceAfter,
      wacAfter,
    };
  }

  // Outbound / usage
  if (quantity > currentStock + 1e-9) {
    throw new Error(
      `Stok tidak mencukupi: permintaan keluar ${quantity} melebihi saldo stok aktual (${currentStock}).`
    );
  }

  const balanceAfter = Number(Math.max(0, currentStock - quantity).toFixed(3));
  const appliedUnitCost = currentWac;
  const totalCost = Number((quantity * appliedUnitCost).toFixed(2));

  return {
    signedQuantity: -quantity,
    appliedUnitCost,
    totalCost,
    balanceAfter,
    wacAfter: currentWac,
  };
}

export type HppOutputUnit = 'kg' | 'butir' | 'liter' | 'ekor';

export interface HppCostLine {
  id: string;
  sourceType: 'inventory_usage' | 'direct_expense' | 'overhead_allocation' | 'seed_acquisition' | 'inventory_purchase_cash';
  amount: number;
  costBehavior: 'fixed' | 'variable';
  costTraceability: 'direct' | 'indirect';
  /** Jika baris berasal dari pembelian kas stok yang masuk ke persediaan, wajib diabaikan dari HPP agar tidak dihitung dua kali bersama pemakaian stok */
  isInventoryPurchaseCash?: boolean;
}

export interface HppOutputLine {
  marketableQuantity: number;
  unit: HppOutputUnit;
}

export interface HppBreakdown {
  hppPerUnit: number | null;
  totalAllocatedCost: number;
  excludedInventoryPurchasesAmount: number;
  fixedCostTotal: number;
  variableCostTotal: number;
  directCostTotal: number;
  indirectCostTotal: number;
  totalMarketableOutput: number;
  outputUnit: HppOutputUnit | null;
}

/**
 * Bagian 11 & 13G — Perhitungan Harga Pokok Produksi (HPP):
 *   HPP per satuan = Total biaya produksi yang dialokasikan / Total output layak jual.
 *
 * Aturan ketat:
 * 1. Dilarang mencampurkan satuan output berbeda (misal kg daging, liter susu, butir telur).
 * 2. Pembelian stok persediaan (`isInventoryPurchaseCash === true` atau `sourceType === 'inventory_purchase_cash'`)
 *    TIDAK boleh dihitung ke biaya produksi apabila pemakaian stok (`inventory_usage`) digunakan, mencegah hitung ganda!
 * 3. Menandai laporan `isComplete = false` apabila komponen biaya utama (pakan/bibit) atau hasil produksi belum lengkap.
 */
export function calculateHPP(input: {
  costLines: HppCostLine[];
  outputs: HppOutputLine[];
  requireSeedCost?: boolean;
  requireFeedOrUsageCost?: boolean;
  periodStart?: string | null;
  periodEnd?: string | null;
}): CalculationResult<HppBreakdown> {
  const {
    costLines,
    outputs,
    requireSeedCost = false,
    requireFeedOrUsageCost = true,
    periodStart = null,
    periodEnd = null,
  } = input;

  const warnings: string[] = [];

  // Periksa konsistensi satuan output (DILARANG mencampur kg, liter, butir, ekor!)
  const distinctUnits = Array.from(new Set(outputs.map((o) => o.unit)));
  if (distinctUnits.length > 1) {
    throw new Error(
      `Pelanggaran aturan HPP: tidak boleh mencampurkan satuan hasil produksi yang berbeda (${distinctUnits.join(', ')}) dalam satu perhitungan HPP.`
    );
  }

  const outputUnit: HppOutputUnit | null = distinctUnits[0] ?? null;
  const totalMarketableOutput = Number(
    outputs.reduce((acc, o) => acc + (o.marketableQuantity > 0 ? o.marketableQuantity : 0), 0).toFixed(3)
  );

  let totalAllocatedCost = 0;
  let excludedInventoryPurchasesAmount = 0;
  let fixedCostTotal = 0;
  let variableCostTotal = 0;
  let directCostTotal = 0;
  let indirectCostTotal = 0;
  let hasSeedCost = false;
  let hasUsageCost = false;

  for (const line of costLines) {
    if (line.amount < 0 || !Number.isFinite(line.amount)) {
      throw new Error(`Nilai biaya tidak valid pada baris ID ${line.id}.`);
    }

    if (line.isInventoryPurchaseCash || line.sourceType === 'inventory_purchase_cash') {
      excludedInventoryPurchasesAmount += line.amount;
      continue;
    }

    totalAllocatedCost += line.amount;
    if (line.costBehavior === 'fixed') fixedCostTotal += line.amount;
    else variableCostTotal += line.amount;

    if (line.costTraceability === 'direct') directCostTotal += line.amount;
    else indirectCostTotal += line.amount;

    if (line.sourceType === 'seed_acquisition') hasSeedCost = true;
    if (line.sourceType === 'inventory_usage') hasUsageCost = true;
  }

  if (excludedInventoryPurchasesAmount > 0) {
    warnings.push(
      `Pembelian stok persediaan sebesar Rp ${excludedInventoryPurchasesAmount.toLocaleString('id-ID')} dikecualikan dari biaya produksi untuk mencegah hitung ganda terhadap pemakaian stok.`
    );
  }

  let isComplete = true;
  if (requireSeedCost && !hasSeedCost) {
    isComplete = false;
    warnings.push('Data biaya bibit/DOC/bakalan belum dialokasikan (hasil HPP bersifat sementara).');
  }
  if (requireFeedOrUsageCost && !hasUsageCost) {
    isComplete = false;
    warnings.push('Data pemakaian pakan/persediaan belum tercatat pada perhitungan ini.');
  }

  if (!outputUnit || totalMarketableOutput <= 0 || totalAllocatedCost <= 0) {
    isComplete = false;
    if (!outputUnit || totalMarketableOutput <= 0) {
      warnings.push(
        'Belum ada hasil produksi layak jual pada periode/siklus ini; HPP per satuan belum dapat ditetapkan.'
      );
    }
    if (totalAllocatedCost <= 0) {
      warnings.push(
        'Belum ada biaya produksi teralokasi pada periode/siklus ini; HPP per satuan dikembalikan null (bukan Rp 0).'
      );
    }
    return {
      value: {
        hppPerUnit: null,
        totalAllocatedCost: Number(totalAllocatedCost.toFixed(2)),
        excludedInventoryPurchasesAmount: Number(excludedInventoryPurchasesAmount.toFixed(2)),
        fixedCostTotal: Number(fixedCostTotal.toFixed(2)),
        variableCostTotal: Number(variableCostTotal.toFixed(2)),
        directCostTotal: Number(directCostTotal.toFixed(2)),
        indirectCostTotal: Number(indirectCostTotal.toFixed(2)),
        totalMarketableOutput,
        outputUnit,
      },
      unit: outputUnit ? `IDR / ${outputUnit}` : 'IDR',
      periodStart,
      periodEnd,
      formula: 'Total Biaya Produksi Teralokasi / Total Output Layak Jual',
      method: 'wac_allocated_absorption_costing',
      inputs: {
        totalAllocatedCost,
        totalMarketableOutput,
      },
      isComplete: false,
      warnings,
    };
  }

  const hppPerUnit = Number((totalAllocatedCost / totalMarketableOutput).toFixed(2));

  return {
    value: {
      hppPerUnit,
      totalAllocatedCost: Number(totalAllocatedCost.toFixed(2)),
      excludedInventoryPurchasesAmount: Number(excludedInventoryPurchasesAmount.toFixed(2)),
      fixedCostTotal: Number(fixedCostTotal.toFixed(2)),
      variableCostTotal: Number(variableCostTotal.toFixed(2)),
      directCostTotal: Number(directCostTotal.toFixed(2)),
      indirectCostTotal: Number(indirectCostTotal.toFixed(2)),
      totalMarketableOutput,
      outputUnit,
    },
    unit: `IDR / ${outputUnit}`,
    periodStart,
    periodEnd,
    formula: 'Total Biaya Produksi Teralokasi / Total Output Layak Jual',
    method: 'wac_allocated_absorption_costing',
    inputs: {
      totalAllocatedCost: Number(totalAllocatedCost.toFixed(2)),
      totalMarketableOutput,
      outputUnit,
    },
    isComplete,
    warnings,
  };
}

/**
 * Standar referensi kebutuhan nutrisi terpisah per kelompok ternak (Bagian 10A).
 * Dilarang menerapkan standar nutrisi unggas ke ruminansia atau monogastrik!
 */
export const NUTRIENT_STANDARDS_BY_GROUP: Record<
  LivestockGroup,
  {
    groupLabel: string;
    primaryEnergyMetric: 'energy_kcal_per_kg' | 'tdn_pct';
    recommendedProteinRangePct: [number, number];
    recommendedMaxFiberPct: number;
    recommendedEnergyOrTdnRange: [number, number];
  }
> = {
  avian: {
    groupLabel: 'Unggas (Energi Metabolis ME kcal/kg)',
    primaryEnergyMetric: 'energy_kcal_per_kg',
    recommendedProteinRangePct: [17.5, 22.5],
    recommendedMaxFiberPct: 5.5,
    recommendedEnergyOrTdnRange: [2750, 3200],
  },
  ruminant: {
    groupLabel: 'Ruminansia (Total Digestible Nutrients TDN % BK)',
    primaryEnergyMetric: 'tdn_pct',
    recommendedProteinRangePct: [12.0, 17.5],
    recommendedMaxFiberPct: 28.0,
    recommendedEnergyOrTdnRange: [62.0, 72.0],
  },
  monogastric: {
    groupLabel: 'Monogastrik Non-Unggas (DE/ME kcal/kg)',
    primaryEnergyMetric: 'energy_kcal_per_kg',
    recommendedProteinRangePct: [15.0, 19.5],
    recommendedMaxFiberPct: 12.0,
    recommendedEnergyOrTdnRange: [2900, 3300],
  },
};

export interface FormulationIngredientInput {
  materialName: string;
  percentage: number;
  unitPrice: number;
  dryMatterPct: number | null;
  energyKcalPerKg: number | null;
  tdnPct: number | null;
  crudeProteinPct: number | null;
  crudeFiberPct: number | null;
  crudeFatPct: number | null;
}

export interface FormulationAnalysisResult {
  targetLivestockGroup: LivestockGroup;
  totalPercentage: number;
  isValidHundredPct: boolean;
  costPerKg: number;
  nutrients: {
    dryMatterPct: number | null;
    energyKcalPerKg: number | null;
    tdnPct: number | null;
    crudeProteinPct: number | null;
    crudeFiberPct: number | null;
    crudeFatPct: number | null;
  };
  unknownNutrientFields: Record<string, string[]>;
  evaluationNotes: string[];
}

/**
 * Bagian 10A — Kalkulator Nutrisi & Biaya Formulasi Ransum:
 * - Membedakan evaluasi nutrisi berdasarkan `targetLivestockGroup` (`avian` vs `ruminant` vs `monogastric`).
 * - Apabila salah satu bahan memiliki nilai nutrien `null` (belum diketahui), total nutrien tersebut
 *   TIDAK diisi angka asumsi `0`, melainkan dikembalikan `null` (belum lengkap) disertai daftar bahan yang belum memiliki data uji proksimat!
 */
export function calculateFormulationNutrients(input: {
  targetLivestockGroup: LivestockGroup;
  items: FormulationIngredientInput[];
}): FormulationAnalysisResult {
  const { targetLivestockGroup, items } = input;
  const totalPercentage = Number(
    items.reduce((acc, item) => acc + item.percentage, 0).toFixed(3)
  );
  const isValidHundredPct = Math.abs(totalPercentage - 100) <= 0.05;

  const costPerKg =
    totalPercentage > 0
      ? Number(
          (
            items.reduce((acc, item) => acc + (item.percentage / totalPercentage) * item.unitPrice, 0)
          ).toFixed(2)
        )
      : 0;

  const unknownNutrientFields: Record<string, string[]> = {};

  function computeWeightedNutrient(
    fieldKey: string,
    getter: (item: FormulationIngredientInput) => number | null
  ): number | null {
    if (items.length === 0 || totalPercentage <= 0) return null;
    const missing = items.filter((i) => getter(i) === null || getter(i) === undefined).map((i) => i.materialName);
    if (missing.length > 0) {
      unknownNutrientFields[fieldKey] = missing;
      return null;
    }
    const weighted = items.reduce(
      (acc, i) => acc + (i.percentage / totalPercentage) * (getter(i) as number),
      0
    );
    return Number(weighted.toFixed(2));
  }

  const nutrients = {
    dryMatterPct: computeWeightedNutrient('Bahan Kering (BK)', (i) => i.dryMatterPct),
    energyKcalPerKg: computeWeightedNutrient('Energi (kcal/kg)', (i) => i.energyKcalPerKg),
    tdnPct: computeWeightedNutrient('TDN (%)', (i) => i.tdnPct),
    crudeProteinPct: computeWeightedNutrient('Protein Kasar (PK)', (i) => i.crudeProteinPct),
    crudeFiberPct: computeWeightedNutrient('Serat Kasar (SK)', (i) => i.crudeFiberPct),
    crudeFatPct: computeWeightedNutrient('Lemak Kasar (LK)', (i) => i.crudeFatPct),
  };

  const std = NUTRIENT_STANDARDS_BY_GROUP[targetLivestockGroup];
  const evaluationNotes: string[] = [];

  if (!isValidHundredPct) {
    evaluationNotes.push(
      `Total proporsi bahan saat ini ${totalPercentage}% (disarankan tepat 100%).`
    );
  }

  if (nutrients.crudeProteinPct !== null) {
    const [minP, maxP] = std.recommendedProteinRangePct;
    if (nutrients.crudeProteinPct < minP) {
      evaluationNotes.push(
        `Protein Kasar (${nutrients.crudeProteinPct}%) berada di bawah rentang referensi ${std.groupLabel} (${minP}–${maxP}%).`
      );
    }
  } else {
    evaluationNotes.push(
      `Protein Kasar tidak dapat dihitung penuh karena terdapat bahan dengan kandungan PK belum diketahui (${unknownNutrientFields['Protein Kasar (PK)']?.join(', ')}).`
    );
  }

  if (nutrients.crudeFiberPct !== null && nutrients.crudeFiberPct > std.recommendedMaxFiberPct) {
    evaluationNotes.push(
      `Serat Kasar (${nutrients.crudeFiberPct}%) melebihi batas referensi ${std.groupLabel} (${std.recommendedMaxFiberPct}%).`
    );
  }

  return {
    targetLivestockGroup,
    totalPercentage,
    isValidHundredPct,
    costPerKg,
    nutrients,
    unknownNutrientFields,
    evaluationNotes,
  };
}
