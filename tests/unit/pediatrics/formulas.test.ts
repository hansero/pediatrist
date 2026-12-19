import { describe, expect, it } from "vitest";
import { costeffBsa, mostellerBsa } from "@/lib/pediatrics/formulas/bsa";
import { dehydrationDeficit, hollidaySegarMaintenance, plan24hHydration } from "@/lib/pediatrics/formulas/fluids";
import { evaluateFluidCheck } from "@/lib/pediatrics/formulas/fluidCheck";
import { calculateApgarTotal, calculateCorrectedAge } from "@/lib/pediatrics/formulas/neonatal";
import { bedsideSchwartzEgfr, classifyKdigoGfr } from "@/lib/pediatrics/formulas/renal";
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
    expect(res.osmolarityMosmL).toBeCloseTo(440.149, 2);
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
    expect(dex50.osmolarityMosmL).toBeCloseTo(1449.383, 1);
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
});
