// power_region.js — 2027.4.1 산업용 지역요금제 + 전력 배출계수 시뮬레이션 (의존성 0, ES module)
//
// 기존 계산기(cbam.html · calc.html · core/cbam.js)에 붙여 쓰는 경량 모듈 초안이다.
//   · 요금: 기후에너지환경부 「산업용 지역요금제 추진계획」(2026-12-22 국무회의 보고, 2027-04-01 시행)
//   · 배출계수: 기후에너지환경부 소비단 전력배출계수(2025-12-18 공표, 0.4173 tCO2eq/MWh) 등
//   · CBAM 무상할당 계수: core/constants.js 의 CBAM_FACTOR 와 같은 값(중복 의존을 피하려고 내장)
//
// 모든 수치는 "참고용 추정"이다. 공식 고시·관보 원문을 함께 확인할 것.

export const POLICY = Object.freeze({
  name: "산업용 지역요금제",
  effective: "2027-04-01",
  review: "2031-04",                      // 지역 간 차등 폭 4년 유지 후 재조정
  baseAvgKrwPerKwh: 181.9,                // 2025년 산업용 평균 판매단가 (원/kWh)
  newAvgKrwPerKwh: 172.9,                 // 제도 시행 후 평균 (9.0원 인하)
  avgCut: 9.0,
  maxCut: 16.4,                           // 남부권 최대(석탄폐지지역 17.4)
  annualSavingEok: 25000,                 // 산업계 연간 부담 경감 약 2조 5,000억 원
  appliesTo: "산업용(갑) 계약전력 300kW 미만 · 산업용(을) 300kW 이상 · 제주 제외 전국 228개 시군구",
  source: "기후에너지환경부 보도자료(2026-12-22) 「산업용 지역요금제, 내년(2027년) 4월 1일 시행」",
});

// 11개 지역 단계 = 광역권 4 × 지방우대지수(0·1·3·5원).
// base = 송전비용·전력자급률에 따른 광역권 인하분(원/kWh), pref = 행정안전부 지방우대지수 반영분.
// ※ 보도자료·연합뉴스(2026-12-22) 구간값(수도권 남부 0~1.0 / 수도권 북부 4.4~7.4 / 중부 9.5~13.5 / 남부 12.4~16.4)에서
//    광역권 기저(0 · 4.4 · 8.5 · 11.4)와 우대 4단계(0·1·3·5)를 역산한 표다. 세부 시군구 배정 원표는 원문 확인 필요.
export const REGION_LEVELS = Object.freeze([
  { id: "S0", zone: "수도권 남부", cut: 0.0, base: 0.0, pref: 0, note: "서울·경기 남부 대부분 — 현행 유지" },
  { id: "S1", zone: "수도권 남부", cut: 1.0, base: 0.0, pref: 1, note: "경기 남부 일부(안성·여주 등)" },
  { id: "N0", zone: "수도권 북부", cut: 4.4, base: 4.4, pref: 0, note: "경기 북부·인천 일부" },
  { id: "N1", zone: "수도권 북부", cut: 5.4, base: 4.4, pref: 1, note: "지방우대 1원 구간" },
  { id: "N3", zone: "수도권 북부", cut: 7.4, base: 4.4, pref: 3, note: "지방우대 3원 구간" },
  { id: "C1", zone: "중부권", cut: 9.5, base: 8.5, pref: 1, note: "대전·세종·충청·강원" },
  { id: "C3", zone: "중부권", cut: 11.5, base: 8.5, pref: 3, note: "지방우대 3원 구간" },
  { id: "C5", zone: "중부권", cut: 13.5, base: 8.5, pref: 5, note: "지방우대 5원 구간" },
  { id: "G1", zone: "남부권", cut: 12.4, base: 11.4, pref: 1, note: "영남·호남" },
  { id: "G3", zone: "남부권", cut: 14.4, base: 11.4, pref: 3, note: "지방우대 3원 구간" },
  { id: "G5", zone: "남부권", cut: 16.4, base: 11.4, pref: 5, note: "전남 해남·경북 안동·경남 통영 등" },
]);

// 추가 1원 할인 — 산업위기선제대응지역(현재 7곳, 2027년 시행부터) / 석탄발전폐지지역(2028년 이후 지정).
export const SPECIAL_DISCOUNT = Object.freeze({
  industrialCrisis: 1.0,
  coalPhaseout: 1.0,
  coalPhaseoutFrom: 2028,
});

// 대표 시군구 예시(연합뉴스 2026-12-22 보도에 이름이 오른 곳). 전체 228개 시군구 배정표가 아니다.
export const CITIES = Object.freeze([
  { key: "seoul", name: "서울", levelId: "S0", special: null, fromYear: 2027, note: "현행 유지" },
  { key: "anseong", name: "경기 안성·여주", levelId: "S1", special: null, fromYear: 2027, note: "1.0원 인하" },
  { key: "gyeonggi_north", name: "경기 북부", levelId: "N0", special: null, fromYear: 2027, note: "4.4원 인하" },
  { key: "incheon_jemulpo", name: "인천 제물포구", levelId: "N0", special: "industrialCrisis", fromYear: 2027, note: "산업위기 +1원 → 5.4원" },
  { key: "daejeon", name: "대전", levelId: "C1", special: null, fromYear: 2027, note: "9.5원 인하" },
  { key: "seosan_dangjin", name: "충남 서산·당진", levelId: "C1", special: "industrialCrisis", fromYear: 2027, note: "산업위기 +1원 → 10.5원" },
  { key: "boryeong_taean", name: "충남 보령·태안", levelId: "C3", special: "coalPhaseout", fromYear: 2028, note: "석탄폐지지역(2028~) → 12.5원" },
  { key: "haenam", name: "전남 해남", levelId: "G5", special: null, fromYear: 2027, note: "16.4원 인하" },
  { key: "andong", name: "경북 안동", levelId: "G5", special: null, fromYear: 2027, note: "16.4원 인하" },
  { key: "tongyeong", name: "경남 통영", levelId: "G5", special: null, fromYear: 2027, note: "16.4원 인하" },
  { key: "goseong_hadong", name: "경남 고성·하동", levelId: "G5", special: "coalPhaseout", fromYear: 2028, note: "석탄폐지지역(2028~) → 17.4원" },
]);

// 소비단 전력배출계수 (tCO2eq/MWh). 공식 "지역별" 계수는 고시돼 있지 않다 → 지역 차등은 시나리오(가정)로만 다룬다.
export const GRID_EF = Object.freeze([
  { id: "mcee2023", label: "2023년 소비단 계수 (2025-12-18 공표)", value: 0.4173, source: "기후에너지환경부 — 2025년부터 매년 갱신" },
  { id: "gir2024", label: "2020~2022년 평균 (2024년 승인)", value: 0.4541, source: "온실가스종합정보센터" },
  { id: "ets4", label: "배출권거래제 4기 고정 계수", value: 0.4544, source: "제4차 계획기간 국가 배출권 할당계획(2025-11)" },
]);

export const EF_SCENARIOS = Object.freeze([
  { id: "national", label: "전국 평균 (×1.00)", mult: 1.0, note: "공식 소비단 계수 그대로" },
  { id: "lowcarbon", label: "저탄소 전원 가정 (×0.85)", mult: 0.85, note: "가정 — 공식 지역 계수 아님" },
  { id: "coalheavy", label: "석탄 중심 가정 (×1.15)", mult: 1.15, note: "가정 — 공식 지역 계수 아님" },
]);

// CBAM 무상할당 계수 (core/constants.js CBAM_FACTOR 와 동일).
export const CBAM_FACTOR = Object.freeze({
  2026: 0.975, 2027: 0.95, 2028: 0.9, 2029: 0.775,
  2030: 0.515, 2031: 0.39, 2032: 0.265, 2033: 0.14, 2034: 0,
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function levelById(id) {
  return REGION_LEVELS.find((r) => r.id === id) || REGION_LEVELS[0];
}

export function cityByKey(key) {
  return CITIES.find((c) => c.key === key) || null;
}

/**
 * 한 지역의 1kWh당 인하 폭(원/kWh).
 * @param {{levelId:string, special?:string|null, fromYear?:number}} r
 * @param {number} year  2027=시행, 2028~=석탄폐지지역 추가 할인 반영
 */
export function cutFor(r, year = 2027) {
  const lv = levelById(r.levelId);
  let cut = lv.cut;
  if (r.special) {
    if (r.special === "industrialCrisis") cut += SPECIAL_DISCOUNT.industrialCrisis;
    if (r.special === "coalPhaseout" && year >= (r.fromYear || SPECIAL_DISCOUNT.coalPhaseoutFrom)) {
      cut += SPECIAL_DISCOUNT.coalPhaseout;
    }
  }
  return Math.round(cut * 10) / 10;
}

/**
 * 요금 시뮬레이션.
 * @param {{kwh:number, levelId:string, special?:string|null, fromYear?:number, year?:number}} o
 */
export function simulatePower(o) {
  const year = o.year || 2027;
  const cut = cutFor(o, year);
  const kwh = Math.max(0, o.kwh || 0);
  const priceBefore = POLICY.baseAvgKrwPerKwh;
  const priceAfter = Math.max(0, priceBefore - cut);
  const billBefore = kwh * priceBefore;
  const billAfter = kwh * priceAfter;
  const annualSaving = billBefore - billAfter;
  return {
    year, cut, priceBefore, priceAfter,
    billBefore: Math.round(billBefore), billAfter: Math.round(billAfter),
    annualSaving: Math.round(annualSaving),
    savingRate: priceBefore > 0 ? cut / priceBefore : 0,
  };
}

/**
 * 전력 기인 배출량과 CBAM 인증서 비용(전력분).
 * tCO2e = kWh/1000 × EF(tCO2eq/MWh) × 시나리오 배수
 */
export function simulateEmissions(o) {
  const kwh = Math.max(0, o.kwh || 0);
  const baseEf = o.ef !== undefined ? o.ef : GRID_EF[0].value;
  const mult = o.efMult !== undefined ? o.efMult : 1;
  const ef = baseEf * mult;
  const tco2 = (kwh / 1000) * ef;
  const year = o.cbamYear || o.year || 2027;
  const factor = CBAM_FACTOR[year] !== undefined ? CBAM_FACTOR[year] : 0;
  const price = o.certPrice !== undefined ? o.certPrice : 82.32;   // €/tCO2e (2026 Q3 공식가)
  const fx = o.fx !== undefined ? o.fx : 1434;                      // 원/€
  const certs = tco2 * factor;
  const costEur = certs * price;
  const costKrw = costEur * fx;
  return {
    ef, tco2, year, factor, certs,
    costEur: Math.round(costEur), costKrw: Math.round(costKrw),
  };
}

/**
 * 요금 + 배출을 합친 한 번의 시뮬레이션.
 * powerOnly / cbam: CBAM 패널용(수출 물량·톤당 전력 사용량).
 */
export function simulate(o) {
  const p = simulatePower(o);
  const e = simulateEmissions({
    kwh: o.kwh, ef: o.ef, efMult: o.efMult,
    cbamYear: o.cbamYear || o.year, certPrice: o.certPrice, fx: o.fx,
  });
  let cbam = null;
  if (o.exportTons > 0 && o.kwhPerTon > 0) {
    const elecKwh = o.exportTons * o.kwhPerTon;          // 수출 물량의 전력 사용량(kWh)
    const ee = simulateEmissions({
      kwh: elecKwh, ef: o.ef, efMult: o.efMult,
      cbamYear: o.cbamYear || o.year, certPrice: o.certPrice, fx: o.fx,
    });
    const powerSave = simulatePower({ ...o, kwh: elecKwh });
    cbam = {
      exportTons: o.exportTons, kwhPerTon: o.kwhPerTon, elecKwh,
      tco2: ee.tco2, factor: ee.factor, certs: ee.certs,
      costEur: ee.costEur, costKrw: ee.costKrw,
      costPerTonKrw: o.exportTons > 0 ? Math.round(ee.costKrw / o.exportTons) : 0,
      powerSavingKrw: powerSave.annualSaving,
      perTonSavingKrw: o.exportTons > 0 ? Math.round(powerSave.annualSaving / o.exportTons) : 0,
      netPerTonKrw: o.exportTons > 0
        ? Math.round((ee.costKrw - powerSave.annualSaving) / o.exportTons) : 0,
    };
  }
  return { power: p, emissions: e, cbam };
}

export default { POLICY, REGION_LEVELS, SPECIAL_DISCOUNT, CITIES, GRID_EF, EF_SCENARIOS, CBAM_FACTOR,
  levelById, cityByKey, cutFor, simulatePower, simulateEmissions, simulate };
