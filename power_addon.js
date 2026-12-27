// power_addon.js — cbam.html · calc.html 에 끼워 넣는 "지역별 전력요금·배출계수" 패널 (ES module)
//
// 사용 (cbam.html 또는 calc.html 본문 아무 곳):
//   <section id="powerPanel"></section>
//   <script type="module">
//     import { mountPowerPanel } from './power_addon.js';
//     const panel = mountPowerPanel(document.getElementById('powerPanel'), () => ({
//       tons: state.tons, year: state.year, fx: state.fx, price: state.price,
//     }));
//     window.__powerPanelUpdate = panel.update;   // 페이지 render() 끝에 한 줄 추가
//   </script>
//
// 기존 페이지의 계산(state)을 바꾸지 않는다. "수출 물량의 전력분"만 떼어 보여 주는 참고 카드다.

import { REGION_LEVELS, CITIES, GRID_EF, cutFor, simulate } from './power_region.js';

const comma = (n) => Math.round(n).toLocaleString('ko-KR');
function won(n) {
  const v = Math.round(n);
  if (!isFinite(v)) return '—';
  if (v === 0) return '0원';
  if (Math.abs(v) < 1000000) return (v < 0 ? '−' : '') + comma(Math.abs(v)) + '원';
  const eok = Math.floor(Math.abs(v) / 1e8), man = Math.round((Math.abs(v) % 1e8) / 1e4);
  const s = v < 0 ? '−' : '';
  if (eok > 0 && man > 0) return s + eok + '억 ' + comma(man) + '만원';
  if (eok > 0) return s + eok + '억원';
  return s + comma(man) + '만원';
}

export function mountPowerPanel(root, getState) {
  if (!root) return { update() {} };
  const S = { where: 'C:haenam', kwhPerTon: 500, ef: GRID_EF[0].value };
  root.innerHTML = `
  <section class="rcard" aria-label="지역별 전력요금·배출계수">
    <h2>지역별 전기요금 — 2027.4.1 산업용 지역요금제</h2>
    <p class="sub" style="margin:0 0 8px">수출 물량을 만드는 데 쓴 전력분만 떼어 본 참고값입니다. 지역과 톤당 전력 사용량을 넣으면 절감액과 전력 기인 배출량이 나옵니다.</p>
    <div class="row stack">
      <label for="pwWhere">사업장 지역</label>
      <div class="field wide"><select id="pwWhere"></select></div>
    </div>
    <div class="row">
      <label for="pwKwhTon">톤당 전력 사용량<small>공정 1톤에 들어간 전력</small></label>
      <div class="field"><input id="pwKwhTon" inputmode="numeric" value="500"><span class="u">kWh/t</span></div>
    </div>
    <div class="lines">
      <div class="line"><span>kWh당 인하 폭</span><b id="pwCut">—</b></div>
      <div class="line"><span>수출 물량의 전력 사용량</span><b id="pwKwh">—</b></div>
      <div class="line total"><span>연간 절감액 (지역요금제)</span><b id="pwSave">—</b></div>
      <div class="line"><span>전력 기인 배출량 <small id="pwEf">—</small></span><b id="pwTco2">—</b></div>
      <div class="line"><span>CBAM 인증서 비용 (전력분)</span><b id="pwCbam">—</b></div>
    </div>
    <p class="note" id="pwNote">—</p>
  </section>`;

  const el = (id) => root.querySelector('#' + id);
  const sel = el('pwWhere');
  const g1 = document.createElement('optgroup'); g1.label = '11개 지역 단계';
  REGION_LEVELS.forEach(r => { const o = document.createElement('option'); o.value = 'L:' + r.id;
    o.textContent = `${r.id} · ${r.zone} — ${r.cut.toFixed(1)}원`; g1.appendChild(o); });
  sel.appendChild(g1);
  const g2 = document.createElement('optgroup'); g2.label = '대표 시군구 예시';
  CITIES.forEach(c => { const o = document.createElement('option'); o.value = 'C:' + c.key;
    o.textContent = `${c.name} — ${c.note}`; g2.appendChild(o); });
  sel.appendChild(g2);
  sel.value = S.where;

  function resolveWhere() {
    const v = sel.value;
    if (v.startsWith('C:')) { const c = CITIES.find(x => x.key === v.slice(2)); return { levelId: c.levelId, special: c.special, fromYear: c.fromYear }; }
    return { levelId: v.slice(2), special: null, fromYear: 2027 };
  }

  function update() {
    const st = (typeof getState === 'function' ? getState() : {}) || {};
    const tons = st.tons || 0, year = Math.max(2027, st.year || 2027), fx = st.fx || 1434, price = st.price || 82.32;
    const w = resolveWhere();
    const kwh = tons * S.kwhPerTon;
    const res = simulate({ kwh, ...w, year, ef: S.ef, efMult: 1, exportTons: tons, kwhPerTon: S.kwhPerTon,
      cbamYear: year, certPrice: price, fx });
    el('pwCut').textContent = res.power.cut <= 0 ? '0원 (현행 유지)' : '−' + res.power.cut.toFixed(1) + '원/kWh';
    el('pwKwh').textContent = comma(kwh) + ' kWh';
    el('pwSave').textContent = '−' + won(res.power.annualSaving) + (tons > 0 ? ' (톤당 ' + won(res.power.annualSaving / tons) + ')' : '');
    el('pwEf').textContent = `(${res.emissions.ef.toFixed(4)} tCO2eq/MWh)`;
    el('pwTco2').textContent = comma(Math.round(res.emissions.tco2 * 10) / 10) + ' tCO2e';
    el('pwCbam').textContent = won(res.emissions.costKrw) + ' (€' + Math.round(res.emissions.costEur).toLocaleString('en-US') + ')';
    el('pwNote').innerHTML = tons > 0
      ? `수출 ${comma(tons)}톤 × 톤당 ${comma(S.kwhPerTon)}kWh 기준. 무상할당 계수 ${res.emissions.factor.toFixed(3)} 적용 인증서 ${Math.round(res.emissions.certs * 10) / 10}장. `
        + `지역요금제 절감이 인증서 비용의 ${res.emissions.costKrw > 0 ? (res.power.annualSaving / res.emissions.costKrw * 100).toFixed(1) : '0'}%를 상쇄합니다. 참고용 추정입니다.`
      : '수출 물량을 넣으면 전력분 배출량과 인증서 비용이 계산됩니다.';
  }

  sel.addEventListener('change', update);
  el('pwKwhTon').addEventListener('input', (e) => {
    const n = parseFloat(String(e.target.value).replace(/[^\d.]/g, ''));
    S.kwhPerTon = isNaN(n) ? 0 : Math.max(0, n); update();
  });
  update();
  return { update, state: S };
}

export default { mountPowerPanel };
