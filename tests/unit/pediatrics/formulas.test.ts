import { describe, expect, it } from "vitest";
import { AAP_BP_2017_FEMALE, AAP_BP_2017_MALE, BP_HEIGHT_PERCENTILES } from "@/lib/pediatrics/data/aapBp2017";
import { costeffBsa, haycockBsa, mostellerBsa } from "@/lib/pediatrics/formulas/bsa";
import { evaluatePediatricBp, matchHeightColumn, roundBpTableAge } from "@/lib/pediatrics/formulas/bloodPressure";
import {
  calculateCalendarAge,
  evaluatePediatricVitalLimits,
  palsHypotensionSbp,
  resolveDirectAge,
  selectPalsAgeGroup,
} from "@/lib/pediatrics/formulas/vitalSigns";
import {
  MAINTENANCE_SOLUTIONS,
  MAINTENANCE_SOLUTIONS_BY_ID,
  dehydrationDeficit,
  evaluateMaintenanceFluid,
  hollidaySegarMaintenance,
  plan24hHydration,
} from "@/lib/pediatrics/formulas/fluids";
import { CALIPER_CBC_2020_PARAMS } from "@/lib/pediatrics/data/caliperCbc2020";
import { CALIPER_RET_2020_PARAMS } from "@/lib/pediatrics/data/caliperReticulocyte2020";
import { evaluatePediatricCbc, selectCbcPartition } from "@/lib/pediatrics/formulas/cbc";
import {
  evaluatePediatricReticulocyte,
  hillmanMaturationDays,
  selectRetPartition,
} from "@/lib/pediatrics/formulas/reticulocyte";
import { calculateInverseFluid, type FluidCalculatorInput } from "@/lib/pediatrics/formulas/fluidCalculator";
import { evaluateFluidCheck } from "@/lib/pediatrics/formulas/fluidCheck";
import { calculateApgarTotal, calculateCorrectedAge } from "@/lib/pediatrics/formulas/neonatal";
import { bedsideSchwartzEgfr, ckidU25Egfr, classifyKdigoGfr } from "@/lib/pediatrics/formulas/renal";
import { calculatePediatricGcs, calculateWestleyCroup } from "@/lib/pediatrics/formulas/scores";

describe("VYA formülleri (bsa.ts)", () => {
  it("Costeff altın standart vektörleri", () => {
    expect(costeffBsa(10).bsaM2).toBeCloseTo(0.47, 3);
    expect(costeffBsa(12).bsaM2).toBeCloseTo(0.5392, 4);
    expect(costeffBsa(30).bsaM2).toBeCloseTo(1.0583, 4);
    expect(costeffBsa(3.5).bsaM2).toBeCloseTo(0.2246, 4);
  });

  it("Mosteller altın standart vektörleri ve VKİ", () => {
    const v1 = mostellerBsa(100, 16);
    expect(v1.bsaM2).toBeCloseTo(2 / 3, 4);
    expect(v1.bmiKgM2).toBeCloseTo(16, 4);

    expect(mostellerBsa(150, 40).bsaM2).toBeCloseTo(1.291, 4);
    expect(mostellerBsa(50, 3.5).bsaM2).toBeCloseTo(0.2205, 4);
  });

  it("Haycock altın standart vektörleri ve VKİ", () => {
    const v1 = haycockBsa(100, 16);
    expect(v1.bsaM2).toBeCloseTo(0.6689, 4);
    expect(v1.bmiKgM2).toBeCloseTo(16, 4);

    expect(haycockBsa(150, 40).bsaM2).toBeCloseTo(1.2858, 4);
    expect(haycockBsa(50, 3.5).bsaM2).toBeCloseTo(0.2244, 4);
    expect(haycockBsa(170, 70).bsaM2).toBeCloseTo(1.8257, 4);
  });
});

describe("Sıvı ve dehidratasyon formülleri (fluids.ts)", () => {
  it("Holliday-Segar altın standart vektörleri", () => {
    const w8 = hollidaySegarMaintenance(8);
    expect(w8.dailyMl).toBe(800);
    expect(w8.hourlyMl).toBeCloseTo(33.333, 2);

    const w15 = hollidaySegarMaintenance(15);
    expect(w15.dailyMl).toBe(1250);
    expect(w15.hourlyMl).toBeCloseTo(52.083, 2);

    const w28 = hollidaySegarMaintenance(28);
    expect(w28.dailyMl).toBe(1660);
    expect(w28.hourlyMl).toBeCloseTo(69.167, 2);

    const w80 = hollidaySegarMaintenance(80);
    expect(w80.dailyMl).toBe(2700);
    expect(w80.hourlyMl).toBeCloseTo(112.5, 2);
  });

  it("dehidratasyon net defisit ve ilk 8 / sonraki 16 saat planı", () => {
    const m10 = hollidaySegarMaintenance(10);
    const d10 = dehydrationDeficit(10, 5, 0);
    expect(d10.grossDeficitMl).toBe(500);
    expect(d10.netDeficitMl).toBe(500);
    const p10 = plan24hHydration(m10.dailyMl, d10.netDeficitMl);
    expect(p10.first8hTotalMl).toBeCloseTo(583.333, 2);
    expect(p10.first8hHourlyMl).toBeCloseTo(72.917, 2);
    expect(p10.next16hTotalMl).toBeCloseTo(916.667, 2);
    expect(p10.next16hHourlyMl).toBeCloseTo(57.292, 2);

    const m15 = hollidaySegarMaintenance(15);
    const d15 = dehydrationDeficit(15, 8, 300);
    expect(d15.grossDeficitMl).toBe(1200);
    expect(d15.netDeficitMl).toBe(900);
    const p15 = plan24hHydration(m15.dailyMl, d15.netDeficitMl);
    expect(p15.first8hTotalMl).toBeCloseTo(866.667, 2);
    expect(p15.first8hHourlyMl).toBeCloseTo(108.333, 2);
    expect(p15.next16hTotalMl).toBeCloseTo(1283.333, 2);
    expect(p15.next16hHourlyMl).toBeCloseTo(80.208, 2);

    // Bolus brüt defisiti aşarsa net defisit 0'da kalır
    const overBolus = dehydrationDeficit(10, 3, 500);
    expect(overBolus.netDeficitMl).toBe(0);
    expect(overBolus.bolusExceededDeficit).toBe(true);
  });

  it("evaluateMaintenanceFluid altın standart vektörleri ve potasyum güvenlik sınırları", () => {
    // 1) 15 kg Holliday-Segar, %5D + %0,9 NaCl, K yok
    const hsNoK = evaluateMaintenanceFluid({
      weightKg: 15,
      volumeMethod: "holliday_segar",
      solutionId: "d5_ns",
      kMode: "none",
    });
    expect(hsNoK.dailyMl).toBe(1250);
    expect(hsNoK.hourlyMl).toBeCloseTo(52.083, 2);
    expect(hsNoK.naMeqDaily).toBeCloseTo(192.5, 2);
    expect(hsNoK.gihMgKgMin).toBeCloseTo(2.894, 2);
    expect(hsNoK.hasAnyK).toBe(false);
    expect(hsNoK.hasDoubleK).toBe(false);

    // 2) 15 kg Holliday-Segar + 20 mEq/L KCl
    const hsKMeq = evaluateMaintenanceFluid({
      weightKg: 15,
      volumeMethod: "holliday_segar",
      solutionId: "d5_ns",
      kMode: "meq_l",
      kMeqPerL: 20,
    });
    expect(hsKMeq.addedKVolumeMl).toBeCloseTo(25, 4);
    expect(hsKMeq.addedKPer500Ml).toBeCloseTo(10, 4);
    expect(hsKMeq.kDailyPerKg).toBeCloseTo(1.667, 3);
    expect(hsKMeq.kRatePerKgMeqKgH).toBeCloseTo(0.0694, 4);
    expect(hsKMeq.kRateAbsMeqH).toBeCloseTo(1.042, 3);
    expect(hsKMeq.exceedsDailyLimit).toBe(false);
    expect(hsKMeq.exceedsWeightRateLimit).toBe(false);
    expect(hsKMeq.requiresCentralLine).toBe(false);

    // 3) 15 kg Holliday-Segar + 2 cc/kg/gün KCl
    const hsKCc = evaluateMaintenanceFluid({
      weightKg: 15,
      volumeMethod: "holliday_segar",
      solutionId: "d5_ns",
      kMode: "cc_kg",
      kCcPerKg: 2,
    });
    expect(hsKCc.addedKVolumeMl).toBeCloseTo(30, 4);
    expect(hsKCc.addedKPer500Ml).toBeCloseTo(12, 4);
    expect(hsKCc.totalKConcMeqL).toBeCloseTo(24, 2);

    // 4) 10 kg VYA tabanlı (1500 mL/m²) + Çoklu elektrolit pediatrik idame (hazır 20 mEq/L K) + 20 mEq/L ek KCl (çift K uyarısı)
    const doubleK = evaluateMaintenanceFluid({
      weightKg: 10,
      volumeMethod: "bsa",
      fluidPerM2: 1500,
      solutionId: "izolyte_p",
      kMode: "meq_l",
      kMeqPerL: 20,
    });
    expect(doubleK.dailyMl).toBe(705);
    expect(doubleK.baseKMeq).toBeCloseTo(14.1, 2);
    expect(doubleK.addedKMeq).toBeCloseTo(14.1, 2);
    expect(doubleK.totalKConcMeqL).toBeCloseTo(40, 1);
    expect(doubleK.hasDoubleK).toBe(true);
    expect(doubleK.requiresCentralLine).toBe(false);
    expect(doubleK.anhydrousDextrosePct).toBeCloseTo(4.5456, 3);

    // 5) 10 kg kilo tabanlı (100 mL/kg) + 5 cc/kg/gün KCl → günlük, hız ve santral limit aşımı
    const highK = evaluateMaintenanceFluid({
      weightKg: 10,
      volumeMethod: "kg",
      fluidPerKg: 100,
      solutionId: "d5_ns",
      kMode: "cc_kg",
      kCcPerKg: 5,
    });
    expect(highK.dailyMl).toBe(1000);
    expect(highK.kDailyPerKg).toBe(5);
    expect(highK.kRatePerKgMeqKgH).toBeCloseTo(0.2083, 4);
    expect(highK.totalKConcMeqL).toBe(50);
    expect(highK.exceedsDailyLimit).toBe(true);
    expect(highK.exceedsWeightRateLimit).toBe(true);
    expect(highK.requiresCentralLine).toBe(true);
    expect(highK.anhydrousDextrosePct).toBeNull();
  });

  it("K3 TİTCK KÜB: 9 pediatrik ürün (izolyte_m çıkarıldı), izolyte_s Na 141, 3 düzeyli tonisite ve monohidrat eşdeğeri", () => {
    expect(MAINTENANCE_SOLUTIONS).toHaveLength(9);
    expect(MAINTENANCE_SOLUTIONS.some((s) => (s.id as string) === "izolyte_m")).toBe(false);

    expect(MAINTENANCE_SOLUTIONS_BY_ID.get("izolyte_s")).toMatchObject({
      naMeqL: 141,
      baseKMeqL: 5,
      dextrosePct: 0,
      dextroseForm: "none",
      tonicity: "isotonic",
    });
    expect(MAINTENANCE_SOLUTIONS_BY_ID.get("ringer_lactate")).toMatchObject({
      naMeqL: 130,
      baseKMeqL: 4,
      tonicity: "mildly_hypotonic",
    });
    expect(MAINTENANCE_SOLUTIONS_BY_ID.get("d5_ns")?.tonicity).toBe("isotonic");
    expect(MAINTENANCE_SOLUTIONS_BY_ID.get("ns_09")?.tonicity).toBe("isotonic");
    for (const id of ["d5_half_ns", "d333_third_ns", "d5_fifth_ns", "d5w", "izolyte_p"] as const) {
      expect(MAINTENANCE_SOLUTIONS_BY_ID.get(id)?.tonicity).toBe("hypotonic");
    }

    const third = evaluateMaintenanceFluid({
      weightKg: 10,
      volumeMethod: "holliday_segar",
      solutionId: "d333_third_ns",
      kMode: "none",
    });
    expect(third.anhydrousDextrosePct).toBeCloseTo(3.0273, 3);

    const half = evaluateMaintenanceFluid({
      weightKg: 10,
      volumeMethod: "holliday_segar",
      solutionId: "d5_half_ns",
      kMode: "none",
    });
    expect(half.anhydrousDextrosePct).toBeCloseTo(4.5456, 3);

    const d5w = evaluateMaintenanceFluid({
      weightKg: 10,
      volumeMethod: "holliday_segar",
      solutionId: "d5w",
      kMode: "none",
    });
    expect(d5w.anhydrousDextrosePct).toBeNull();
  });
});

describe("Renal formüller (renal.ts)", () => {
  it("Bedside Schwartz eGFR vektörleri ve KDIGO G1–G5 sınırları", () => {
    expect(bedsideSchwartzEgfr(120, 0.6).egfr).toBeCloseTo(82.6, 2);
    expect(bedsideSchwartzEgfr(90, 2.5).egfr).toBeCloseTo(14.868, 2);
    expect(bedsideSchwartzEgfr(140, 0.5).egfr).toBeCloseTo(115.64, 2);

    expect(classifyKdigoGfr(90).stage).toBe("G1");
    expect(classifyKdigoGfr(60).stage).toBe("G2");
    expect(classifyKdigoGfr(45).stage).toBe("G3a");
    expect(classifyKdigoGfr(30).stage).toBe("G3b");
    expect(classifyKdigoGfr(15).stage).toBe("G4");
    expect(classifyKdigoGfr(14.9).stage).toBe("G5");
  });

  it("CKiD U25 (Pierce 2021) yaş/cinsiyet katsayıları ve kreatinin/sistatin C eGFR", () => {
    const m8 = ckidU25Egfr({ sex: "male", ageYears: 8, heightCm: 120, creatinineMgDl: 0.6 });
    expect(m8.kCreatinine).toBeCloseTo(37.7766, 4);
    expect(m8.egfrCreatinine).toBeCloseTo(75.5531, 4);
    expect(m8.primaryEgfr).toBeCloseTo(75.5531, 4);
    expect(m8.egfrCystatin).toBeNull();
    expect(m8.egfrCombined).toBeNull();

    const f8 = ckidU25Egfr({ sex: "female", ageYears: 8, heightCm: 120, creatinineMgDl: 0.6 });
    expect(f8.kCreatinine).toBeCloseTo(34.9675, 4);
    expect(f8.egfrCreatinine).toBeCloseTo(69.9351, 4);

    const m15 = ckidU25Egfr({ sex: "male", ageYears: 15, heightCm: 170, creatinineMgDl: 0.9, cystatinCMgL: 1.0 });
    expect(m15.kCreatinine).toBeCloseTo(44.5055, 4);
    expect(m15.egfrCreatinine).toBeCloseTo(84.0659, 4);
    expect(m15.kCystatin).toBeCloseTo(87.2, 4);
    expect(m15.egfrCystatin).toBeCloseTo(87.2, 4);
    expect(m15.egfrCombined).toBeCloseTo(85.633, 3);
    expect(m15.primaryEgfr).toBeCloseTo(85.633, 3);

    const f15 = ckidU25Egfr({ sex: "female", ageYears: 15, heightCm: 162, creatinineMgDl: 0.8, cystatinCMgL: 1.0 });
    expect(f15.kCreatinine).toBeCloseTo(38.6486, 4);
    expect(f15.egfrCreatinine).toBeCloseTo(78.2635, 4);
    expect(f15.kCystatin).toBeCloseTo(73.8284, 4);
    expect(f15.egfrCombined).toBeCloseTo(76.046, 3);

    const m20 = ckidU25Egfr({ sex: "male", ageYears: 20, heightCm: 178, creatinineMgDl: 1.0, cystatinCMgL: 0.9 });
    expect(m20.kCreatinine).toBe(50.8);
    expect(m20.egfrCreatinine).toBeCloseTo(90.424, 3);
    expect(m20.kCystatin).toBe(77.1);
    expect(m20.egfrCystatin).toBeCloseTo(85.6667, 4);
    expect(m20.egfrCombined).toBeCloseTo(88.0453, 4);

    const f20 = ckidU25Egfr({ sex: "female", ageYears: 20, heightCm: 165, creatinineMgDl: 0.8, cystatinCMgL: 0.9 });
    expect(f20.kCreatinine).toBe(41.4);
    expect(f20.egfrCreatinine).toBeCloseTo(85.3875, 4);
    expect(f20.kCystatin).toBe(68.3);
    expect(f20.egfrCystatin).toBeCloseTo(75.8889, 4);
    expect(f20.egfrCombined).toBeCloseTo(80.6382, 4);
  });
});

describe("Neonatal ve acil skor formülleri (neonatal.ts & scores.ts)", () => {
  it("Prematüre düzeltilmiş yaş vektörleri ve K-E1 term sınırı", () => {
    const v1 = calculateCorrectedAge({ gestationalWeeks: 28, gestationalDays: 0, chronologicalDays: 120 });
    expect(v1.isTerm).toBe(false);
    expect(v1.prematurityDeficitDays).toBe(84);
    expect(v1.correctedDays).toBe(36);
    expect(v1.postmenstrualDays).toBe(316);

    const v2 = calculateCorrectedAge({ gestationalWeeks: 32, gestationalDays: 3, chronologicalDays: 30 });
    expect(v2.prematurityDeficitDays).toBe(53);
    expect(v2.correctedDays).toBe(-23);
    expect(v2.postmenstrualDays).toBe(257);

    // K-E1: 37+0 ve 38+2 term doğumlarda eksik 0 gün olmalıdır
    const v3 = calculateCorrectedAge({ gestationalWeeks: 37, gestationalDays: 0, chronologicalDays: 14 });
    expect(v3.isTerm).toBe(true);
    expect(v3.prematurityDeficitDays).toBe(0);
    expect(v3.correctedDays).toBe(14);

    const v4 = calculateCorrectedAge({ gestationalWeeks: 38, gestationalDays: 2, chronologicalDays: 60 });
    expect(v4.isTerm).toBe(true);
    expect(v4.prematurityDeficitDays).toBe(0);
    expect(v4.correctedDays).toBe(60);
  });

  it("pGKS toplamı ve şiddet sınıflaması", () => {
    expect(calculatePediatricGcs({ eye: 4, verbal: 5, motor: 6 })).toMatchObject({ total: 15, severity: "mild" });
    expect(calculatePediatricGcs({ eye: 3, verbal: 3, motor: 4 })).toMatchObject({ total: 10, severity: "moderate" });
    expect(calculatePediatricGcs({ eye: 2, verbal: 2, motor: 4 })).toMatchObject({ total: 8, severity: "severe" });
    expect(calculatePediatricGcs({ eye: 1, verbal: 1, motor: 1 })).toMatchObject({ total: 3, severity: "severe" });
  });

  it("Westley krup skoru ve K-E3 bağımsız kırmızı alarm kuralı", () => {
    expect(
      calculateWestleyCroup({ stridor: 0, retractions: 0, airEntry: 0, cyanosis: 0, consciousness: 0 })
    ).toMatchObject({
      total: 0,
      hasRedFlag: false,
      severity: "mild",
    });
    expect(
      calculateWestleyCroup({ stridor: 1, retractions: 2, airEntry: 1, cyanosis: 0, consciousness: 0 })
    ).toMatchObject({
      total: 4,
      hasRedFlag: false,
      severity: "moderate",
    });
    // K-E3: Düşük toplam puan (4/17) + siyanoz → kırmızı alarm
    expect(
      calculateWestleyCroup({ stridor: 0, retractions: 0, airEntry: 0, cyanosis: 4, consciousness: 0 })
    ).toMatchObject({
      total: 4,
      hasRedFlag: true,
      severity: "moderate",
      tone: "critical",
    });
    // K1 (Bjornson & Johnson, CMAJ 2013): 3–5 Orta, 6–11 Ağır
    expect(
      calculateWestleyCroup({ stridor: 2, retractions: 2, airEntry: 1, cyanosis: 0, consciousness: 0 })
    ).toMatchObject({
      total: 5,
      hasRedFlag: false,
      severity: "moderate",
      tone: "warning",
    });
    expect(
      calculateWestleyCroup({ stridor: 2, retractions: 3, airEntry: 1, cyanosis: 0, consciousness: 0 })
    ).toMatchObject({
      total: 6,
      hasRedFlag: false,
      severity: "severe",
      tone: "critical",
    });
    expect(
      calculateWestleyCroup({ stridor: 2, retractions: 3, airEntry: 2, cyanosis: 4, consciousness: 0 })
    ).toMatchObject({
      total: 11,
      hasRedFlag: true,
      severity: "severe",
    });
    expect(
      calculateWestleyCroup({ stridor: 2, retractions: 3, airEntry: 2, cyanosis: 5, consciousness: 5 })
    ).toMatchObject({
      total: 17,
      hasRedFlag: true,
      severity: "impending_failure",
    });
  });

  it("Apgar skoru toplamı ve AAP/ACOG sınıflaması", () => {
    expect(calculateApgarTotal({ appearance: 2, pulse: 2, grimace: 2, activity: 2, respiration: 2 })).toMatchObject({
      total: 10,
      category: "reassuring",
    });
    expect(calculateApgarTotal({ appearance: 1, pulse: 2, grimace: 1, activity: 1, respiration: 1 })).toMatchObject({
      total: 6,
      category: "moderately_abnormal",
    });
    expect(calculateApgarTotal({ appearance: 0, pulse: 1, grimace: 0, activity: 1, respiration: 1 })).toMatchObject({
      total: 3,
      category: "low",
    });
    expect(calculateApgarTotal({ appearance: 0, pulse: 0, grimace: 0, activity: 0, respiration: 0 })).toMatchObject({
      total: 0,
      category: "low",
    });
  });
});

describe("Mayi kontrolü formülleri (fluidCheck.ts)", () => {
  const baseFluid = {
    weightKg: 10,
    method: "holliday_segar" as const,
    fluidPerM2: null,
    fluidPerKg: null,
    otherFluidsMl: 0,
    infusionHours: 24,
    na09Ml: 480,
    na3Ml: 0,
    bicarb42Ml: 0,
    bicarb84Ml: 0,
    kVolumeMl: 20,
    dex5Ml: 0,
    dex10Ml: 500,
    dex20Ml: 0,
    dex30Ml: 0,
    dex50Ml: 0,
    otherKDailyMeq: null,
    otherKRateMeqH: null,
  };

  it("temel 10 kg olgusu altın standart vektörleri", () => {
    const res = evaluateFluidCheck(baseFluid);
    expect(res.targetMl).toBe(1000);
    expect(res.bagVolumeMl).toBe(1000);
    expect(res.infusionRateMlH).toBeCloseTo(41.667, 2);
    expect(res.naConcMeqL).toBeCloseTo(73.92, 2);
    expect(res.nearestNaRef).toMatchObject({ label: "1/2 SF", concentrationMeqL: 77 });
    expect(res.nearestNaRef?.diffMeqL).toBeCloseTo(-3.08, 2);
    expect(res.kConcMeqL).toBeCloseTo(20, 4);
    expect(res.bagKRatePerKgMeqKgH).toBeCloseTo(0.0833, 3);
    expect(res.bagKDailyPerKgMeqKgDay).toBeCloseTo(2, 4);
    expect(res.kLimits.daily.status).toBe("within");
    expect(res.kLimits.weightRate.status).toBe("within");
    expect(res.kLimits.absRate.status).toBe("within");
    expect(res.dextrosePct).toBeCloseTo(5, 4);
    expect(res.infusionGihMgKgMin).toBeCloseTo(3.472, 2);
    expect(res.avg24hGihMgKgMin).toBeCloseTo(3.472, 2);
    expect(res.osmolarityMosmL).toBeCloseTo(465.371, 2);
    expect(res.vascularAccess.overall).toBe("peripheral");
  });

  it("8 saatlik infüzyonda K hız limiti aşımı ve farklı infüzyon/24 sa ortalama GİH", () => {
    const res = evaluateFluidCheck({ ...baseFluid, infusionHours: 8 });
    expect(res.bagKRatePerKgMeqKgH).toBeCloseTo(0.25, 4);
    expect(res.kLimits.weightRate.status).toBe("exceeded");
    expect(res.kLimits.daily.status).toBe("within");
    expect(res.kLimits.absRate.status).toBe("within");
    expect(res.infusionGihMgKgMin).toBeCloseTo(10.417, 2);
    expect(res.avg24hGihMgKgMin).toBeCloseTo(3.472, 2);
  });

  it("K günlük doz/hız/konsantrasyon ve uyumsuz dekstroz + ozmolarite", () => {
    const highK = evaluateFluidCheck({ ...baseFluid, dex10Ml: 470, kVolumeMl: 50 });
    expect(highK.kLimits.daily.status).toBe("exceeded");
    expect(highK.kLimits.weightRate.status).toBe("exceeded");
    expect(highK.kLimits.absRate.status).toBe("within");
    expect(highK.kConcMeqL).toBeCloseTo(50, 4);
    expect(highK.vascularAccess.potassium).toBe("central");
    expect(highK.vascularAccess.overall).toBe("central");

    const dex50 = evaluateFluidCheck({ ...baseFluid, dex10Ml: 0, dex50Ml: 500 });
    expect(dex50.dextrosePct).toBeCloseTo(25, 4);
    expect(dex50.vascularAccess.dextrose).toBe("incompatible");
    expect(dex50.vascularAccess.overall).toBe("incompatible");
    expect(dex50.osmolarityMosmL).toBeCloseTo(1575.495, 1);
    expect(dex50.infusionGihMgKgMin).toBeCloseTo(17.361, 2);
  });

  it("VYA 2 m² tavanı, hedef 4.000 mL tavanı, Na=0 ve ayrı sıvı K durumları", () => {
    const bsaCap = evaluateFluidCheck({
      ...baseFluid,
      weightKg: 100,
      method: "bsa",
      fluidPerM2: 1500,
    });
    expect(bsaCap.rawBsaM2).toBeCloseTo(2.142, 2);
    expect(bsaCap.effectiveBsaM2).toBe(2);
    expect(bsaCap.bsaCapped).toBe(true);
    expect(bsaCap.targetMl).toBe(3000);

    const targetCap = evaluateFluidCheck({
      ...baseFluid,
      weightKg: 60,
      method: "kg",
      fluidPerKg: 100,
    });
    expect(targetCap.rawTargetMl).toBe(6000);
    expect(targetCap.targetMl).toBe(4000);
    expect(targetCap.targetCapped).toBe(true);

    const noNa = evaluateFluidCheck({ ...baseFluid, na09Ml: 0, kVolumeMl: 0, dex10Ml: 1000 });
    expect(noNa.nearestNaRef).toBeNull();
    expect(noNa.hasAnyK).toBe(false);

    // B1: 1/3 SF (51 mEq/L) ve 1/5 SF (%0,2 NaCl, 34 mEq/L) TİTCK KÜB değerleriyle hizalıdır.
    const refThird = evaluateFluidCheck({ ...baseFluid, na09Ml: 330, dex10Ml: 650 });
    expect(refThird.nearestNaRef).toMatchObject({ label: "1/3 SF", concentrationMeqL: 51 });
    const refFifth = evaluateFluidCheck({ ...baseFluid, na09Ml: 220, dex10Ml: 760 });
    expect(refFifth.nearestNaRef).toMatchObject({ label: "1/5 SF (%0,2 NaCl)", concentrationMeqL: 34 });

    // Ayrı sıvı varken K verisi eksikse: mayi içi limit içinde olanlar "missing", tek başına aşanlar "exceeded" kalır.
    const missingOtherK = evaluateFluidCheck({
      ...baseFluid,
      otherFluidsMl: 200,
      dex10Ml: 470,
      kVolumeMl: 50,
    });
    expect(missingOtherK.hasMissingOtherK).toBe(true);
    expect(missingOtherK.kLimits.daily.status).toBe("exceeded");
    expect(missingOtherK.kLimits.weightRate.status).toBe("exceeded");
    expect(missingOtherK.kLimits.absRate.status).toBe("missing");

    // Birleşik K değerlendirmesi: ayrı sıvı K eklendiğinde toplam aşar.
    const combinedExceeded = evaluateFluidCheck({
      ...baseFluid,
      otherFluidsMl: 200,
      otherKDailyMeq: 25,
      otherKRateMeqH: 1.5,
    });
    expect(combinedExceeded.kLimits.daily.status).toBe("exceeded");
    expect(combinedExceeded.kLimits.weightRate.status).toBe("exceeded");
    expect(combinedExceeded.kLimits.absRate.status).toBe("within");
  });

  it("Kaliphos (KPO₄): birleşik potasyum, teorik 1,6 mOsm/mL ozmolarite ve fosfat limitleri", () => {
    // 10 kg, 10 mL KCl + 10 mL KPO₄ → 20 mEq K⁺, 6 mmol PO₄ (0,6 mmol/kg/gün)
    const mixed = evaluateFluidCheck({
      ...baseFluid,
      kVolumeMl: 10,
      kpo4Ml: 10,
    });
    expect(mixed.bagVolumeMl).toBe(1000);
    expect(mixed.kclKMeq).toBe(10);
    expect(mixed.kpo4KMeq).toBe(10);
    expect(mixed.bagKMeq).toBe(20);
    expect(mixed.kConcMeqL).toBeCloseTo(20, 4);
    expect(mixed.po4Mmol).toBeCloseTo(6, 4);
    expect(mixed.po4ConcMmolL).toBeCloseTo(6, 4);
    expect(mixed.po4DailyPerKgMmolKgDay).toBeCloseTo(0.6, 4);
    expect(mixed.po4RatePerKgMmolKgH).toBeCloseTo(0.025, 4);
    expect(mixed.hasAnyPo4).toBe(true);
    expect(mixed.po4Limits.dailyPerKg.exceeded).toBe(false);
    expect(mixed.po4Limits.dailyAbs.exceeded).toBe(false);
    expect(mixed.po4Limits.weightRate.exceeded).toBe(false);

    // 20 mL KPO₄ vs 20 mL KCl: KPO₄ = 1,6 mOsm/mL (32 mOsm), KCl = 2,0 mOsm/mL (40 mOsm) → 1.000 mL'de 8 mOsm/L fark
    const kclOnly = evaluateFluidCheck(baseFluid);
    const kpo4Only = evaluateFluidCheck({ ...baseFluid, kVolumeMl: 0, kpo4Ml: 20 });
    expect(kpo4Only.bagKMeq).toBe(20);
    expect(kpo4Only.po4Mmol).toBeCloseTo(12, 4);
    expect(kclOnly.osmolarityMosmL - kpo4Only.osmolarityMosmL).toBeCloseTo(8, 4);

    // Fosfat günlük limit aşımı: 10 kg, 35 mL KPO₄ → K 3,5 mEq/kg/gün (sınır içinde), PO₄ 2,1 mmol/kg/gün (aşıyor)
    const po4DailyHigh = evaluateFluidCheck({ ...baseFluid, dex10Ml: 485, kVolumeMl: 0, kpo4Ml: 35 });
    expect(po4DailyHigh.kLimits.daily.status).toBe("within");
    expect(po4DailyHigh.po4Limits.dailyPerKg.exceeded).toBe(true);
    expect(po4DailyHigh.po4Limits.dailyAbs.exceeded).toBe(false);

    // Mutlak günlük fosfat limit aşımı: 60 kg, 120 mL KPO₄ → 72 mmol/gün (> 70 mmol/gün)
    const po4AbsHigh = evaluateFluidCheck({
      ...baseFluid,
      weightKg: 60,
      na09Ml: 1000,
      dex10Ml: 880,
      kVolumeMl: 0,
      kpo4Ml: 120,
    });
    expect(po4AbsHigh.po4Limits.dailyPerKg.exceeded).toBe(false);
    expect(po4AbsHigh.po4Limits.dailyAbs.exceeded).toBe(true);
  });
});

describe("Pediatrik Kan Basıncı — AAP 2017", () => {
  it("Tablo 4 (erkek) ve Tablo 5 (kız) yapısal bütünlüğü: 1–17 yaş, 7 sütun, artan boy ve p50 < p90 < p95", () => {
    for (const table of [AAP_BP_2017_MALE, AAP_BP_2017_FEMALE]) {
      for (let age = 1; age <= 17; age += 1) {
        const row = table[age];
        expect(row).toBeDefined();
        expect(row.age).toBe(age);
        expect(row.heightCm).toHaveLength(BP_HEIGHT_PERCENTILES.length);
        expect(row.sbp50).toHaveLength(7);
        expect(row.sbp90).toHaveLength(7);
        expect(row.sbp95).toHaveLength(7);
        expect(row.dbp50).toHaveLength(7);
        expect(row.dbp90).toHaveLength(7);
        expect(row.dbp95).toHaveLength(7);
        for (let i = 0; i < 7; i += 1) {
          if (i > 0) {
            expect(row.heightCm[i]).toBeGreaterThan(row.heightCm[i - 1]);
          }
          expect(row.sbp50[i]).toBeLessThan(row.sbp90[i]);
          expect(row.sbp90[i]).toBeLessThan(row.sbp95[i]);
          expect(row.dbp50[i]).toBeLessThan(row.dbp90[i]);
          expect(row.dbp90[i]).toBeLessThan(row.dbp95[i]);
        }
      }
    }
  });

  it("UpToDate/AAP 2017 PDF nokta kontrolleri (erkek ve kız)", () => {
    // Erkek 1y P5 (77.2 cm)
    const m1 = evaluatePediatricBp({ sex: "male", ageYears: 1, heightCm: 77.2 });
    expect(m1.heightPercentile).toBe(5);
    expect(m1.percentiles).toEqual({
      sbp50: 85,
      sbp90: 98,
      sbp95: 102,
      sbp95Plus12: 114,
      dbp50: 40,
      dbp90: 52,
      dbp95: 54,
      dbp95Plus12: 66,
    });

    // Erkek 8y P50 (131.0 cm)
    const m8 = evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131.0 });
    expect(m8.heightPercentile).toBe(50);
    expect(m8.percentiles).toEqual({
      sbp50: 98,
      sbp90: 110,
      sbp95: 114,
      sbp95Plus12: 126,
      dbp50: 59,
      dbp90: 71,
      dbp95: 74,
      dbp95Plus12: 86,
    });

    // Erkek 12y P95 (165.5 cm): "whichever is lower" kuralı devreye girer
    const m12 = evaluatePediatricBp({ sex: "male", ageYears: 12, heightCm: 165.5 });
    expect(m12.isAdolescent).toBe(false);
    expect(m12.percentiles.sbp90).toBe(122);
    expect(m12.percentiles.sbp95).toBe(128);
    expect(m12.percentiles.sbp95Plus12).toBe(140);
    expect(m12.percentiles.dbp90).toBe(76);
    expect(m12.percentiles.dbp95).toBe(79);
    expect(m12.percentiles.dbp95Plus12).toBe(91);
    expect(m12.sbpThresholds).toEqual({ elevatedMin: 120, stage1Min: 128, stage2Min: 140, emergencyAbove: 158 });
    expect(m12.dbpThresholds).toEqual({ elevatedMin: 76, stage1Min: 79, stage2Min: 90, emergencyAbove: 109 });

    // Erkek 13y P10 (150.0 cm): bilgi tablosu + sabit ≥13 yaş eşikleri
    const m13 = evaluatePediatricBp({ sex: "male", ageYears: 13, heightCm: 150.0 });
    expect(m13.isAdolescent).toBe(true);
    expect(m13.percentiles.dbp50).toBe(60);
    expect(m13.percentiles.sbp95).toBe(120);
    expect(m13.percentiles.dbp95).toBe(78);
    expect(m13.sbpThresholds).toEqual({ elevatedMin: 120, stage1Min: 130, stage2Min: 140, emergencyAbove: 180 });
    expect(m13.dbpThresholds).toEqual({ elevatedMin: 80, stage1Min: 80, stage2Min: 90, emergencyAbove: 120 });

    // Erkek 17y P95 (187.5 cm)
    const m17 = evaluatePediatricBp({ sex: "male", ageYears: 17, heightCm: 187.5 });
    expect(m17.percentiles.sbp50).toBe(118);
    expect(m17.percentiles.sbp90).toBe(134);
    expect(m17.percentiles.sbp95).toBe(138);
    expect(m17.percentiles.dbp50).toBe(70);
    expect(m17.percentiles.dbp90).toBe(83);
    expect(m17.percentiles.dbp95).toBe(87);

    // Kız 1y P50 (80.8 cm)
    const f1 = evaluatePediatricBp({ sex: "female", ageYears: 1, heightCm: 80.8 });
    expect(f1.percentiles.sbp50).toBe(86);
    expect(f1.percentiles.sbp90).toBe(100);
    expect(f1.percentiles.sbp95).toBe(103);
    expect(f1.percentiles.dbp50).toBe(43);
    expect(f1.percentiles.dbp90).toBe(56);
    expect(f1.percentiles.dbp95).toBe(60);

    // Kız 7y P25 (121.1 cm)
    const f7 = evaluatePediatricBp({ sex: "female", ageYears: 7, heightCm: 121.1 });
    expect(f7.percentiles.sbp50).toBe(94);
    expect(f7.percentiles.sbp90).toBe(107);
    expect(f7.percentiles.sbp95).toBe(111);
    expect(f7.percentiles.dbp50).toBe(56);
    expect(f7.percentiles.dbp90).toBe(69);
    expect(f7.percentiles.dbp95).toBe(73);

    // Kız 14y P75 (165.7 cm): bilgi tablosu + sabit ≥13 yaş eşikleri
    const f14 = evaluatePediatricBp({ sex: "female", ageYears: 14, heightCm: 165.7 });
    expect(f14.isAdolescent).toBe(true);
    expect(f14.percentiles.sbp50).toBe(109);
    expect(f14.percentiles.sbp90).toBe(123);
    expect(f14.percentiles.sbp95).toBe(126);
    expect(f14.percentiles.dbp50).toBe(66);
    expect(f14.percentiles.dbp90).toBe(77);
    expect(f14.percentiles.dbp95).toBe(81);
    expect(f14.sbpThresholds.stage1Min).toBe(130);
    expect(f14.dbpThresholds.stage1Min).toBe(80);
  });

  it("yaş yuvarlama (0,5 ve üstü bir üst yaşa) ve 12,5–<13 sınır kuralı", () => {
    expect(roundBpTableAge(8.49)).toBe(8);
    expect(roundBpTableAge(8.5)).toBe(9);
    expect(roundBpTableAge(8.6)).toBe(9);

    const b126 = evaluatePediatricBp({ sex: "male", ageYears: 12.6, heightCm: 160.3 });
    expect(b126.tableAge).toBe(13);
    expect(b126.isAdolescent).toBe(false);
    expect(b126.sbpThresholds.stage1Min).toBe(125); // P95 (125) < 130

    const b130 = evaluatePediatricBp({ sex: "male", ageYears: 13.0, heightCm: 160.3 });
    expect(b130.tableAge).toBe(13);
    expect(b130.isAdolescent).toBe(true);
    expect(b130.sbpThresholds.stage1Min).toBe(130);
  });

  it("boy sütunu eşleme, uç değer sabitleme ve eşit mesafede koruyucu düşük sütun", () => {
    const row = AAP_BP_2017_MALE[8];
    expect(matchHeightColumn(row, 110)).toEqual({ index: 0, status: "below_p5" });
    expect(matchHeightColumn(row, 150)).toEqual({ index: 6, status: "above_p95" });
    // P25 = 127.0, P50 = 131.0 → tam orta nokta 129.0 → koruyucu düşük sütun (index 2 = P25)
    expect(matchHeightColumn(row, 129.0)).toEqual({ index: 2, status: "matched" });
    expect(matchHeightColumn(row, 129.1)).toEqual({ index: 3, status: "matched" });
    // Boy girilmediyse medyan P50 (indeks 3) varsayılır
    expect(matchHeightColumn(row, null)).toEqual({ index: 3, status: "assumed_p50" });
    expect(matchHeightColumn(row, undefined)).toEqual({ index: 3, status: "assumed_p50" });
    const assumed = evaluatePediatricBp({ sex: "male", ageYears: 8 });
    expect(assumed.heightMatchStatus).toBe("assumed_p50");
    expect(assumed.heightColIndex).toBe(3);
    expect(assumed.heightPercentile).toBe(50);
    expect(assumed.heightColCm).toBe(131.0);
    expect(assumed.sbpThresholds.stage1Min).toBe(114);
    expect(assumed.dbpThresholds.stage1Min).toBe(74);
  });

  it("1–<13 ve ≥13 yaş sınıflama, DKB baskınlığı ve acil eşik sınırları", () => {
    // Erkek 8y P50: Normal <110/<71, Yüksek 110–113/71–73, Evre 1 ≥114/74, Evre 2 ≥126/86, Acil >144/104
    expect(
      evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 109, dbp: 70 }).overallCategory?.id
    ).toBe("normal");
    expect(
      evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 110, dbp: 70 }).overallCategory?.id
    ).toBe("elevated");
    // DKB baskınlığı: SKB normal ama DKB Evre 1 → genel Evre 1 HT
    const dbpDriven = evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 100, dbp: 74 });
    expect(dbpDriven.sbpCategory?.id).toBe("normal");
    expect(dbpDriven.dbpCategory?.id).toBe("stage1");
    expect(dbpDriven.overallCategory?.id).toBe("stage1");

    expect(
      evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 126, dbp: 70 }).overallCategory?.id
    ).toBe("stage2");

    // Acil eşik (<13y): tam P95+30 = 144/104 → false; 145 veya 105 → true
    expect(
      evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 144, dbp: 104 }).isEmergencyThreshold
    ).toBe(false);
    const emSbp = evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 145, dbp: 90 });
    expect(emSbp.isEmergencyThreshold).toBe(true);
    expect(emSbp.emergencyTriggeredBy).toEqual(["sbp"]);
    const emDbp = evaluatePediatricBp({ sex: "male", ageYears: 8, heightCm: 131, sbp: 130, dbp: 105 });
    expect(emDbp.isEmergencyThreshold).toBe(true);
    expect(emDbp.emergencyTriggeredBy).toEqual(["dbp"]);

    // ≥13 yaş sabit kurallar
    expect(
      evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 125, dbp: 78 }).overallCategory?.id
    ).toBe("elevated");
    // DKB ≥ 80 doğrudan Evre 1 HT
    const adolDbp = evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 118, dbp: 80 });
    expect(adolDbp.sbpCategory?.id).toBe("normal");
    expect(adolDbp.dbpCategory?.id).toBe("stage1");
    expect(adolDbp.overallCategory?.id).toBe("stage1");

    expect(
      evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 140, dbp: 85 }).overallCategory?.id
    ).toBe("stage2");
    expect(
      evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 180, dbp: 120 }).isEmergencyThreshold
    ).toBe(false);
    expect(
      evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 181, dbp: 100 }).isEmergencyThreshold
    ).toBe(true);
    expect(
      evaluatePediatricBp({ sex: "female", ageYears: 15, heightCm: 162, sbp: 150, dbp: 121 }).isEmergencyThreshold
    ).toBe(true);
  });

  it("AAP 2017 Tablo 4/5: 17 yaş kız P5 boy = 152,4 cm ve tüm yaş/cinsiyet satırlarında monoton artan boy persentilleri", () => {
    const f17 = evaluatePediatricBp({ sex: "female", ageYears: 17, heightCm: 153.5 });
    expect(f17.row.heightCm[0]).toBe(152.4);
    expect(f17.heightMatchStatus).toBe("matched");

    for (const table of [AAP_BP_2017_MALE, AAP_BP_2017_FEMALE]) {
      for (let age = 1; age <= 17; age += 1) {
        const heights = table[age].heightCm;
        for (let i = 1; i < heights.length; i += 1) {
          expect(heights[i]).toBeGreaterThan(heights[i - 1]);
        }
        if (age > 1) {
          for (let i = 0; i < heights.length; i += 1) {
            expect(heights[i]).toBeGreaterThanOrEqual(table[age - 1].heightCm[i]);
          }
        }
      }
    }
  });
});

describe("Vital Bulgu Sınırları — PALS 2025 & AAP 2017", () => {
  it("6 PALS yaş grubu ve hipotansiyon SKB sınırları (≥10 yaş sabit < 90 dahil)", () => {
    // Yenidoğan (<28 gün)
    expect(selectPalsAgeGroup(0, 0).id).toBe("neonate");
    expect(palsHypotensionSbp(0, 0)).toBe(60);
    expect(selectPalsAgeGroup(27, 0).id).toBe("neonate");
    expect(palsHypotensionSbp(27, 0)).toBe(60);

    // Süt Çocuğu (28 gün–<1 yaş)
    expect(selectPalsAgeGroup(28, 0).id).toBe("infant");
    expect(palsHypotensionSbp(28, 0)).toBe(70);
    const m11 = resolveDirectAge(11 / 12);
    expect(selectPalsAgeGroup(m11.totalDays, m11.completedYears).id).toBe("infant");
    expect(palsHypotensionSbp(m11.totalDays, m11.completedYears)).toBe(70);

    // Oyun Çocuğu (1–<3 yaş)
    const y1 = resolveDirectAge(1);
    expect(selectPalsAgeGroup(y1.totalDays, y1.completedYears).id).toBe("toddler");
    expect(palsHypotensionSbp(y1.totalDays, y1.completedYears)).toBe(72);
    const y29 = resolveDirectAge(2.9);
    expect(selectPalsAgeGroup(y29.totalDays, y29.completedYears).id).toBe("toddler");
    expect(palsHypotensionSbp(y29.totalDays, y29.completedYears)).toBe(74);

    // Okul Öncesi (3–<6 yaş)
    const y3 = resolveDirectAge(3);
    expect(selectPalsAgeGroup(y3.totalDays, y3.completedYears).id).toBe("preschool");
    expect(palsHypotensionSbp(y3.totalDays, y3.completedYears)).toBe(76);
    const y59 = resolveDirectAge(5.9);
    expect(selectPalsAgeGroup(y59.totalDays, y59.completedYears).id).toBe("preschool");
    expect(palsHypotensionSbp(y59.totalDays, y59.completedYears)).toBe(80);

    // Okul Çağı (6–<12 yaş): 6–9 yaş 70+2×yaş, 10–11 yaş sabit 90
    const y6 = resolveDirectAge(6);
    expect(selectPalsAgeGroup(y6.totalDays, y6.completedYears).id).toBe("school_age");
    expect(palsHypotensionSbp(y6.totalDays, y6.completedYears)).toBe(82);
    const y9 = resolveDirectAge(9);
    expect(palsHypotensionSbp(y9.totalDays, y9.completedYears)).toBe(88);
    const y10 = resolveDirectAge(10);
    expect(selectPalsAgeGroup(y10.totalDays, y10.completedYears).id).toBe("school_age");
    expect(palsHypotensionSbp(y10.totalDays, y10.completedYears)).toBe(90);
    const y11 = resolveDirectAge(11);
    expect(selectPalsAgeGroup(y11.totalDays, y11.completedYears).id).toBe("school_age");
    expect(palsHypotensionSbp(y11.totalDays, y11.completedYears)).toBe(90);

    // Adolesan (12–<18 yaş)
    for (const age of [12, 15, 17]) {
      const r = evaluatePediatricVitalLimits({ sex: "male", ...resolveDirectAge(age) });
      expect(r.group.id).toBe("adolescent");
      expect(r.hypotensionSbp).toBe(90);
      expect(r.isOverPalsTableAge).toBe(age >= 16);
    }
  });

  it("calculateCalendarAge: tam doğum günü, ay borçlanması, 27 vs 28 gün ve ters tarih reddi", () => {
    // Tam 1. yaş günü → completedYears = 1, ageYearsDecimal = 1
    expect(calculateCalendarAge("2025-12-20", "2026-12-20")).toEqual({
      totalDays: 365,
      completedYears: 1,
      remainingMonths: 0,
      remainingDays: 0,
      ageYearsDecimal: 1,
    });

    // Artık yıl / ay borçlanması (31 Ocak → 1 Mart 2024: 29 Şubat dahil)
    const leap = calculateCalendarAge("2024-01-31", "2024-03-01")!;
    expect(leap.completedYears).toBe(0);
    expect(leap.remainingMonths).toBe(1);
    expect(leap.remainingDays).toBe(1);
    expect(leap.totalDays).toBe(30);

    // 27 gün vs 28 gün sınırları
    expect(calculateCalendarAge("2026-11-23", "2026-12-20")?.totalDays).toBe(27);
    expect(calculateCalendarAge("2026-11-22", "2026-12-20")?.totalDays).toBe(28);

    // Ters tarih → null
    expect(calculateCalendarAge("2026-12-21", "2026-12-20")).toBeNull();
  });

  it("çift yuvarlama (PALS aşağı, KB P95 NEF-03), <1 yaş null ve ≥13 yaş bilgi tablosu", () => {
    // Erkek 8,5 yaş → PALS tamamlanan 8 (SKB < 86), KB P95 yuvarlanmış 9 yaş P50 (115/76)
    const y85 = evaluatePediatricVitalLimits({ sex: "male", ...resolveDirectAge(8.5) });
    expect(y85.completedYears).toBe(8);
    expect(y85.hypotensionSbp).toBe(86);
    expect(y85.bpP95).toEqual({ tableAge: 9, heightP50Cm: 136.3, sbp95: 115, dbp95: 76 });
    expect(y85.isAdolescentBpRule).toBe(false);

    // < 1 yaş → KB P95 yok (null)
    const infant = evaluatePediatricVitalLimits({ sex: "female", ...resolveDirectAge(0.5) });
    expect(infant.bpP95).toBeNull();

    // Kız 15 yaş → isAdolescentBpRule: true, tablo P95 (126/81)
    const f15 = evaluatePediatricVitalLimits({ sex: "female", ...resolveDirectAge(15) });
    expect(f15.isAdolescentBpRule).toBe(true);
    expect(f15.bpP95).toEqual({ tableAge: 15, heightP50Cm: 162.3, sbp95: 126, dbp95: 81 });
  });
});

describe("Mayi Hesaplama ters çözücüsü (fluidCalculator.ts)", () => {
  const baseInput: FluidCalculatorInput = {
    ageDays: 365 * 2,
    weightKg: 10,
    method: "holliday_segar",
    fluidPerM2: null,
    fluidPerKg: null,
    otherFluidsMl: 0,
    infusionHours: 24,
    targetGihMgKgMin: 4,
    targetNaMeqL: 77,
    na3Policy: "na3_primary",
    kMode: "none",
    kMeqPerL: null,
    kMeqPerKgDay: null,
    kpo4Mode: "none",
    kpo4MmolPerKgDay: null,
    kpo4Ml: null,
    bicarbForm: "none",
    bicarbMeq: null,
    otherKDailyMeq: null,
    otherKRateMeqH: null,
  };

  it("referans Mikst Mayi olgusu (20 kg, 1.200 mL, 1/3 SF 51 mEq/L, GİH 6): %3 NaCl bazlı + %10/%20 Dekstroz + Santral", () => {
    const out = calculateInverseFluid({
      ...baseInput,
      weightKg: 20,
      method: "kg",
      fluidPerKg: 60,
      targetNaMeqL: 51,
      targetGihMgKgMin: 6,
      na3Policy: "na3_primary",
    });
    expect(out.usedNa3).toBe(true);
    expect(out.components.na09Ml).toBe(0);
    expect(out.components.na3Ml).toBe(119);
    expect(out.components.dex10Ml).toBe(433);
    expect(out.components.dex20Ml).toBe(648);
    expect(out.components.dex30Ml).toBe(0);
    expect(out.deviations.dexPairLabel).toBe("%10 + %20 Dekstroz");
    expect(out.check.bagVolumeMl).toBe(1200);
    expect(out.check.hasVolumeMismatch).toBe(false);
    expect(out.check.dextrosePct).toBeCloseTo(14.4, 1);
    expect(out.check.vascularAccess.dextrose).toBe("central");
    expect(out.check.naConcMeqL).toBeCloseTo(50.9, 1);
    expect(out.check.infusionGihMgKgMin).toBeCloseTo(6, 1);
  });

  it("standart hipotonik (10 kg, 1/2 SF 77 mEq/L, GİH 4): na3_primary vs na09_only, evaluateFluidCheck ile birebir", () => {
    const out = calculateInverseFluid(baseInput);
    expect(out.usedNa3).toBe(true);
    expect(out.components.na09Ml).toBe(0);
    expect(out.components.na3Ml).toBe(150);
    expect(out.components.dex5Ml).toBeGreaterThan(0);
    expect(out.components.dex10Ml).toBeGreaterThan(0);
    expect(out.components.dex20Ml).toBe(0);
    expect(out.deviations.dexPairLabel).toBe("%5 + %10 Dekstroz");

    expect(out.check.bagVolumeMl).toBe(1000);
    expect(out.check.hasVolumeMismatch).toBe(false);
    expect(out.check.naConcMeqL).toBeCloseTo(77, 1);
    expect(out.check.infusionGihMgKgMin).toBeCloseTo(4, 1);

    // 500 mL şişe ölçeği toplamı tam 500 mL olmalıdır
    const bottle500Sum = out.recipeLines.reduce((sum, l) => sum + l.per500Ml, 0);
    expect(bottle500Sum).toBeCloseTo(500, 6);

    // na09_only modu: %0,9 NaCl + %10/%20 Dekstroz
    const na09Only = calculateInverseFluid({ ...baseInput, na3Policy: "na09_only" });
    expect(na09Only.usedNa3).toBe(false);
    expect(na09Only.components.na3Ml).toBe(0);
    expect(na09Only.components.na09Ml).toBe(500);
    expect(na09Only.deviations.dexPairLabel).toBe("%10 + %20 Dekstroz");

    // Doğrudan evaluateFluidCheck ile %100 aynı sonuç
    const rechecked = evaluateFluidCheck({
      weightKg: baseInput.weightKg,
      method: baseInput.method,
      fluidPerM2: null,
      fluidPerKg: null,
      otherFluidsMl: 0,
      infusionHours: 24,
      ...out.components,
      otherKDailyMeq: null,
      otherKRateMeqH: null,
    });
    expect(rechecked).toEqual(out.check);
  });

  it("izotonik SF 154 mEq/L + GİH 3,5: na3_primary ile %5+%10 D yeter, na09_only modda sapma uyarısı verir", () => {
    const primaryOut = calculateInverseFluid({ ...baseInput, targetNaMeqL: 154, targetGihMgKgMin: 3.5 });
    expect(primaryOut.usedNa3).toBe(true);
    expect(primaryOut.components.na09Ml).toBe(0);
    expect(primaryOut.components.na3Ml).toBe(300);
    expect(primaryOut.deviations.dexPairLabel).toBe("%5 + %10 Dekstroz");
    expect(primaryOut.components.dex50Ml).toBe(0);
    expect(primaryOut.check.bagVolumeMl).toBe(1000);
    expect(primaryOut.check.naConcMeqL).toBeCloseTo(154, 0);
    expect(primaryOut.check.infusionGihMgKgMin).toBeCloseTo(3.5, 1);
    expect(primaryOut.deviations.na3DisabledShortfall).toBe(false);

    const na09OnlyOut = calculateInverseFluid({
      ...baseInput,
      targetNaMeqL: 154,
      targetGihMgKgMin: 3.5,
      na3Policy: "na09_only",
    });
    expect(na09OnlyOut.usedNa3).toBe(false);
    expect(na09OnlyOut.components.na3Ml).toBe(0);
    expect(na09OnlyOut.deviations.na3DisabledShortfall).toBe(true);
    expect(na09OnlyOut.check.infusionGihMgKgMin).toBeCloseTo(3.5, 1);
    expect(na09OnlyOut.check.naConcMeqL).toBeLessThan(154);

    // Çok düşük GİH dengeleme olgusu (10 kg, 1.000 mL, SF 154, GİH 2): %3 NaCl + %0,9 NaCl + %5 D
    const floorBalanced = calculateInverseFluid({
      ...baseInput,
      targetNaMeqL: 154,
      targetGihMgKgMin: 2,
    });
    expect(floorBalanced.deviations.dextroseFloorReached).toBe(false);
    expect(floorBalanced.components.na3Ml).toBeGreaterThan(0);
    expect(floorBalanced.components.na09Ml).toBeGreaterThan(0);
    expect(floorBalanced.components.dex5Ml).toBeGreaterThan(0);
    expect(floorBalanced.check.naConcMeqL).toBeCloseTo(154, 0);
    expect(floorBalanced.check.infusionGihMgKgMin).toBeCloseTo(2, 1);
    expect(floorBalanced.check.bagVolumeMl).toBe(1000);
  });

  it("NaHCO₃ Na katkısını otomatik düşer; hedef Na'yı aşarsa ek NaCl 0 mL olur", () => {
    const bicarb84 = calculateInverseFluid({
      ...baseInput,
      bicarbForm: "bicarb_84",
      bicarbMeq: 20,
    });
    expect(bicarb84.components.bicarb84Ml).toBe(20);
    expect(bicarb84.bicarbNaMeq).toBe(20);
    expect(bicarb84.netNaMeqNeeded).toBeCloseTo(57, 2);
    expect(bicarb84.check.naConcMeqL).toBeCloseTo(77, 0);
    expect(bicarb84.check.bagVolumeMl).toBe(1000);
    expect(bicarb84.deviations.bicarbExceedsTargetNa).toBe(false);

    const bicarbExceeds = calculateInverseFluid({
      ...baseInput,
      targetNaMeqL: 34,
      bicarbForm: "bicarb_42",
      bicarbMeq: 50,
    });
    expect(bicarbExceeds.components.bicarb42Ml).toBe(100);
    expect(bicarbExceeds.components.na09Ml).toBe(0);
    expect(bicarbExceeds.components.na3Ml).toBe(0);
    expect(bicarbExceeds.deviations.bicarbExceedsTargetNa).toBe(true);
    expect(bicarbExceeds.check.bagVolumeMl).toBe(1000);
  });

  it("KCl + KPO₄ birlikte girildiğinde çift K kaynağı bayrağı ve limit denetimleri çalışır", () => {
    const out = calculateInverseFluid({
      ...baseInput,
      kMode: "meq_kg_day",
      kMeqPerKgDay: 2,
      kpo4Mode: "mmol_kg_day",
      kpo4MmolPerKgDay: 0.6,
    });
    expect(out.hasDoubleKSource).toBe(true);
    expect(out.components.kVolumeMl).toBe(20);
    expect(out.components.kpo4Ml).toBe(10);
    expect(out.check.bagKMeq).toBe(30);
    expect(out.check.po4Mmol).toBeCloseTo(6, 4);
    expect(out.check.kLimits.daily.status).toBe("within");
    expect(out.check.po4Limits.dailyPerKg.exceeded).toBe(false);
    expect(out.check.bagVolumeMl).toBe(1000);

    const highK = calculateInverseFluid({ ...baseInput, kMode: "meq_l", kMeqPerL: 50 });
    expect(highK.check.kLimits.daily.status).toBe("exceeded");
    expect(highK.check.vascularAccess.potassium).toBe("central");

    const kpo4MlDirect = calculateInverseFluid({ ...baseInput, kpo4Mode: "ml", kpo4Ml: 15 });
    expect(kpo4MlDirect.components.kpo4Ml).toBe(15);
    expect(kpo4MlDirect.check.po4Mmol).toBeCloseTo(9, 4);
  });

  it("uç durumlar: GİH=0 (SF vs 1/2 SF), %5 D tabanı, %50 D tavanı ve ayrı sıvı düşümü", () => {
    // GİH = 0 + SF 154 → saf %0,9 NaCl, sapma yok
    const zeroGihSf = calculateInverseFluid({ ...baseInput, targetGihMgKgMin: 0, targetNaMeqL: 154 });
    expect(zeroGihSf.components.na09Ml).toBe(1000);
    expect(zeroGihSf.deviations.sterileWaterUnavailableForZeroGih).toBe(false);
    expect(zeroGihSf.check.glucoseG).toBe(0);

    // GİH = 0 + 1/2 SF → steril su yok sapması
    const zeroGihHalf = calculateInverseFluid({ ...baseInput, targetGihMgKgMin: 0, targetNaMeqL: 77 });
    expect(zeroGihHalf.components.na09Ml).toBe(1000);
    expect(zeroGihHalf.deviations.sterileWaterUnavailableForZeroGih).toBe(true);

    // Çok düşük GİH → %5 D alt tabanı
    const lowGih = calculateInverseFluid({ ...baseInput, targetGihMgKgMin: 0.5, targetNaMeqL: 77 });
    expect(lowGih.deviations.dextroseFloorReached).toBe(true);
    expect(lowGih.components.dex5Ml).toBeGreaterThan(0);

    // Aşırı yüksek GİH → %50 D tavanı ve fiziksel kapasite uyarısı
    const highGih = calculateInverseFluid({ ...baseInput, targetGihMgKgMin: 20, targetNaMeqL: 77, infusionHours: 8 });
    // 20 kg (1.500 mL), 24 sa, GİH 20 → 576 g glukoz (1.152 mL %50 D) + kalan 348 mL %3 NaCl = 178,5 mEq < 231 mEq
    const extremeGih = calculateInverseFluid({
      ...baseInput,
      weightKg: 20,
      targetGihMgKgMin: 20,
      targetNaMeqL: 154,
      infusionHours: 24,
    });
    expect(highGih.check.bagVolumeMl).toBe(1000);
    expect(extremeGih.check.bagVolumeMl).toBe(1500);
    expect(extremeGih.deviations.physicalCapacityShortfall).toBe(true);

    const impossibleGih = calculateInverseFluid({
      ...baseInput,
      weightKg: 30,
      method: "kg",
      fluidPerKg: 30,
      targetGihMgKgMin: 18,
      targetNaMeqL: 77,
    });
    expect(impossibleGih.deviations.dextroseCeilingReached).toBe(true);
    expect(impossibleGih.components.dex50Ml).toBe(900);

    // Ayrı sıvı düşümü: hedef 1.000 mL - 200 mL = 800 mL mayi
    const withOther = calculateInverseFluid({ ...baseInput, otherFluidsMl: 200 });
    expect(withOther.targetBagVolumeMl).toBe(800);
    expect(withOther.check.bagVolumeMl).toBe(800);
    expect(withOther.check.totalDailyMl).toBe(1000);
  });
});

describe("Tam Kan Sayımı (CBC) — CALIPER 2020 (cbc.ts)", () => {
  it("21 parametrenin tamamında Erkek ve Kız için 0–<21 yaş kesintisiz ve çakışmasız kapsama vardır", () => {
    expect(CALIPER_CBC_2020_PARAMS).toHaveLength(21);
    for (const param of CALIPER_CBC_2020_PARAMS) {
      for (const sex of ["male", "female"] as const) {
        const parts = param[sex];
        expect(parts.length).toBeGreaterThanOrEqual(1);
        expect(parts[0].minYears).toBe(0);
        expect(parts[parts.length - 1].maxYearsExclusive).toBe(21);
        for (let i = 0; i < parts.length; i += 1) {
          expect(parts[i].low).toBeLessThan(parts[i].high);
          if (i > 0) {
            expect(parts[i].minYears).toBe(parts[i - 1].maxYearsExclusive);
          }
        }
      }
      expect(selectCbcPartition(param, "male", 21)).toBeNull();
      expect(selectCbcPartition(param, "female", -0.1)).toBeNull();
    }
  });

  it("Tablo 1 nokta kontrolleri (0,5 yaş, 2 yaş, 8 yaş, 16 yaş E vs K)", () => {
    const m05 = evaluatePediatricCbc({ sex: "male", ageYearsDecimal: 0.5, totalDays: 182, values: {} });
    expect(m05.byId.get("hb")!.partition).toMatchObject({ low: 9.3, high: 13.4 });
    expect(m05.byId.get("plt")!.partition).toMatchObject({ low: 287, high: 589 });
    expect(m05.byId.get("neutAbs")!.partition).toMatchObject({ low: 0.9, high: 4.6 });

    const f2 = evaluatePediatricCbc({ sex: "female", ageYearsDecimal: 2, totalDays: 730, values: {} });
    expect(f2.byId.get("hb")!.partition).toMatchObject({ low: 9.9, high: 13.4 });
    expect(f2.byId.get("lymphPct")!.partition).toMatchObject({ low: 20.7, high: 72.3, minMaxMethod: true });

    const m8 = evaluatePediatricCbc({ sex: "male", ageYearsDecimal: 8, totalDays: 2922, values: {} });
    const f8 = evaluatePediatricCbc({ sex: "female", ageYearsDecimal: 8, totalDays: 2922, values: {} });
    expect(m8.byId.get("hb")!.partition).toMatchObject({ low: 11.4, high: 14.1 });
    expect(m8.byId.get("rbc")!.partition).toMatchObject({ low: 4.1, high: 5.08 });
    expect(f8.byId.get("rbc")!.partition).toMatchObject({ low: 3.94, high: 4.97 });

    const m16 = evaluatePediatricCbc({ sex: "male", ageYearsDecimal: 16, totalDays: 5844, values: {} });
    const f16 = evaluatePediatricCbc({ sex: "female", ageYearsDecimal: 16, totalDays: 5844, values: {} });
    expect(m16.byId.get("hb")!.partition).toMatchObject({ low: 12.9, high: 16.5, sexSpecific: true });
    expect(f16.byId.get("hb")!.partition).toMatchObject({ low: 11.3, high: 14.9, sexSpecific: true });
    expect(m16.byId.get("hct")!.partition).toMatchObject({ low: 38.8, high: 48.2, sexSpecific: true });
    expect(f16.byId.get("hct")!.partition).toMatchObject({ low: 34.4, high: 43.7, sexSpecific: true });
    expect(m16.byId.get("neutPct")!.partition).toMatchObject({ low: 41.3, high: 76.1, sexSpecific: true });
    expect(f16.byId.get("neutPct")!.partition).toMatchObject({ low: 42.8, high: 75.1, sexSpecific: true });
    expect(m16.byId.get("monoPct")!.partition).toMatchObject({ low: 1.0, high: 11.4, sexSpecific: true });
    expect(f16.byId.get("monoPct")!.partition).toMatchObject({ low: 4.1, high: 12.9, sexSpecific: true });
  });

  it("klinik patern bayrakları: pansitopeni, anemi+PLT, mikrositik+trombositoz, ağır nötropeni, yalancı sonuçlar ve demir tarama eşiği", () => {
    const pancytopenia = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 6,
      totalDays: 2191,
      values: { hb: 6.5, mcv: 82, plt: 40, wbc: 2.1, neutAbs: 0.3 },
    });
    expect(pancytopenia.flags.pancytopenia).toBe(true);
    expect(pancytopenia.flags.anemiaWithLowPlt).toBe(false);
    expect(pancytopenia.flags.anemiaType).toBe("normocytic");
    expect(pancytopenia.flags.severeAnemia).toBe(true);
    expect(pancytopenia.flags.severeThrombocytopenia).toBe(true);
    expect(pancytopenia.flags.severeNeutropenia).toBe(true);

    const anemiaLowPlt = evaluatePediatricCbc({
      sex: "female",
      ageYearsDecimal: 6,
      totalDays: 2191,
      values: { hb: 9.0, plt: 120, wbc: 8.0 },
    });
    expect(anemiaLowPlt.flags.pancytopenia).toBe(false);
    expect(anemiaLowPlt.flags.anemiaWithLowPlt).toBe(true);

    const microHighPlt = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 5,
      totalDays: 1826,
      values: { hb: 9.5, mcv: 68, plt: 550, wbc: 15.0 },
    });
    expect(microHighPlt.flags.anemiaType).toBe("microcytic");
    expect(microHighPlt.flags.anemiaWithHighPlt).toBe(true);
    expect(microHighPlt.flags.anemiaWithHighWbc).toBe(true);

    const spurious = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { hb: 13.0, plt: 100, mchc: 36.5, wbc: 7.0 },
    });
    expect(spurious.flags.isolatedThrombocytopenia).toBe(true);
    expect(spurious.flags.highMchc).toBe(true);

    const ironGap = evaluatePediatricCbc({
      sex: "female",
      ageYearsDecimal: 2,
      totalDays: 730,
      values: { hb: 10.4 },
    });
    expect(ironGap.byId.get("hb")!.status).toBe("normal");
    expect(ironGap.flags.ironScreeningGap).toBe(true);

    const diffMismatch = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { neutPct: 50, lymphPct: 30, monoPct: 5, eosPct: 2, basoPct: 1 },
    });
    expect(diffMismatch.flags.diffPctSum).toBe(88);
    expect(diffMismatch.flags.diffPctSumMismatch).toBe(true);
  });

  it("veri kalitesi tutarlılık kontrolleri: # ve % vs WBC, alt grup # > WBC ve 5 alt grup mutlak toplamı", () => {
    // Kullanıcı olgusu: WBC 3.000 /µL (3,0), Nötrofil %50, girilen Nötrofil # 100 /µL (0,1)
    const neutMismatch = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { wbc: 3.0, neutPct: 50, neutAbs: 0.1 },
    });
    expect(neutMismatch.flags.absPctMismatches).toHaveLength(1);
    expect(neutMismatch.flags.absPctMismatches[0]).toMatchObject({
      label: "Nötrofil",
      absId: "neutAbs",
      pctId: "neutPct",
      enteredAbs: 0.1,
      pct: 50,
    });
    expect(neutMismatch.flags.absPctMismatches[0].expectedAbs).toBeCloseTo(1.5, 4);

    // Gerçek laboratuvar yuvarlamasında (bazofil %0,8 × 7,2 = 0,058 vs girilen 0,1) yalancı alarm YOK
    const labRounding = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { wbc: 7.2, basoPct: 0.8, basoAbs: 0.1 },
    });
    expect(labRounding.flags.absPctMismatches).toHaveLength(0);

    // Alt grup # > WBC (% boş bırakılmış)
    const exceedsWbc = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { wbc: 3.0, neutAbs: 4.5 },
    });
    expect(exceedsWbc.flags.absPctMismatches).toHaveLength(0);
    expect(exceedsWbc.flags.absExceedsWbc).toHaveLength(1);
    expect(exceedsWbc.flags.absExceedsWbc[0]).toMatchObject({ label: "Nötrofil", absId: "neutAbs", enteredAbs: 4.5 });

    // 5 mutlak toplamı WBC üstünde ("above") ve altında ("below")
    const absAbove = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { wbc: 5.0, neutAbs: 3.0, lymphAbs: 2.5, monoAbs: 0.6, eosAbs: 0.2, basoAbs: 0.1 },
    });
    expect(absAbove.flags.diffAbsSum).toBeCloseTo(6.4, 4);
    expect(absAbove.flags.diffAbsSumStatus).toBe("above");

    const absBelow = evaluatePediatricCbc({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      values: { wbc: 10.0, neutAbs: 3.0, lymphAbs: 2.0, monoAbs: 0.5, eosAbs: 0.2, basoAbs: 0.1 },
    });
    expect(absBelow.flags.diffAbsSum).toBeCloseTo(5.8, 4);
    expect(absBelow.flags.diffAbsSumStatus).toBe("below");
  });
});

describe("Retikülosit Değerlendirme — CALIPER 2020 (reticulocyte.ts)", () => {
  it("4 IVD retikülosit parametresi 0–<21 yaş kesintisiz ve çakışmasızdır", () => {
    expect(CALIPER_RET_2020_PARAMS).toHaveLength(4);
    for (const param of CALIPER_RET_2020_PARAMS) {
      expect(param.partitions[0].minYears).toBe(0);
      expect(param.partitions[param.partitions.length - 1].maxYearsExclusive).toBe(21);
      for (let i = 0; i < param.partitions.length; i += 1) {
        expect(param.partitions[i].low).toBeLessThan(param.partitions[i].high);
        if (i > 0) expect(param.partitions[i].minYears).toBe(param.partitions[i - 1].maxYearsExclusive);
      }
      expect(selectRetPartition(param, 21)).toBeNull();
      expect(selectRetPartition(param, -0.1)).toBeNull();
    }
  });

  it("Tablo 1 nokta testleri (MRV 6 kırılım, IRF 3 kırılım, Ret % 2 kırılım, Ret # 1 kırılım)", () => {
    const a05 = evaluatePediatricReticulocyte({
      sex: "male",
      ageYearsDecimal: 0.5,
      totalDays: 182,
      retPct: null,
      retAbs: null,
      mrv: null,
      irf: null,
      hctPct: null,
      rbc: null,
    });
    expect(a05.byId.get("retPct")!.partition).toMatchObject({ low: 0.66, high: 2.55 });
    expect(a05.byId.get("retAbs")!.partition).toMatchObject({ low: 27.0, high: 90.2 });
    expect(a05.byId.get("mrv")!.partition).toMatchObject({ low: 91.2, high: 112.0 });
    expect(a05.byId.get("irf")!.partition).toMatchObject({ low: 0.21, high: 0.53 });

    const a9 = evaluatePediatricReticulocyte({
      sex: "female",
      ageYearsDecimal: 9,
      totalDays: 3287,
      retPct: null,
      retAbs: null,
      mrv: null,
      irf: null,
      hctPct: null,
      rbc: null,
    });
    expect(a9.byId.get("retPct")!.partition).toMatchObject({ low: 0.56, high: 1.85 });
    expect(a9.byId.get("mrv")!.partition).toMatchObject({ low: 95.5, high: 111.0, visualInspectionNote: true });
    expect(a9.byId.get("irf")!.partition).toMatchObject({ low: 0.2, high: 0.42 });

    const a18 = evaluatePediatricReticulocyte({
      sex: "male",
      ageYearsDecimal: 18,
      totalDays: 6574,
      retPct: null,
      retAbs: null,
      mrv: null,
      irf: null,
      hctPct: null,
      rbc: null,
    });
    expect(a18.byId.get("mrv")!.partition).toMatchObject({ low: 97.5, high: 119.1 });
    expect(a18.byId.get("irf")!.partition).toMatchObject({ low: 0.24, high: 0.48 });
  });

  it("Hillman olgunlaşma süresi, CRC/RPI sınıflaması, RBC×Ret% türetme ve erken rejenerasyon", () => {
    expect(hillmanMaturationDays(42)).toBe(1.0);
    expect(hillmanMaturationDays(35)).toBe(1.5);
    expect(hillmanMaturationDays(25)).toBe(2.0);
    expect(hillmanMaturationDays(18)).toBe(2.5);

    // Anemik yeterli kemik iliği yanıtı (8 yaş E, Hct ref 33,5–41,8 → orta 37,65)
    // Ret % 6,0, Hct 25 → CRC = 6 * (25/37,65) = 3,984 → RPI = 3,984 / 2,0 = 1,99 → Ret % 7,0 → RPI = 2,32
    const adequate = evaluatePediatricReticulocyte({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      retPct: 7.0,
      retAbs: null,
      mrv: null,
      irf: null,
      hctPct: 25,
      rbc: 3.0,
    });
    expect(adequate.rpiResult?.isAnemicByHct).toBe(true);
    expect(adequate.rpiResult?.classification).toBe("adequate_marrow");
    expect(adequate.rpiResult?.rpi).toBeCloseTo(2.324, 2);
    // Ret # türetildi: 3,0 × 7,0 × 10 = 210 ×10⁹/L
    expect(adequate.byId.get("retAbs")!.value).toBeCloseTo(210, 4);
    expect(adequate.byId.get("retAbs")!.isDerivedFromRbc).toBe(true);
    expect(adequate.flags.spuriousRetReminder).toBe(true);

    // Hipoproliferatif anemi + erken rejenerasyon (yüksek IRF, normal Ret %)
    const hypo = evaluatePediatricReticulocyte({
      sex: "female",
      ageYearsDecimal: 8,
      totalDays: 2922,
      retPct: 1.0,
      retAbs: 30,
      mrv: null,
      irf: 0.5,
      hctPct: 24,
      rbc: null,
    });
    expect(hypo.rpiResult?.classification).toBe("hypoproliferative");
    expect(hypo.flags.earlyMarrowRegeneration).toBe(true);

    // Non-anemik Hct
    const nonAnemic = evaluatePediatricReticulocyte({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      retPct: 1.2,
      retAbs: null,
      mrv: null,
      irf: null,
      hctPct: 38,
      rbc: null,
    });
    expect(nonAnemic.rpiResult?.classification).toBe("non_anemic");

    // Veri kalitesi: RBC × Ret % uyumsuzluğu
    const mismatch = evaluatePediatricReticulocyte({
      sex: "male",
      ageYearsDecimal: 8,
      totalDays: 2922,
      retPct: 2.0,
      retAbs: 10, // beklenen 4,0 × 2,0 × 10 = 80
      mrv: null,
      irf: null,
      hctPct: null,
      rbc: 4.0,
    });
    expect(mismatch.flags.retAbsPctMismatch).not.toBeNull();
    expect(mismatch.flags.retAbsPctMismatch?.expectedAbs).toBeCloseTo(80, 4);
  });
});
