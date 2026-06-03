const providers = require('./providers');

function getProvider(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'ai_provider'").get();
  return row?.value || 'deepseek';
}

function getApiKey(db) {
  const providerId = getProvider(db);
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(`${providerId}_api_key`);
  return row?.value || '';
}

async function callAI(db, systemPrompt, userMessage) {
  const providerId = getProvider(db);
  const apiKey = getApiKey(db);
  if (!apiKey) {
    const prov = providers.find(p => p.id === providerId);
    return `未配置 API Key，请在下方选择 AI 提供商并设置对应的 API Key（${prov?.name || providerId}）。`;
  }

  const provider = providers.find(p => p.id === providerId) || providers[0];

  const response = await fetch(provider.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...provider.authHeader(apiKey),
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 2048,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    }),
  });

  if (!response.ok) {
    let msg = `API 请求失败 (${response.status})`;
    if (response.status === 401) msg = 'API Key 无效，请检查后重新设置。';
    else if (response.status === 429) msg = 'API 请求频率过高，请稍后再试。';
    else if (response.status === 402) msg = '账户余额不足，请充值。';
    throw new Error(msg);
  }

  const data = await response.json();
  return provider.parseResponse(data);
}

function buildTrainingContext(db) {
  const recentRecords = db.prepare('SELECT * FROM training_records ORDER BY date DESC LIMIT 30').all();
  const activePlans = db.prepare("SELECT * FROM training_plans WHERE end_date >= date('now', 'localtime') ORDER BY start_date DESC").all();
  return { recentRecords, activePlans };
}

function extractJson(text) {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0, inString = false, escape = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (escape) { escape = false; continue; }
    if (c === '\\') { escape = true; continue; }
    if (c === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return text.slice(start, i + 1); }
  }
  return null;
}

function normalizePlanData(parsed, overrides) {
  const planData = parsed;
  Object.assign(planData, overrides);
  if (!Array.isArray(planData.runs)) planData.runs = [];
  planData.runs = planData.runs.filter(r => r.date).map(r => ({
    date: String(r.date).trim(),
    distance: Number(r.distance) || 0,
    run_type: String(r.run_type || 'easy').trim(),
    description: String(r.description || '').trim(),
  }));
  if (planData.runs.length > 0) {
    planData.runs.sort((a, b) => a.date.localeCompare(b.date));
    planData.end_date = planData.runs[planData.runs.length - 1].date;
  } else {
    planData.end_date = overrides.end_date || overrides.start_date || '';
  }
  planData.name = planData.name || '未命名计划';
  planData.description = planData.description || '';
  return planData;
}

async function analyzeTraining(db) {
  const { recentRecords } = buildTrainingContext(db);
  if (recentRecords.length === 0) return '还没有训练记录，开始跑步后我就可以帮你分析了！';
  const recordsSummary = recentRecords.map(r =>
    `日期:${r.date} 距离:${r.distance}km 时长:${r.duration_minutes}分钟 配速:${r.pace} 心率:${r.heart_rate_avg} 类型:${r.run_type} 感受:${r.feeling}/5 备注:${r.notes}`
  ).join('\n');
  const systemPrompt = `你是一位专业的跑步教练。请分析跑步数据并给出改进建议。用中文，300字以内。`;
  const userMessage = `请分析我最近的跑步训练数据，给出改进建议：\n\n${recordsSummary}`;
  return await callAI(db, systemPrompt, userMessage);
}

async function generatePlan(db, params) {
  const { goal, daysPerWeek, currentLevel, startDate, weeks } = params;
  const { recentRecords } = buildTrainingContext(db);
  let recordsInfo = '';
  if (recentRecords.length > 0) {
    const avgDist = recentRecords.slice(0, 10).reduce((s, r) => s + r.distance, 0) / Math.min(recentRecords.length, 10);
    recordsInfo = `\n最近平均每次跑${avgDist.toFixed(1)}km。`;
  }
  const systemPrompt = `你是一位专业的跑步教练。你必须严格输出JSON（不要输出其他内容）：
{"name":"计划名称","description":"计划描述","runs":[{"date":"YYYY-MM-DD","distance":数字,"run_type":"easy/tempo/interval/long/recovery/race","description":"说明"}]}`;
  const userMessage = `请生成跑步训练计划：目标：${goal} 每周${daysPerWeek}天 水平：${currentLevel} 开始：${startDate} ${weeks}周${recordsInfo}。严格输出JSON。`;
  const raw = await callAI(db, systemPrompt, userMessage);
  const jsonStr = extractJson(raw);
  if (!jsonStr) return { markdown: raw, planData: null };
  try {
    const planData = normalizePlanData(JSON.parse(jsonStr), { start_date: startDate, goal, end_date: startDate });
    return { markdown: raw, planData };
  } catch {
    return { markdown: raw, planData: null };
  }
}

async function analyzeRecord(db, recordId) {
  const record = db.prepare('SELECT * FROM training_records WHERE id = ?').get(recordId);
  if (!record) return '未找到该记录。';
  const systemPrompt = `跑步教练。请对单次训练给出简短评价。用中文，100字以内。`;
  const userMessage = `分析这次跑步：距离${record.distance}km，时长${record.duration_minutes}分钟，配速${record.pace}，心率${record.heart_rate_avg}，类型${record.run_type}，感受${record.feeling}/5。`;
  return await callAI(db, systemPrompt, userMessage);
}

async function analyzePlan(db, planId) {
  const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(planId);
  if (!plan) return '未找到该计划。';
  const runs = db.prepare('SELECT * FROM planned_runs WHERE plan_id = ? ORDER BY date').all(planId);
  if (runs.length === 0) return '该计划还没有训练安排。';
  const runsSummary = runs.map(r => `日期:${r.date} 距离:${r.distance}km 类型:${r.run_type} 说明:${r.description || '无'}`).join('\n');
  const systemPrompt = `资深跑步教练，擅长评估训练计划。用中文，200字以内。`;
  const userMessage = `评估训练计划：\n名称：${plan.name}\n目标：${plan.goal || '未指定'}\n日期：${plan.start_date} ~ ${plan.end_date}\n训练安排：\n${runsSummary}\n\n请从训练量递增、强度搭配、恢复安排等方面评价。`;
  return await callAI(db, systemPrompt, userMessage);
}

async function adjustPlan(db, planId, feedback) {
  const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(planId);
  if (!plan) return { markdown: '', planData: null, error: '未找到该计划' };
  const runs = db.prepare('SELECT * FROM planned_runs WHERE plan_id = ? ORDER BY date').all(planId);
  const { recentRecords } = buildTrainingContext(db);
  const planSummary = runs.map(r => `日期:${r.date} 距离:${r.distance}km 类型:${r.run_type} 说明:${r.description || ''} 已完成:${r.completed ? '是' : '否'}`).join('\n');
  const recordsSummary = recentRecords.slice(0, 10).map(r => `日期:${r.date} 距离:${r.distance}km 时长:${r.duration_minutes}min 配速:${r.pace} 类型:${r.run_type} 感受:${r.feeling}/5 备注:${r.notes}`).join('\n');
  const systemPrompt = `资深跑步教练。根据反馈调整训练计划。累→降强度加恢复，膝盖→减间歇加慢跑，状态好→加量。输出JSON：{"name":"调整后名称","description":"调整说明","runs":[{"date":"YYYY-MM-DD","distance":数字,"run_type":"easy/tempo/interval/long/recovery/race","description":"说明"}]}`;
  const userMessage = `原始计划：${plan.name} 目标：${plan.goal || '无'} ${plan.start_date}~${plan.end_date}\n${planSummary}\n\n近期训练：\n${recordsSummary}\n\n用户反馈：${feedback}\n\n请调整计划。`;
  const raw = await callAI(db, systemPrompt, userMessage);
  const jsonStr = extractJson(raw);
  if (!jsonStr) return { markdown: raw, planData: null };
  try {
    return { markdown: raw, planData: normalizePlanData(JSON.parse(jsonStr), { start_date: plan.start_date, goal: plan.goal, end_date: plan.end_date }) };
  } catch { return { markdown: raw, planData: null }; }
}

async function askQuestion(db, question) {
  const systemPrompt = `专业跑步教练和运动科学专家。精通跑步技术、训练方法、损伤预防、营养减脂、比赛策略、装备。用中文回答，200字以内。`;
  return await callAI(db, systemPrompt, question);
}

module.exports = { analyzeTraining, generatePlan, analyzeRecord, analyzePlan, adjustPlan, askQuestion };
