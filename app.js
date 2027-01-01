// CONSISTENCY//10 — Prop Firm Consistency Tracker
// Rule: Best Day Profit / Total Profit <= threshold (default 15%) within maxDays (default 10)
const LS_KEY = 'consistency10_v1';
const $ = id => document.getElementById(id);
const fmt$ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:0});
const fmt$2 = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtPct = n => (isFinite(n) ? n.toFixed(1) : '—') + '%';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const DEFAULTS = {
  settings: { startingBalance:100000, profitTargetPct:10, consistencyPct:15, maxDays:10, maxDailyLossPct:5, maxDrawdownPct:10 },
  trades: []
};

let state;
try { state = JSON.parse(localStorage.getItem(LS_KEY)) || structuredClone(DEFAULTS); }
catch { state = structuredClone(DEFAULTS); }
state.settings = { ...DEFAULTS.settings, ...(state.settings||{}) };
if (!Array.isArray(state.trades)) state.trades = [];

function save(){ localStorage.setItem(LS_KEY, JSON.stringify(state)); }

// Contract-size approximations for auto P&L (per 1.0 lot, per 1.0 price move)
const CONTRACT = { EURUSD:100000, GBPUSD:100000, USDJPY:100000, GBPJPY:100000, XAUUSD:100, US30:1, NAS100:1, BTCUSD:1, ETHUSD:10, USOIL:1000, Other:1 };

function dailyGroups(){
  const map = new Map();
  for (const t of state.trades){
    if (!map.has(t.date)) map.set(t.date, []);
    map.get(t.date).push(t);
  }
  return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date, trades], i)=>{
    const pnl = trades.reduce((s,t)=>s+(+t.pnl||0),0);
    const wins = trades.filter(t=>+t.pnl>0).length;
    const losses = trades.filter(t=>+t.pnl<0).length;
    return { date, day: i+1, trades, pnl, wins, losses, winRate: trades.length? wins/trades.length*100:0 };
  });
}

function compute(){
  const s = state.settings;
  const days = dailyGroups();
  const totalPnl = state.trades.reduce((sum,t)=>sum+(+t.pnl||0),0);
  const equity = s.startingBalance + totalPnl;
  const target$ = s.startingBalance * s.profitTargetPct/100;
  const bestDay = days.length ? Math.max(...days.map(d=>d.pnl)) : 0;
  const worstDay = days.length ? Math.min(...days.map(d=>d.pnl)) : 0;
  const consistency = (totalPnl>0 && bestDay>0) ? bestDay/totalPnl*100 : 0;
  const consistencyOk = totalPnl>0 && consistency <= s.consistencyPct;
  const daysUsed = days.length;
  const daysLeft = Math.max(0, s.maxDays - daysUsed);
  const remaining = target$ - totalPnl;
  const requiredAvg = daysLeft>0 ? remaining/daysLeft : remaining;
  const idealDaily = target$ / s.maxDays;
  const maxAllowedDay = totalPnl>0 ? totalPnl * s.consistencyPct/100 : 0;
  const requiredTotalForConsistency = bestDay>0 ? bestDay / (s.consistencyPct/100) : 0;
  const dilutionNeeded = Math.max(0, requiredTotalForConsistency - totalPnl);
  // trade stats
  const wins = state.trades.filter(t=>+t.pnl>0);
  const losses = state.trades.filter(t=>+t.pnl<0);
  const grossProfit = wins.reduce((a,t)=>a+ +t.pnl,0);
  const grossLoss = Math.abs(losses.reduce((a,t)=>a+ +t.pnl,0));
  const winRate = state.trades.length ? wins.length/state.trades.length*100 : 0;
  const profitFactor = grossLoss>0 ? grossProfit/grossLoss : (grossProfit>0 ? Infinity : 0);
  const avgWin = wins.length ? grossProfit/wins.length : 0;
  const avgLoss = losses.length ? -grossLoss/losses.length : 0;
  const expectancy = state.trades.length ? totalPnl/state.trades.length : 0;
  // drawdown from equity curve (daily)
  let peak = s.startingBalance, maxDD = 0, eq = s.startingBalance;
  const equityCurve = [{label:'Start', equity:eq}];
  for (const d of days){ eq += d.pnl; equityCurve.push({label:d.date, equity:eq}); if (eq>peak) peak=eq; const dd = peak-eq; if (dd>maxDD) maxDD=dd; }
  const maxDailyLoss$ = s.startingBalance * s.maxDailyLossPct/100;
  const maxDrawdown$ = s.startingBalance * s.maxDrawdownPct/100;
  // verdict
  let verdict, verdictClass, verdictSub;
  if (!state.trades.length){ verdict='NOT STARTED'; verdictClass='pill-neutral'; verdictSub='Log a trade to begin the 10-day clock.'; }
  else if (totalPnl<=0){ verdict='BEHIND'; verdictClass='pill-fail'; verdictSub='No profit yet — consistency needs a positive total. Focus on small, repeatable wins.'; }
  else if (consistencyOk && totalPnl>=target$){ verdict='✅ PASSING'; verdictClass='pill-pass'; verdictSub=`Both rules beaten: ${fmtPct(consistency)} consistency and target hit in ${daysUsed}/${s.maxDays} days.`; }
  else if (consistencyOk){ verdict='ON PACE'; verdictClass='pill-pace'; verdictSub=`Consistency is safe at ${fmtPct(consistency)}. Keep spreading profit evenly to hit the target.`; }
  else if (daysLeft>0 && dilutionNeeded>0){ verdict='⚠ AT RISK'; verdictClass='pill-risk'; verdictSub=`Best day is ${fmtPct(consistency)} — over the ${s.consistencyPct}% cap. Add ${fmt$(dilutionNeeded)} on other days to dilute it back.`; }
  else { verdict='❌ FAILING'; verdictClass='pill-fail'; verdictSub=`Consistency blown at ${fmtPct(consistency)} with no days left to fix it.`; }
  return { s, days, totalPnl, equity, target$, bestDay, worstDay, consistency, consistencyOk, daysUsed, daysLeft, remaining, requiredAvg, idealDaily, maxAllowedDay, dilutionNeeded, wins, losses, grossProfit, grossLoss, winRate, profitFactor, avgWin, avgLoss, expectancy, maxDD, equityCurve, maxDailyLoss$, maxDrawdown$, verdict, verdictClass, verdictSub };
}

function render(){
  const c = compute();
  const s = c.s;
  // settings inputs (only if not focused)
  const setMap = { setBalance:'startingBalance', setTarget:'profitTargetPct', setConsistency:'consistencyPct', setDays:'maxDays', setDailyLoss:'maxDailyLossPct', setDrawdown:'maxDrawdownPct' };
  for (const [id,key] of Object.entries(setMap)){ const el=$(id); if (document.activeElement!==el) el.value = s[key]; }
  $('formulaThreshold').textContent = s.consistencyPct + '%';
  $('kpiDaysMax').textContent = s.maxDays;

  // hero
  $('idealDaily').innerHTML = fmt$(c.idealDaily) + '<span>/day</span>';
  $('idealConsistency').textContent = fmtPct(100/s.maxDays);
  $('maxAllowedDay').textContent = c.totalPnl>0 ? fmt$(c.maxAllowedDay) : '—';
  $('dilutionNeeded').textContent = c.dilutionNeeded>0 ? fmt$(c.dilutionNeeded) : (c.totalPnl>0 ? '$0 ✓' : '—');
  if (!state.trades.length) $('heroInsight').textContent = `Add your first trade below to see your live consistency score, pace, and exactly how much you can make today without breaking the rule.`;
  else if (c.consistencyOk && c.totalPnl>0) $('heroInsight').innerHTML = `✅ You're passing consistency at <strong>${fmtPct(c.consistency)}</strong>. Your best day (${fmt$(c.bestDay)}) is under the ${fmt$(c.maxAllowedDay)} cap. Keep each remaining day near <strong>${fmt$(c.idealDaily)}</strong> and you'll beat both rules.`;
  else if (c.totalPnl>0) $('heroInsight').innerHTML = `⚠️ Your best day is <strong>${fmtPct(c.consistency)}</strong> of total profit — over the ${s.consistencyPct}% cap. You need <strong>${fmt$(c.dilutionNeeded)}</strong> more profit on <em>other</em> days (spread over your remaining ${c.daysLeft} day${c.daysLeft===1?'':'s'}) to dilute it back under ${s.consistencyPct}%. Don't try to fix it with one more huge day — that makes it worse.`;
  else $('heroInsight').textContent = `You're not profitable yet. Consistency is measured on profit, so first get a small positive total with steady wins — then keep every day even.`;

  // verdict pill + card
  const pill = $('verdictPill'); pill.textContent = c.verdict; pill.className = 'pill ' + c.verdictClass;
  $('verdictText').textContent = c.verdict;
  $('verdictText').style.color = c.verdictClass==='pill-pass' ? 'var(--green)' : c.verdictClass==='pill-fail' ? 'var(--red)' : c.verdictClass==='pill-risk' ? 'var(--amber)' : c.verdictClass==='pill-pace' ? 'var(--blue)' : 'var(--muted)';
  $('verdictSub').textContent = c.verdictSub;
  const dotClass = c.verdictClass==='pill-pass'?'on-pass':c.verdictClass==='pill-fail'?'on-fail':c.verdictClass==='pill-risk'?'on-risk':c.verdictClass==='pill-pace'?'on-pace':'';
  $('verdictDots').innerHTML = Array.from({length:s.maxDays},(_,i)=>`<div class="vdot ${i<c.daysUsed?dotClass:''}"></div>`).join('');

  // KPIs
  $('kpiPnl').textContent = fmt$(c.totalPnl);
  $('kpiPnl').style.color = c.totalPnl>0?'var(--green)':c.totalPnl<0?'var(--red)':'var(--text)';
  $('kpiEquity').textContent = `Equity ${fmt$(c.equity)}`;
  const targetPct = c.target$>0 ? Math.max(0, Math.min(100, c.totalPnl/c.target$*100)) : 0;
  $('targetBar').style.width = targetPct + '%';
  $('kpiTargetPct').textContent = fmtPct(c.totalPnl/c.target$*100) + ' of target';
  $('kpiTargetAmt').textContent = `Target ${fmt$(c.target$)}`;
  $('kpiDays').textContent = c.daysUsed;
  $('kpiDaysLeft').textContent = c.daysLeft>0 ? `${c.daysLeft} day${c.daysLeft===1?'':'s'} left` : 'Day limit reached';
  $('daysBar').style.width = (c.daysUsed/s.maxDays*100) + '%';
  $('kpiRequiredAvg').textContent = c.remaining>0 ? `Need ${fmt$(c.requiredAvg)}/day` : 'Target hit ✓';
  $('kpiRemaining').textContent = c.remaining>0 ? `${fmt$(c.remaining)} left` : `${fmt$(-c.remaining)} over target`;
  $('kpiConsistency').textContent = c.totalPnl>0 ? fmtPct(c.consistency) : '—';
  $('kpiConsistency').style.color = c.totalPnl<=0 ? 'var(--muted)' : c.consistencyOk ? 'var(--green)' : 'var(--red)';
  $('kpiBestDay').textContent = c.days.length ? `Best day: ${fmt$(c.bestDay)} · Cap: ${fmt$(c.maxAllowedDay)}` : 'Best day: —';
  const gaugeScale = 40; // gauge shows 0–40%
  const gaugeW = Math.min(100, c.consistency/gaugeScale*100);
  const gf = $('gaugeFill'); gf.style.width = gaugeW + '%';
  gf.className = 'gauge-fill' + (c.totalPnl>0 && !c.consistencyOk ? ' bad' : c.consistency > s.consistencyPct*0.8 ? ' warn' : '');
  $('gaugeMarker').style.left = (s.consistencyPct/gaugeScale*100) + '%';
  $('kpiWinRate').textContent = state.trades.length ? fmtPct(c.winRate) : '—';
  $('kpiPF').textContent = state.trades.length ? `· PF ${isFinite(c.profitFactor)?c.profitFactor.toFixed(2):'∞'}` : '';
  $('kpiTrades').textContent = `${state.trades.length} trades · ${c.wins.length} wins · ${c.losses.length} losses`;
  $('kpiAvg').textContent = `Avg win ${c.wins.length?fmt$(c.avgWin):'—'} · Avg loss ${c.losses.length?fmt$(c.avgLoss):'—'}`;
  $('kpiExpectancy').textContent = state.trades.length ? `Expectancy ${fmt$2(c.expectancy)}/trade` : 'Expectancy —';

  renderBarChart(c);
  renderEquityChart(c);
  renderPace(c);
  renderWhatIf(c);
  renderDailyTable(c);
  renderTradeTable(c);
  renderRisk(c);
}

function renderBarChart(c){
  const el = $('barChart');
  if (!c.days.length){ el.innerHTML = '<div class="empty" style="padding:70px 0">No days logged yet — your daily bars will appear here.</div>'; $('barChartNote').textContent=''; return; }
  const maxVal = Math.max(...c.days.map(d=>Math.abs(d.pnl)), c.maxAllowedDay, c.idealDaily, 1);
  const capPct = c.maxAllowedDay/maxVal*100;
  const idealPct = c.idealDaily/maxVal*100;
  const cols = c.days.map(d=>{
    const h = Math.max(2, Math.abs(d.pnl)/maxVal*100);
    const cls = d.pnl>=0?'pos':'neg';
    const share = c.totalPnl>0 ? d.pnl/c.totalPnl*100 : 0;
    const over = c.totalPnl>0 && d.pnl>0 && share > c.s.consistencyPct;
    return `<div class="bar-col">
      <span class="bar-val ${d.pnl>=0?'pos':'neg'}" ${over?'style="color:var(--red)"':''}>${fmt$(d.pnl)}</span>
      <div class="bar-rect ${cls}" style="height:${h}%"></div>
      <span class="bar-day">D${d.day}<br>${d.date.slice(5)}</span>
    </div>`;
  }).join('');
  el.innerHTML = `<div class="bars">
    ${c.maxAllowedDay>0?`<div class="cap-line" style="bottom:${capPct}%"><span class="cap-tag" style="bottom:4px">15% cap ${fmt$(c.maxAllowedDay)}</span></div>`:''}
    <div class="cap-line ideal" style="bottom:${idealPct}%"><span class="cap-tag ideal" style="bottom:4px">ideal ${fmt$(c.idealDaily)}</span></div>
    ${cols}</div>`;
  $('barChartNote').textContent = c.consistencyOk && c.totalPnl>0
    ? `All bars sit under the amber cap — that's what passing looks like. Keep new days at or below ${fmt$(c.maxAllowedDay)} (and near the blue ideal line).`
    : c.totalPnl>0 ? `The tallest bar pokes above the amber cap — that's the day breaking your consistency. Dilute it with steady profit on other days.` : `Bars show daily P&L. Once you're profitable, the amber cap appears — no single day may exceed it.`;
}

function renderEquityChart(c){
  const el = $('equityChart');
  const pts = c.equityCurve;
  if (pts.length<2){ el.innerHTML='<div class="empty" style="padding:70px 0">Equity curve will draw as you log days.</div>'; return; }
  const W=560,H=210,P=34;
  const vals = pts.map(p=>p.equity);
  const lo = Math.min(...vals, c.s.startingBalance), hi = Math.max(...vals, c.s.startingBalance + c.target$);
  const pad = (hi-lo)*0.12 || 100; const min=lo-pad, max=hi+pad;
  const X = i => P + i*(W-2*P)/(pts.length-1);
  const Y = v => H-P - (v-min)/(max-min)*(H-2*P);
  const line = pts.map((p,i)=>`${X(i)},${Y(p.equity)}`).join(' ');
  const area = `${P},${Y(min)} ${line} ${X(pts.length-1)},${Y(min)}`;
  const targetY = Y(c.s.startingBalance + c.target$);
  const startY = Y(c.s.startingBalance);
  const dots = pts.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.equity)}" r="3.5" fill="${p.equity>=c.s.startingBalance?'#00d084':'#ff4757'}"/><text x="${X(i)}" y="${H-8}" fill="#8aa0bd" font-size="9" text-anchor="middle" font-family="JetBrains Mono">${p.label==='Start'?'Start':p.label.slice(5)}</text>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    <line x1="${P}" y1="${targetY}" x2="${W-P}" y2="${targetY}" stroke="#38bdf8" stroke-dasharray="5 4" stroke-width="1.5"/>
    <text x="${W-P}" y="${targetY-5}" fill="#38bdf8" font-size="9.5" text-anchor="end" font-family="JetBrains Mono">TARGET ${fmt$(c.s.startingBalance+c.target$)}</text>
    <line x1="${P}" y1="${startY}" x2="${W-P}" y2="${startY}" stroke="#26385a" stroke-width="1"/>
    <text x="${W-P}" y="${startY+13}" fill="#5d7396" font-size="9.5" text-anchor="end" font-family="JetBrains Mono">START ${fmt$(c.s.startingBalance)}</text>
    <polygon points="${area}" fill="rgba(0,208,132,.10)"/>
    <polyline points="${line}" fill="none" stroke="#00d084" stroke-width="2.5" stroke-linejoin="round"/>
    ${dots}</svg>`;
  $('equityNote').textContent = `${fmt$(c.equity)} equity · ${fmt$(c.totalPnl)} P&L`;
}

function renderPace(c){
  const s=c.s;
  $('paceGrid').innerHTML = `
    <div class="pace-cell"><div class="pl">Days used</div><div class="pv">${c.daysUsed}/${s.maxDays}</div><div class="pn">${c.daysLeft} remaining</div></div>
    <div class="pace-cell"><div class="pl">Still needed</div><div class="pv">${fmt$(Math.max(0,c.remaining))}</div><div class="pn">to hit target</div></div>
    <div class="pace-cell"><div class="pl">Required / day</div><div class="pv">${c.remaining>0?fmt$(c.requiredAvg):'Done ✓'}</div><div class="pn">avg over remaining days</div></div>
    <div class="pace-cell"><div class="pl">Ideal even day</div><div class="pv">${fmt$(c.idealDaily)}</div><div class="pn">target ÷ ${s.maxDays} days</div></div>`;
  const rows=[];
  if (!state.trades.length){
    rows.push({cls:'',icon:'🎯',html:`<div><strong>Your plan:</strong> make about <strong>${fmt$(c.idealDaily)}</strong> per day for ${s.maxDays} days. That gives every day a ${fmtPct(100/s.maxDays)} share — safely under the ${s.consistencyPct}% cap. Small, repeatable wins beat one hero day.</div>`});
  } else if (c.totalPnl<=0){
    rows.push({cls:'bad',icon:'🔴',html:`<div><strong>Not profitable yet.</strong> Consistency is judged on profit, so a negative total can't pass. Get a small positive total first — e.g. ${fmt$(c.idealDaily)} today — then keep days even.</div>`});
  } else if (c.consistencyOk){
    rows.push({cls:'good',icon:'✅',html:`<div><strong>Consistency safe</strong> at ${fmtPct(c.consistency)}. Cap for any new day: <strong>${fmt$(c.maxAllowedDay)}</strong>. Stay at or below it and you'll pass.</div>`});
    if (c.remaining>0) rows.push({cls:'',icon:'📈',html:`<div>Make <strong>${fmt$(c.requiredAvg)}</strong> per day over your remaining ${c.daysLeft} day${c.daysLeft===1?'':'s'} to hit the ${fmt$(c.target$)} target. That's below your cap — the plan works.</div>`});
    else rows.push({cls:'good',icon:'🏆',html:`<div><strong>Profit target hit</strong> with consistency intact. Both rules beaten — screenshot it for your firm.</div>`});
  } else {
    rows.push({cls:'bad',icon:'⚠️',html:`<div><strong>Best day is ${fmtPct(c.consistency)}</strong> — over the ${s.consistencyPct}% cap by ${fmtPct(c.consistency - s.consistencyPct)}. You need <strong>${fmt$(c.dilutionNeeded)}</strong> more profit on <em>other</em> days.</div>`});
    if (c.daysLeft>0) rows.push({cls:'warn',icon:'💧',html:`<div><strong>Dilution plan:</strong> add about <strong>${fmt$(c.dilutionNeeded/c.daysLeft)}</strong> per day across your ${c.daysLeft} remaining day${c.daysLeft===1?'':'s'} — steady, not heroic. Each extra dollar shrinks the best day's share.</div>`});
    else rows.push({cls:'bad',icon:'❌',html:`<div><strong>No days left to dilute.</strong> On your next challenge, cap day 1 from the start — use the What-If simulator before trading.</div>`});
    if (c.remaining>0) rows.push({cls:'',icon:'🎯',html:`<div>You also still need <strong>${fmt$(c.remaining)}</strong> to reach the profit target (${fmt$(c.requiredAvg)}/day). Dilution profit counts toward the target too — one plan fixes both.</div>`});
  }
  if (c.worstDay < -c.maxDailyLoss$) rows.push({cls:'bad',icon:'🛑',html:`<div><strong>Daily loss limit breached:</strong> worst day ${fmt$(c.worstDay)} vs max allowed ${fmt$(-c.maxDailyLoss$)}. Most firms fail you on this alone — size down.</div>`});
  $('pacePlan').innerHTML = rows.map(r=>`<div class="plan-row ${r.cls}"><span class="icon">${r.icon}</span>${r.html}</div>`).join('');
}

function renderWhatIf(c){
  const v = +$('whatifRange').value;
  $('whatifAmt').textContent = (v>=0?'+':'') + fmt$(v);
  $('whatifAmt').style.color = v>=0?'var(--green)':'var(--red)';
  const newTotal = c.totalPnl + v;
  const newBest = Math.max(c.bestDay, v, 0);
  const newCons = newTotal>0 && newBest>0 ? newBest/newTotal*100 : 0;
  const pass = newTotal>0 && newCons <= c.s.consistencyPct;
  const cls = newTotal<=0 ? 'warn' : pass ? 'pass' : 'fail';
  $('whatifResults').innerHTML = `
    <div class="wr ${cls}"><div class="wl">New total</div><div class="wv">${fmt$(newTotal)}</div></div>
    <div class="wr ${cls}"><div class="wl">New consistency</div><div class="wv">${newTotal>0?fmtPct(newCons):'—'}</div></div>
    <div class="wr ${cls}"><div class="wl">Result</div><div class="wv">${newTotal<=0?'NO PROFIT':pass?'✓ PASS':'✗ FAIL'}</div></div>`;
  // Safe zone: max today if it becomes best day; min today if best day already high
  let safe='';
  if (c.totalPnl>0){
    const maxIfBest = c.totalPnl * (c.s.consistencyPct/100) / (1 - c.s.consistencyPct/100);
    const minToDilute = c.bestDay>0 ? Math.max(0, c.bestDay/(c.s.consistencyPct/100) - c.totalPnl) : 0;
    safe = `💡 <strong>Safe zone for today:</strong> make <strong>at most ${fmt$(maxIfBest)}</strong> (above that, today becomes a new best day that breaks the rule).` +
      (minToDilute>0 ? ` And you need <strong>at least ${fmt$(minToDilute)}</strong> today (or spread across remaining days) to dilute your existing best day back under ${c.s.consistencyPct}%.` : ` Your existing best day is already diluted enough — any steady profit keeps you passing.`);
  } else {
    safe = `💡 <strong>Safe zone:</strong> your first profitable day sets the bar. Make a modest <strong>${fmt$(c.idealDaily)}</strong> (the even-spread pace) rather than a hero day — a huge first day is the #1 way traders fail consistency.`;
  }
  $('safeZone').innerHTML = safe;
}

function renderDailyTable(c){
  const body=$('dailyBody'), foot=$('dailyFoot');
  if (!c.days.length){ body.innerHTML='<tr><td colspan="9" class="empty">No trading days yet — add a trade below.</td></tr>'; foot.innerHTML=''; return; }
  body.innerHTML = c.days.map(d=>{
    const share = c.totalPnl>0 ? d.pnl/c.totalPnl*100 : 0;
    const over = c.totalPnl>0 && d.pnl>0 && share > c.s.consistencyPct;
    const near = c.totalPnl>0 && d.pnl>0 && !over && share > c.s.consistencyPct*0.8;
    const badge = d.pnl<=0 ? '<span class="badge na">—</span>' : over ? '<span class="badge fail">✗ Over cap</span>' : near ? '<span class="badge near">⚠ Near cap</span>' : '<span class="badge pass">✓ Within 15%</span>';
    const shareW = Math.min(100, Math.max(0, share));
    return `<tr>
      <td class="mono-num">Day ${d.day}</td><td class="mono">${d.date}</td><td>${d.trades.length}</td>
      <td>${d.wins}W / ${d.losses}L</td><td>${fmtPct(d.winRate)}</td>
      <td class="mono-num ${d.pnl>=0?'pos':'neg'}">${fmt$(d.pnl)}</td>
      <td><span class="mono-num ${over?'neg':''}">${c.totalPnl>0?fmtPct(share):'—'}</span><div class="share-bar"><div class="share-fill ${over?'over':near?'near':''}" style="width:${shareW}%"></div></div></td>
      <td>${badge}</td>
      <td><button class="del-btn" data-delday="${d.date}" title="Delete this day's trades">✕</button></td></tr>`;
  }).join('');
  foot.innerHTML = `<tr><td colspan="5">TOTAL (${c.daysUsed} days)</td><td class="${c.totalPnl>=0?'pos':'neg'}">${fmt$(c.totalPnl)}</td><td>Best ${c.totalPnl>0?fmtPct(c.consistency):'—'}</td><td colspan="2">${c.totalPnl>0?(c.consistencyOk?'<span class="badge pass">✓ PASSING</span>':'<span class="badge fail">✗ FAILING</span>'):'—'}</td></tr>`;
  body.querySelectorAll('[data-delday]').forEach(b=>b.addEventListener('click',()=>{
    const date=b.dataset.delday;
    if (confirm(`Delete all trades on ${date}?`)){ state.trades = state.trades.filter(t=>t.date!==date); save(); render(); }
  }));
}

function renderTradeTable(c){
  const body=$('tradeBody');
  $('tradeCount').textContent = `${state.trades.length} trades`;
  if (!state.trades.length){ body.innerHTML='<tr><td colspan="9" class="empty">No trades yet. Log your first trade →</td></tr>'; return; }
  const sorted=[...state.trades].sort((a,b)=> b.date.localeCompare(a.date) || b.id-a.id);
  body.innerHTML = sorted.map((t,i)=>{
    const pnl=+t.pnl||0;
    const prices = (t.entry!==''&&t.entry!=null&&t.exit!==''&&t.exit!=null) ? `${t.entry} → ${t.exit}` : '—';
    return `<tr>
      <td class="mono">${sorted.length-i}</td><td class="mono">${t.date}</td>
      <td><strong>${esc(t.symbol)}</strong></td>
      <td class="${t.direction==='long'?'dir-long':'dir-short'}">${t.direction==='long'?'▲ Long':'▼ Short'}</td>
      <td class="mono">${t.lots}</td><td class="mono">${prices}</td>
      <td class="mono-num ${pnl>=0?'pos':'neg'}">${fmt$(pnl)}</td>
      <td class="muted">${esc(t.notes||'')}</td>
      <td><button class="del-btn" data-del="${t.id}">✕</button></td></tr>`;
  }).join('');
  body.querySelectorAll('[data-del]').forEach(b=>b.addEventListener('click',()=>{
    state.trades = state.trades.filter(t=>+t.id!==+b.dataset.del); save(); render();
  }));
}

function renderRisk(c){
  const ddPct = c.s.startingBalance>0 ? c.maxDD/c.s.startingBalance*100 : 0;
  const rows=[
    ['Max daily loss limit', fmt$(-c.maxDailyLoss$), c.worstDay < -c.maxDailyLoss$ ? 'BREACHED' : `Worst day ${fmt$(c.worstDay)}`],
    ['Max drawdown limit', fmt$(-c.maxDrawdown$), `Current ${fmt$(-c.maxDD)} (${fmtPct(ddPct)})`],
    ['Profit target', fmt$(c.target$), c.totalPnl>=c.target$ ? 'HIT ✓' : `${fmt$(c.remaining)} to go`],
    ['Consistency cap', c.s.consistencyPct+'%', c.totalPnl>0 ? `${fmtPct(c.consistency)} now` : '—'],
    ['Profit factor', isFinite(c.profitFactor)?c.profitFactor.toFixed(2):'∞', `Gross +${fmt$(c.grossProfit)} / −${fmt$(c.grossLoss)}`],
  ];
  $('riskBox').innerHTML = `<div class="kpi-label" style="margin-bottom:6px">RISK LIMITS</div>` +
    rows.map(([k,v,note])=>`<div class="risk-row"><span>${k}</span><span class="rv">${v}</span><span class="muted">${note}</span></div>`).join('');
}

// ---- Auto P&L from entry/exit ----
function autoPnl(){
  const sym=$('fSymbol').value, dir=$('fDir').value;
  const lots=parseFloat($('fLots').value), entry=parseFloat($('fEntry').value), exit=parseFloat($('fExit').value);
  if (isFinite(lots)&&isFinite(entry)&&isFinite(exit)&&lots>0){
    const diff = dir==='long' ? (exit-entry) : (entry-exit);
    const size = CONTRACT[sym] ?? 1;
    $('fPnl').value = Math.round(diff*lots*size*100)/100;
    $('autoPnlHint').textContent = `Auto P&L: ${diff.toFixed(5)} × ${lots} lots × ${size} = ${fmt$2(+$('fPnl').value)} (approx. — edit if your contract differs)`;
  }
}
['fSymbol','fDir','fLots','fEntry','fExit'].forEach(id=>$(id).addEventListener('input',autoPnl));

// ---- Add trade ----
$('tradeForm').addEventListener('submit', e=>{
  e.preventDefault();
  const pnl = parseFloat($('fPnl').value);
  if (!isFinite(pnl)){ alert('Enter a P&L amount.'); return; }
  state.trades.push({
    id: Date.now()+Math.floor(Math.random()*1000),
    date: $('fDate').value || new Date().toISOString().slice(0,10),
    symbol: $('fSymbol').value, direction: $('fDir').value,
    lots: parseFloat($('fLots').value)||1,
    entry: $('fEntry').value, exit: $('fExit').value,
    pnl, notes: $('fNotes').value.trim()
  });
  save(); render();
  $('fEntry').value=''; $('fExit').value=''; $('fNotes').value='';
  $('autoPnlHint').textContent='Tip: enter Entry + Exit and P&L auto-fills (approx. contract size). Or just type P&L directly.';
});

// ---- Settings ----
$('settingsToggle').addEventListener('click',()=>{ $('settingsPanel').hidden = !$('settingsPanel').hidden; });
const setMap = { setBalance:'startingBalance', setTarget:'profitTargetPct', setConsistency:'consistencyPct', setDays:'maxDays', setDailyLoss:'maxDailyLossPct', setDrawdown:'maxDrawdownPct' };
for (const [id,key] of Object.entries(setMap)){
  $(id).addEventListener('input',()=>{ const v=parseFloat($(id).value); if (isFinite(v)&&v>0){ state.settings[key]=v; save(); render(); } });
}
$('whatifRange').addEventListener('input',()=>renderWhatIf(compute()));

// ---- Demo data ----
function demoTrades(daysPnl){
  // daysPnl: array of {date, trades:[pnl,...]}
  const out=[]; let id=1;
  const syms=['EURUSD','XAUUSD','NAS100','GBPUSD','BTCUSD'];
  daysPnl.forEach((d,di)=>{
    d.trades.forEach((pnl,ti)=>{
      out.push({ id:id++, date:d.date, symbol:syms[(di+ti)%syms.length], direction: pnl>=0?'long':'short', lots:1, entry:'', exit:'', pnl, notes: ti===0?'Demo day':'Demo' });
    });
  });
  return out;
}
function todayPlus(n){ const d=new Date(); d.setDate(d.getDate()-n); return d.toISOString().slice(0,10); }
$('demoPassBtn').addEventListener('click',()=>{
  if (!confirm('Load the PASSING demo? This replaces your current trades.')) return;
  const amounts=[1420,1480,1510,1490,1530,1460,1500];
  state.trades = demoTrades(amounts.map((a,i)=>({ date: todayPlus(6-i), trades:[Math.round(a*0.6), Math.round(a*0.4)] })));
  save(); render();
});
$('demoFailBtn').addEventListener('click',()=>{
  if (!confirm('Load the FAILING demo (front-loaded hero day)? This replaces your current trades.')) return;
  const amounts=[6200,420,510,380,460,390,440];
  state.trades = demoTrades(amounts.map((a,i)=>({ date: todayPlus(6-i), trades:[Math.round(a*0.7), Math.round(a*0.3)] })));
  save(); render();
});
$('resetBtn').addEventListener('click',()=>{
  if (!confirm('Reset everything (trades + settings)?')) return;
  state = structuredClone(DEFAULTS); save(); render();
});
$('exportBtn').addEventListener('click',()=>{
  const c=compute();
  let csv='date,day,symbol,direction,lots,entry,exit,pnl,notes\n';
  const dayOf={}; c.days.forEach(d=>dayOf[d.date]=d.day);
  [...state.trades].sort((a,b)=>a.date.localeCompare(b.date)).forEach(t=>{
    csv+=`${t.date},${dayOf[t.date]||''},${t.symbol},${t.direction},${t.lots},${t.entry},${t.exit},${t.pnl},"${(t.notes||'').replace(/"/g,'""')}"\n`;
  });
  csv+=`\nDaily summary\n date,day,trades,pnl,share_pct\n`;
  c.days.forEach(d=>{ csv+=`${d.date},${d.day},${d.trades.length},${d.pnl},${c.totalPnl>0?(d.pnl/c.totalPnl*100).toFixed(2):0}\n`; });
  csv+=`\nTotal P&L,${c.totalPnl}\nBest day,${c.bestDay}\nConsistency %,${c.totalPnl>0?(c.consistency).toFixed(2):0}\nVerdict,${c.verdict}\n`;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  a.download='consistency10-export.csv'; a.click(); URL.revokeObjectURL(a.href);
});

// init date default = today
$('fDate').value = new Date().toISOString().slice(0,10);
render();
