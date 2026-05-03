const STORAGE_KEYS = ["checkins","breathingSessions","groundingSessions","reframingEntries","problemSolvingEntries","journalEntries","ifThenPlans","reminderSettings","morningCheckins","middayResets","sleepRoutines","recoveryActions","mediaBreakLogs","weeklyReviews","warningSigns","relapsePreventionPlans","habitLogs"];
const MENU_TYPES = [
  ["morning","朝の30秒チェック"],["checkin","今日のチェック"],["midday","昼の1分リセット"],["breathing","1分呼吸"],["grounding","5-4-3-2-1"],["reframing","3問リフレーミング"],["problem","変えられること整理"],["sleep","睡眠準備"],["recovery","回復行動チェック"],["media","SNS・ニュース休憩"],["journal","3行ジャーナル"],["weekly","週間レビュー"]
];
const DAILY_MESSAGES = ["今できることを少しずつしよう。","できなかった日があっても大丈夫です。","完璧さより、戻ってくることを大切にしましょう。","今日は短くても十分です。"];
const GROUNDING_STEPS = [["see","今見えるものを5つ"],["touch","今触れている感覚を4つ"],["hear","今聞こえる音を3つ"],["smell","今感じる匂いを2つ"],["taste","今感じる味や口の中の感覚を1つ"]];
const RECOVERY_ITEMS = ["5分以上歩いた","外の空気に触れた","日光を浴びた","誰かと少し話した","水分をとった","画面から少し離れた","ありがとうを1つ伝えた","自分を責める言葉を少し弱めた","予定を1つ減らした","早めに休む準備をした"];
const WARNING_ITEMS = ["睡眠が短くなる","SNSを見る時間が増える","イライラしやすい","食欲が変わる","人と話したくなくなる","仕事の前に強い憂うつが出る","体が重い","呼吸が浅い"];
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

let toastTimer = 0;
let breathTimer = 0;
let breathingStartedAt = 0;
let groundingIndex = 0;
let groundingAnswers = {};

document.addEventListener("DOMContentLoaded", () => {
  registerServiceWorker();
  renderStaticLists();
  bindNavigation();
  bindSliders();
  bindForms();
  bindBreathing();
  bindGrounding();
  renderHome();
  showScreen("home");
});

function bindNavigation() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-route]");
    if (!button) return;
    showScreen(button.dataset.route);
  });
}

function showScreen(name) {
  $$(".screen").forEach((screen) => screen.classList.toggle("is-active", screen.dataset.screen === name));
  $$(".bottom-nav button").forEach((button) => button.classList.toggle("is-active", button.dataset.route === name));
  if (name === "home") renderHome();
  if (name === "habits") renderHabits();
  if (name === "settings") renderSettings();
  if (name === "weekly") renderWeeklyStats();
  if (name === "grounding") resetGrounding();
  $("#app").focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderStaticLists() {
  $("#recoveryActionsBox").innerHTML = `<legend>今日できた小さな回復行動</legend>` + RECOVERY_ITEMS.map((item) => `<label><input type="checkbox" name="recoveryActions" value="${item}">${item}</label>`).join("");
  $("#warningSignsBox").innerHTML = `<legend>自分に出やすい前兆</legend>` + WARNING_ITEMS.map((item) => `<label><input type="checkbox" name="warningSigns" value="${item}">${item}</label>`).join("");
}

function bindSliders() {
  ["anger","anxiety","stress","lowMood"].forEach((name) => bindSlider(`${name}Range`, `${name}Value`));
  ["morningMood","morningAnxiety","morningIrritability","morningStress","morningFatigue","morningSleepQuality"].forEach((id) => bindSlider(id, `${id}Value`));
}
function bindSlider(inputId, outputId) {
  const input = $(`#${inputId}`);
  const output = $(`#${outputId}`);
  if (!input || !output) return;
  input.addEventListener("input", () => output.value = input.value);
}

function bindForms() {
  $("#checkinForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const values = { anger:+$("#angerRange").value, anxiety:+$("#anxietyRange").value, stress:+$("#stressRange").value, lowMood:+$("#lowMoodRange").value };
    addRecord("checkins", base(values));
    logHabit("checkin","今日のチェック");
    renderRecommendation(values);
    showToast("保存しました");
  });
  $("#reframingForm").addEventListener("submit", (e) => saveText(e, "reframingEntries", "reframing", "3問リフレーミング", { event: val("eventInput"), interpretation: val("interpretationInput"), alternative: val("alternativeInput"), tinyAction: val("tinyActionInput") }));
  $("#problemForm").addEventListener("submit", (e) => saveText(e, "problemSolvingEntries", "problem", "変えられること整理", { concern: val("concernInput"), changeable: val("changeableInput"), unchangeable: val("unchangeableInput"), smallStep: val("smallStepInput") }));
  $("#journalForm").addEventListener("submit", (e) => saveText(e, "journalEntries", "journal", "3行ジャーナル", { stressful: val("stressfulInput"), managed: val("managedInput"), good: val("goodInput") }));
  $("#morningForm").addEventListener("submit", (e) => saveExtended(e, "morningCheckins", "morning", "朝の30秒チェック", { mood:+$("#morningMood").value, anxiety:+$("#morningAnxiety").value, irritability:+$("#morningIrritability").value, stress:+$("#morningStress").value, fatigue:+$("#morningFatigue").value, sleepHours:+$("#morningSleepHours").value || 0, sleepQuality:+$("#morningSleepQuality").value, goal: val("morningGoal") }, "今日の状態を見える化できました。完璧に整える必要はありません。まずは小さく始めましょう。"));
  $("#middayForm").addEventListener("submit", (e) => saveExtended(e, "middayResets", "midday", "昼の1分リセット", { selected: $("input[name='middayReset']:checked").value }, "短く整えました。午後も一つずつで大丈夫です。"));
  $("#sleepForm").addEventListener("submit", (e) => saveExtended(e, "sleepRoutines", "sleep", "睡眠準備", { checks: checked("sleepChecks"), tomorrowWorry: val("tomorrowWorry"), tomorrowStep: val("tomorrowStep"), goodThing: val("sleepGoodThing"), bedtime: $("#bedtimePlan").value }, "今夜はここまでで大丈夫です。"));
  $("#recoveryForm").addEventListener("submit", (e) => { const actions = checked("recoveryActions"); saveExtended(e, "recoveryActions", "recovery", "回復行動チェック", { actions, count: actions.length }, actions.length ? "保存しました。" : "今日はできなくても大丈夫です。気づけたことが一歩です。"); });
  $("#mediaForm").addEventListener("submit", (e) => saveExtended(e, "mediaBreakLogs", "media", "SNS・ニュース休憩", { feltTooMuch: $("#mediaTooMuch").checked, increased: $("#mediaMoodUp").checked, reduceTime: val("mediaReduceTime"), alternative: val("mediaAlternative") }, "明日の負担を少し軽くするメモを残しました。"));
  $("#weeklyForm").addEventListener("submit", (e) => saveExtended(e, "weeklyReviews", "weekly", "週間レビュー", { stats: getWeeklySummary(), stableDays: val("stableDays"), hardDays: val("hardDays"), workedActions: val("workedActions"), nextRecovery: val("nextRecovery"), nextReduce: val("nextReduce") }, "レビューを保存しました。"));
  $("#warningForm").addEventListener("submit", (e) => saveExtended(e, "warningSigns", "warning", "前兆メモ", { signs: checked("warningSigns"), freeText: val("warningFree"), coping: val("warningCoping") }, "前兆メモを保存しました。"));
  $("#relapseForm").addEventListener("submit", (e) => saveExtended(e, "relapsePreventionPlans", "relapse", "再発予防プラン", { signs: val("relapseSigns"), risk: val("relapseRisk"), helps: val("relapseHelps"), person: val("relapsePerson"), lighten: val("relapseLighten"), words: val("relapseWords") }, "プランを保存しました。"));
  $("#planForm").addEventListener("submit", savePlan);
  $$("[data-plan-if]").forEach((button) => button.addEventListener("click", () => { $("#ifInput").value = button.dataset.planIf; $("#thenInput").value = button.dataset.planThen; }));
  $("#reminderForm").addEventListener("submit", saveReminderSettings);
  $("#exportDataBtn").addEventListener("click", exportData);
  $("#resetDataBtn").addEventListener("click", resetData);
  $("#reminderActionBtn").addEventListener("click", () => showScreen($("#reminderActionBtn").dataset.route));
}

function bindBreathing() {
  $("#startBreathingBtn").addEventListener("click", startBreathing);
  $("#resetBreathingBtn").addEventListener("click", resetBreathing);
  $$("[data-breathing-feedback]").forEach((button) => button.addEventListener("click", () => {
    addRecord("breathingSessions", base({ feedback: button.dataset.breathingFeedback }));
    logHabit("breathing", "1分呼吸");
    button.closest(".feedback-grid").querySelectorAll("button").forEach((b) => b.disabled = true);
    showToast("保存しました");
    renderHome();
  }));
}

function startBreathing() {
  resetBreathing(false);
  breathingStartedAt = Date.now();
  $("#startBreathingBtn").disabled = true;
  $("#breathingFeedback").classList.add("is-hidden");
  updateBreathing();
  breathTimer = window.setInterval(updateBreathing, 40);
}

function updateBreathing() {
  const elapsed = Date.now() - breathingStartedAt;
  const total = 60000;
  if (elapsed >= total) {
    completeBreathing();
    return;
  }
  const cycle = elapsed % 10000;
  const inhale = cycle < 4000;
  const phaseDuration = inhale ? 4000 : 6000;
  const phaseElapsed = inhale ? cycle : cycle - 4000;
  const t = Math.min(1, phaseElapsed / phaseDuration);
  const eased = easeInOut(t);
  const radius = inhale ? 38 + (88 - 38) * eased : 88 - (88 - 38) * eased;

  $("#breathingInnerCircle").setAttribute("r", radius.toFixed(2));
  $("#breathingPhase").textContent = inhale ? "吸う" : "吐く";
  $("#breathingTimer").textContent = `${Math.max(1, Math.ceil((phaseDuration - phaseElapsed) / 1000))}秒`;
  $("#breathingTotalTimer").textContent = `${Math.max(0, Math.ceil((total - elapsed) / 1000))}秒`;
  $("#breathingProgress").style.width = `${Math.min(100, elapsed / total * 100)}%`;
}

function completeBreathing() {
  window.clearInterval(breathTimer);
  breathTimer = 0;
  $("#breathingInnerCircle").setAttribute("r", "38");
  $("#breathingPhase").textContent = "完了";
  $("#breathingTimer").textContent = "0秒";
  $("#breathingTotalTimer").textContent = "0秒";
  $("#breathingProgress").style.width = "100%";
  $("#startBreathingBtn").disabled = false;
  $("#startBreathingBtn").textContent = "もう一度";
  $("#breathingFeedback").classList.remove("is-hidden");
}

function resetBreathing(resetText = true) {
  window.clearInterval(breathTimer);
  breathTimer = 0;
  $("#breathingInnerCircle").setAttribute("r", "38");
  $("#breathingPhase").textContent = "準備";
  $("#breathingTimer").textContent = "4秒";
  $("#breathingTotalTimer").textContent = "60秒";
  $("#breathingProgress").style.width = "0%";
  $("#startBreathingBtn").disabled = false;
  if (resetText) $("#startBreathingBtn").textContent = "はじめる";
  $("#breathingFeedback").classList.add("is-hidden");
  $$("[data-breathing-feedback]").forEach((button) => button.disabled = false);
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function bindGrounding() {
  $("#groundingNextBtn").addEventListener("click", () => advanceGrounding(false));
  $("#groundingSkipBtn").addEventListener("click", () => advanceGrounding(true));
}
function resetGrounding() {
  groundingIndex = 0;
  groundingAnswers = {};
  $("#groundingTextarea").value = "";
  $("#groundingComplete").classList.add("is-hidden");
  renderGroundingStep();
}
function renderGroundingStep() {
  const step = GROUNDING_STEPS[groundingIndex];
  if (!step) return;
  $("#groundingStepText").textContent = `${groundingIndex + 1} / ${GROUNDING_STEPS.length}`;
  $("#groundingPrompt").textContent = step[1];
  $("#groundingNextBtn").textContent = groundingIndex === GROUNDING_STEPS.length - 1 ? "完了" : "次へ";
}
function advanceGrounding(skip) {
  const step = GROUNDING_STEPS[groundingIndex];
  groundingAnswers[step[0]] = skip ? "" : $("#groundingTextarea").value.trim();
  groundingIndex += 1;
  $("#groundingTextarea").value = "";
  if (groundingIndex >= GROUNDING_STEPS.length) {
    addRecord("groundingSessions", base({ responses: groundingAnswers }));
    logHabit("grounding", "5-4-3-2-1");
    $("#groundingComplete").classList.remove("is-hidden");
    showToast("保存しました");
    renderHome();
  } else {
    renderGroundingStep();
  }
}

function renderRecommendation(values) {
  const rec = recommend(values);
  $("#recommendationPanel").innerHTML = `<h3>${rec.title}</h3><p class="lead">${rec.body}</p><div class="recommendation-actions">${rec.actions.map((a) => `<button class="btn btn-secondary" data-route="${a.route}" type="button">${a.label}</button>`).join("")}</div>`;
  $("#recommendationPanel").classList.remove("is-hidden");
}
function recommend(v) {
  const max = Math.max(v.anger, v.anxiety, v.stress, v.lowMood);
  if (max <= 3) return { title:"今日は軽めに整えましょう", body:"全体的には低めです。今日良かったことを1つだけ残しましょう。", actions:[{label:"3行ジャーナルへ",route:"journal"}] };
  const top = [["anger",v.anger],["anxiety",v.anxiety],["stress",v.stress],["lowMood",v.lowMood]].reduce((a,b)=>b[1]>a[1]?b:a)[0];
  if (top === "anger") return { title:"怒りが強めです", body:"まずは呼吸を整えてから、見方を少し広げましょう。", actions:[{label:"1分呼吸へ",route:"breathing"},{label:"3問リフレーミングへ",route:"reframing"}] };
  if (top === "anxiety") return { title:"不安が強めです", body:"五感に注意を戻してから、呼吸を整えましょう。", actions:[{label:"5-4-3-2-1へ",route:"grounding"},{label:"1分呼吸へ",route:"breathing"}] };
  if (top === "stress") return { title:"ストレスが強めです", body:"変えられることを分けて、今日できることを少しずつ。", actions:[{label:"整理する",route:"problem"}] };
  return { title:"落ち込みが強めです", body:"3行だけ書いて、今できることを少しずつ進めましょう。", actions:[{label:"3行ジャーナルへ",route:"journal"}] };
}

function renderHome() {
  const today = new Date();
  $("#todayLabel").textContent = new Intl.DateTimeFormat("ja-JP",{month:"long",day:"numeric",weekday:"short"}).format(today);
  $("#dailyMessage").textContent = DAILY_MESSAGES[today.getDate() % DAILY_MESSAGES.length];
  const logs = getRecords("habitLogs");
  $("#returnCount").textContent = logs.length;
  $("#weekCountHome").textContent = getWeekLogs(logs).length;
  renderReminder(logs);
  renderTodayStatus(logs);
}
function renderTodayStatus(logs = getRecords("habitLogs")) {
  const today = getDayKey();
  $("#todayStatusList").innerHTML = MENU_TYPES.map(([type,label]) => {
    const count = logs.filter((log) => log.dayKey === today && log.type === type).length;
    return `<div class="status-item"><div><strong>${label}</strong></div><span class="status-badge">${count ? `${count}回` : "まだ"}</span></div>`;
  }).join("");
}
function renderHabits() {
  const logs = getRecords("habitLogs");
  const todayLogs = logs.filter((log) => log.dayKey === getDayKey());
  $("#todayLogCount").textContent = todayLogs.length;
  $("#weekCountHabits").textContent = getWeekLogs(logs).length;
  renderMoodChart();
  renderPlans();
}
function renderMoodChart() {
  const days = getLastSevenDays();
  const morning = getRecords("morningCheckins");
  const checks = getRecords("checkins");
  const habits = getRecords("habitLogs");
  const series = [
    ["気分",10,"mood-low",days.map((d)=>avgForDay(morning,d.key,"mood"))],
    ["不安",10,"mood-anxiety",days.map((d)=>avgForDay([...morning,...checks],d.key,"anxiety"))],
    ["ストレス",10,"mood-stress",days.map((d)=>avgForDay([...morning,...checks],d.key,"stress"))],
    ["睡眠",10,"mood-sleep",days.map((d)=>avgForDay(morning,d.key,"sleepHours"))],
    ["セルフケア",Math.max(1,...days.map((d)=>habits.filter((h)=>h.dayKey===d.key).length)),"mood-care",days.map((d)=>habits.filter((h)=>h.dayKey===d.key).length)]
  ];
  $("#moodChart").innerHTML = series.map(([label,max,cls,values]) => `<div class="trend-row"><span>${label}</span><div class="mini-bars">${values.map((v)=>`<span class="mini-bar ${cls}" style="height:${v ? Math.max(6, v/max*100) : 4}%"></span>`).join("")}</div><strong>${label==="セルフケア"?Math.round(avg(values))+"回":label==="睡眠"?avg(values).toFixed(1)+"h":avg(values).toFixed(1)}</strong></div>`).join("");
}
function renderWeeklyStats() {
  const stats = getWeeklySummary();
  $("#weeklyStats").innerHTML = [["今週の平均気分",stats.mood],["今週の平均不安",stats.anxiety],["今週の平均ストレス",stats.stress],["睡眠時間の平均",`${stats.sleepHours}h`],["セルフケア回数",`${stats.selfCareCount}回`]].map(([label,value])=>`<article class="stat-card"><span>${label}</span><strong>${value}</strong><small>過去7日間</small></article>`).join("");
}
function getWeeklySummary() {
  const keys = getLastSevenDays().map((d)=>d.key);
  const morning = getRecords("morningCheckins").filter((e)=>keys.includes(e.dayKey));
  const checks = getRecords("checkins").filter((e)=>keys.includes(e.dayKey));
  const logs = getRecords("habitLogs").filter((e)=>keys.includes(e.dayKey));
  return { mood:avg(morning.map((e)=>+e.mood)).toFixed(1), anxiety:avg([...morning.map((e)=>+e.anxiety),...checks.map((e)=>+e.anxiety)]).toFixed(1), stress:avg([...morning.map((e)=>+e.stress),...checks.map((e)=>+e.stress)]).toFixed(1), sleepHours:avg(morning.map((e)=>+e.sleepHours)).toFixed(1), selfCareCount:logs.length };
}
function renderPlans() {
  const plans = getRecords("ifThenPlans");
  $("#planList").innerHTML = plans.length ? plans.slice().reverse().map((p)=>`<div class="plan-item"><div><strong>もし ${escapeHtml(p.ifText)}</strong><small>そのとき ${escapeHtml(p.thenText)}</small></div></div>`).join("") : `<p class="empty-state">先に決めておくと、迷う時間が少し減ります。</p>`;
}
function renderSettings() {
  const settings = getReminderSettings();
  $("#morningReminderTime").value = settings.morning;
  $("#noonReminderTime").value = settings.noon;
  $("#nightReminderTime").value = settings.night;
  $("#dataSummary").innerHTML = STORAGE_KEYS.map((key)=>`<div class="summary-item"><span>${key}</span><strong>${key==="reminderSettings" ? (getObject(key,null) ? "保存済み" : "未設定") : getRecords(key).length}</strong></div>`).join("");
}
function renderReminder(logs) {
  const due = getDueReminder(logs);
  const card = $("#reminderCard");
  if (!due) {
    card.classList.add("is-hidden");
    return;
  }
  $("#reminderTitle").textContent = due.title;
  $("#reminderBody").textContent = due.body;
  $("#reminderActionBtn").textContent = due.button;
  $("#reminderActionBtn").dataset.route = due.route;
  card.classList.remove("is-hidden");
}
function getDueReminder(logs) {
  const now = new Date();
  const todayLogs = logs.filter((log)=>log.dayKey === getDayKey(now));
  const settings = getReminderSettings();
  const reminders = [
    { key:"night", type:"sleep", title:"そろそろ眠る準備の時間です", body:"明日の不安を少し外に出しておきましょう。", button:"睡眠準備へ", route:"sleep" },
    { key:"noon", type:"midday", title:"そろそろ昼のリセット時間です", body:"短く戻るだけで大丈夫です。", button:"昼のリセットへ", route:"midday" },
    { key:"morning", type:"morning", title:"そろそろ朝のチェック時間です", body:"今の状態を数字にするだけで大丈夫です。", button:"朝のチェックへ", route:"morning" }
  ];
  return reminders.find((item)=>compareTime(now, settings[item.key]) >= 0 && !todayLogs.some((log)=>log.type === item.type)) || null;
}

function saveText(event, key, type, label, payload) {
  event.preventDefault();
  if (!Object.values(payload).some((value)=>String(value).trim())) {
    showToast("ひとつだけでも書けたら保存できます");
    return;
  }
  addRecord(key, base(payload));
  logHabit(type, label);
  event.currentTarget.reset();
  renderHome();
  showToast("保存しました");
}
function saveExtended(event, key, type, label, payload, message) {
  event.preventDefault();
  addRecord(key, base(payload));
  logHabit(type, label);
  event.currentTarget.reset();
  renderHome();
  showToast(message);
}
function savePlan(event) {
  event.preventDefault();
  const ifText = val("ifInput");
  const thenText = val("thenInput");
  if (!ifText || !thenText) {
    showToast("両方を入れてください");
    return;
  }
  addRecord("ifThenPlans", base({ ifText, thenText }));
  event.currentTarget.reset();
  renderPlans();
  showToast("保存しました");
}
function saveReminderSettings(event) {
  event.preventDefault();
  setObject("reminderSettings", { morning:$("#morningReminderTime").value || "08:30", noon:$("#noonReminderTime").value || "12:30", night:$("#nightReminderTime").value || "21:30" });
  showToast("保存しました");
  renderHome();
}
function exportData() {
  const data = Object.fromEntries(STORAGE_KEYS.map((key)=>[key, key === "reminderSettings" ? getObject(key, null) : getRecords(key)]));
  const url = URL.createObjectURL(new Blob([JSON.stringify({ appName:"こころリセット", exportedAt:new Date().toISOString(), data }, null, 2)], { type:"application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `kokoro-reset-${getDayKey()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
function resetData() {
  if (!confirm("保存した記録を削除します。よろしいですか？")) return;
  STORAGE_KEYS.forEach((key)=>localStorage.removeItem(key));
  renderHome();
  renderSettings();
  showToast("削除しました");
}

function base(payload = {}) { return { id:createId(), createdAt:new Date().toISOString(), dayKey:getDayKey(), ...payload }; }
function logHabit(type, label) { addRecord("habitLogs", base({ type, label })); }
function val(id) { return $(`#${id}`).value.trim(); }
function checked(name) { return $$(`input[name='${name}']:checked`).map((input)=>input.value); }
function getRecords(key) { try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; } catch { return []; } }
function setRecords(key, records) { localStorage.setItem(key, JSON.stringify(records)); }
function addRecord(key, record) { const records = getRecords(key); records.push(record); setRecords(key, records); }
function getObject(key, fallback = {}) { try { const value = JSON.parse(localStorage.getItem(key)); return value && typeof value === "object" && !Array.isArray(value) ? value : fallback; } catch { return fallback; } }
function setObject(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function getReminderSettings() { return { morning:"08:30", noon:"12:30", night:"21:30", ...getObject("reminderSettings", {}) }; }
function compareTime(date, time) { const [hours, minutes] = String(time).split(":").map(Number); const target = new Date(date); target.setHours(hours || 0, minutes || 0, 0, 0); return date - target; }
function getDayKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
function getLastSevenDays() { return Array.from({ length:7 }, (_,index)=>{ const date = new Date(); date.setDate(date.getDate() - (6 - index)); return { key:getDayKey(date) }; }); }
function startOfWeek(date) { const copy = new Date(date); copy.setDate(copy.getDate() - ((copy.getDay()+6)%7)); copy.setHours(0,0,0,0); return copy; }
function getWeekLogs(logs) { const start = startOfWeek(new Date()); return logs.filter((log)=>new Date(log.createdAt) >= start); }
function avg(values) { const valid = values.filter(Number.isFinite); return valid.length ? valid.reduce((sum,value)=>sum+value,0)/valid.length : 0; }
function avgForDay(records, day, key) { return avg(records.filter((record)=>record.dayKey === day).map((record)=>+record[key])); }
function createId() { return globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function escapeHtml(value) { return String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;"); }
function showToast(message) { const toast = $("#toast"); toast.textContent = message; toast.classList.add("is-visible"); clearTimeout(toastTimer); toastTimer = setTimeout(()=>toast.classList.remove("is-visible"),2400); }
function registerServiceWorker() { if ("serviceWorker" in navigator) navigator.serviceWorker.register("kokoro-reset-fresh-sw.js").catch(()=>{}); }
