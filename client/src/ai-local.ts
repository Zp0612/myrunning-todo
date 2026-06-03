import { getSettings } from './data';

const providers: Record<string, { endpoint: string; model: string }> = {
  deepseek:    { endpoint: 'https://api.deepseek.com/v1/chat/completions',       model: 'deepseek-chat' },
  qwen:        { endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', model: 'qwen-plus' },
  zhipu:       { endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', model: 'glm-4' },
  moonshot:    { endpoint: 'https://api.moonshot.cn/v1/chat/completions',         model: 'moonshot-v1-8k' },
  openai:      { endpoint: 'https://api.openai.com/v1/chat/completions',          model: 'gpt-4o-mini' },
};

async function getAIKey(): Promise<{ providerId: string; apiKey: string }> {
  const settings = await getSettings();
  const providerId = settings.ai_provider || 'deepseek';
  const apiKey = settings[`${providerId}_api_key`] || '';
  return { providerId, apiKey };
}

function extractJson(text: string): string | null {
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

function normalizePlanData(pd: any, overrides: any) {
  pd.runs = (pd.runs || []).filter((r: any) => r.date).map((r: any) => ({
    date: String(r.date).trim(),
    distance: Number(r.distance) || 0,
    run_type: String(r.run_type || 'easy').trim(),
    description: String(r.description || '').trim(),
  }));
  pd.runs.sort((a: any, b: any) => a.date.localeCompare(b.date));
  pd.name = pd.name || overrides.name || '未命名';
  pd.description = pd.description || '';
  pd.goal = overrides.goal || '';
  pd.start_date = overrides.start_date || '';
  pd.end_date = pd.runs.length > 0 ? pd.runs[pd.runs.length - 1].date : overrides.start_date;
  return pd;
}

async function chat(systemPrompt: string, userMessage: string): Promise<string> {
  const { providerId, apiKey } = await getAIKey();
  if (!apiKey) return '未配置 API Key。';
  const provider = providers[providerId] || providers.deepseek;
  const res = await fetch(provider.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({ model: provider.model, max_tokens: 2048, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMessage }] }),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('API Key 无效');
    if (res.status === 402) throw new Error('余额不足');
    if (res.status === 429) throw new Error('请求频率过高');
    throw new Error(`API 错误 (${res.status})`);
  }
  const data = await res.json();
  return data.choices[0].message.content;
}

export async function callAI(type: string, input: any): Promise<any> {
  switch (type) {
    case 'analyze': {
      const system = '你是一位专业的跑步教练。分析跑步数据给出改进建议。用中文，300字以内。';
      return await chat(system, `请分析我最近的跑步训练数据，给出改进建议：\n\n${input}`);
    }
    case 'generatePlan': {
      const { goal, daysPerWeek, currentLevel, startDate, weeks } = input;
      const system = '你是一位专业的跑步教练。输出严格JSON：{"name":"计划名称","description":"计划描述","runs":[{"date":"YYYY-MM-DD","distance":数字,"run_type":"easy/tempo/interval/long/recovery/race","description":"说明"}]}';
      const user = `生成跑步计划：目标：${goal} 每周${daysPerWeek}天 水平：${currentLevel || '未指定'} 开始：${startDate} ${weeks}周。严格输出JSON。`;
      const raw = await chat(system, user);
      const jsonStr = extractJson(raw);
      if (!jsonStr) return { markdown: raw, planData: null };
      try {
        return { markdown: raw, planData: normalizePlanData(JSON.parse(jsonStr), { start_date: startDate, goal }) };
      } catch { return { markdown: raw, planData: null }; }
    }
    case 'adjustPlan': {
      const { plan, feedback, recentRecords } = input;
      const runs = plan.runs?.map((r: any) =>
        `日期:${r.date} 距离:${r.distance}km 类型:${r.run_type} 说明:${r.description||''} 完成:${r.completed?'是':'否'}`
      ).join('\n') || '';
      const records = recentRecords.map((r: any) =>
        `日期:${r.date} 距离:${r.distance}km 时长:${r.duration_minutes}min 配速:${r.pace} 类型:${r.run_type} 感受:${r.feeling}/5`
      ).join('\n');
      const system = '资深跑步教练。根据反馈调整计划。输出JSON：{"name":"调整后名称","description":"调整说明","runs":[{"date":"YYYY-MM-DD","distance":数字,"run_type":"easy/tempo/interval/long/recovery/race","description":"说明"}]}';
      const user = `原始计划：${plan.name} ${plan.start_date}~${plan.end_date}\n${runs}\n\n近期训练：\n${records}\n\n反馈：${feedback}\n\n调整计划。`;
      const raw = await chat(system, user);
      const jsonStr = extractJson(raw);
      if (!jsonStr) return { markdown: raw, planData: null };
      try { return { markdown: raw, planData: normalizePlanData(JSON.parse(jsonStr), { start_date: plan.start_date, goal: plan.goal, name: `调整-${plan.name}` }) }; }
      catch { return { markdown: raw, planData: null }; }
    }
    case 'analyzePlan': {
      const system = '资深跑步教练。评估训练计划的合理性。用中文，200字以内。';
      return await chat(system, `评估计划：\n名称：${input.name}\n目标：${input.goal}\n日期：${input.start_date} ~ ${input.end_date}\n${input.runs}\n\n请从训练量递增、强度搭配、恢复安排等方面评价。`);
    }
    case 'analyzeRecord': {
      const system = '跑步教练。对单次训练给出简短评价。用中文，100字以内。';
      return await chat(system, `分析：距离${input.distance}km，时长${input.duration_minutes}min，配速${input.pace}，心率${input.heart_rate_avg}，类型${input.run_type}，感受${input.feeling}/5。`);
    }
    case 'ask': {
      const system = '专业跑步教练和运动科学专家。精通跑步技术、训练方法、损伤预防、营养减脂、比赛策略、装备。用中文回答，200字以内。';
      return await chat(system, input);
    }
    default: return '';
  }
}
