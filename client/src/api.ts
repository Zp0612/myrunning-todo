import { initDatabase } from './db-local';
import * as data from './data';
import { callAI } from './ai-local';

let dbReady: Promise<void> | null = null;

function ensureDb() {
  if (!dbReady) dbReady = initDatabase().then(() => {});
  return dbReady;
}

export const api = {
  // Init
  init: () => ensureDb(),

  // Dashboard
  getDashboard: () => ensureDb().then(() => data.getDashboard()),

  // Training Plans
  getPlans: () => ensureDb().then(() => data.getPlans()),
  getPlan: (id: number) => ensureDb().then(() => data.getPlan(id)),
  createPlan: (d: any) => ensureDb().then(() => data.createPlan(d)),
  updatePlan: (id: number, d: any) => ensureDb().then(() => data.updatePlan(id, d)),
  deletePlan: (id: number) => ensureDb().then(() => data.deletePlan(id)),
  importPlan: (d: any) => ensureDb().then(() => data.importPlan(d)),

  // Planned Runs
  addRun: (planId: number, d: any) => ensureDb().then(() => data.addRun(planId, d)),
  updateRun: (id: number, d: any) => ensureDb().then(() => data.updateRun(id, d)),
  deleteRun: (id: number) => ensureDb().then(() => data.deleteRun(id)),

  // Training Records
  getRecords: () => ensureDb().then(() => data.getRecords()),
  createRecord: (d: any) => ensureDb().then(() => data.createRecord(d)),
  updateRecord: (id: number, d: any) => ensureDb().then(() => data.updateRecord(id, d)),
  deleteRecord: (id: number) => ensureDb().then(() => data.deleteRecord(id)),
  importRecords: (records: any[]) => ensureDb().then(async () => {
    let imported = 0;
    for (const r of records) {
      if (r.date && parseFloat(r.distance) > 0 && parseInt(r.duration_minutes || r.duration) > 0) {
        await data.createRecord({
          date: String(r.date).trim(), distance: parseFloat(r.distance),
          duration_minutes: parseInt(r.duration_minutes || r.duration),
          pace: String(r.pace || ''), heart_rate_avg: parseInt(r.heart_rate_avg || r.heart_rate || 0),
          run_type: r.run_type || r.type || 'easy', notes: r.notes || r.note || r.comment || '', feeling: parseInt(r.feeling || 3),
        });
        imported++;
      }
    }
    return { imported, total: records.length };
  }),

  // Export - client-side implementations
  exportPlan: (id: number, format = 'word') => ensureDb().then(async () => {
    const plan = await data.getPlan(id);
    if (!plan) return;
    const runs = plan.runs || [];
    if (format === 'csv') {
      let csv = '﻿日期,距离(km),类型,说明,完成\n';
      runs.forEach((r: any) => csv += `${r.date},${r.distance},${r.run_type},"${r.description||''}",${r.completed?'是':'否'}\n`);
      downloadFile(csv, `${plan.name}.csv`, 'text/csv;charset=utf-8');
    } else {
      let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><style>table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:6px 10px}th{background:#3b82f6;color:#fff}</style></head><body><h2>${plan.name}</h2><p>${plan.goal||''} | ${plan.start_date}~${plan.end_date}</p><table><tr><th>日期</th><th>距离(km)</th><th>类型</th><th>说明</th><th>完成</th></tr>`;
      runs.forEach((r: any) => html += `<tr><td>${r.date}</td><td>${r.distance}</td><td>${r.run_type}</td><td>${r.description||''}</td><td>${r.completed?'✓':''}</td></tr>`);
      html += '</table></body></html>';
      downloadFile(html, `${plan.name}.doc`, 'application/msword;charset=utf-8');
    }
  }),
  exportRecords: (format = 'csv') => ensureDb().then(async () => {
    const records = await data.getRecords(9999, 0);
    if (format === 'csv') {
      let csv = '﻿日期,距离(km),时长(分钟),配速,心率,类型,备注,体感\n';
      records.forEach((r: any) => csv += `${r.date},${r.distance},${r.duration_minutes},${r.pace||''},${r.heart_rate_avg||''},${r.run_type},"${r.notes||''}",${r.feeling}\n`);
      downloadFile(csv, `训练记录_${new Date().toISOString().slice(0,10)}.csv`, 'text/csv;charset=utf-8');
    } else {
      let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><style>table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:6px 10px}th{background:#3b82f6;color:#fff}</style></head><body><h2>训练记录</h2><table><tr><th>日期</th><th>距离(km)</th><th>时长(min)</th><th>配速</th><th>心率</th><th>类型</th><th>备注</th></tr>`;
      records.forEach((r: any) => html += `<tr><td>${r.date}</td><td>${r.distance}</td><td>${r.duration_minutes}</td><td>${r.pace||''}</td><td>${r.heart_rate_avg||''}</td><td>${r.run_type}</td><td>${r.notes||''}</td></tr>`);
      html += '</table></body></html>';
      downloadFile(html, `训练记录_${new Date().toISOString().slice(0,10)}.doc`, 'application/msword;charset=utf-8');
    }
  }),

  // AI
  analyzeTraining: () => ensureDb().then(async () => {
    const db = await data.getDb();
    const records = db.prepare('SELECT * FROM training_records ORDER BY date DESC LIMIT 30').all();
    if (records.length === 0) return { result: '还没有训练记录，开始跑步后我就可以帮你分析了！' };
    const summary = records.map((r: any) =>
      `日期:${r.date} 距离:${r.distance}km 时长:${r.duration_minutes}min 配速:${r.pace} 心率:${r.heart_rate_avg} 类型:${r.run_type} 感受:${r.feeling}/5 备注:${r.notes}`
    ).join('\n');
    return { result: await callAI('analyze', summary) };
  }),

  generatePlan: (form: any) => ensureDb().then(async () => {
    const planData = await callAI('generatePlan', form);
    // Save to history
    if (planData.planData) {
      await data.savePlan({
        name: planData.planData.name, goal: form.goal, start_date: form.startDate, end_date: planData.planData.end_date,
        plan_data: planData.planData,
      });
    }
    return planData;
  }),

  adjustPlan: (id: number, feedback: string) => ensureDb().then(async () => {
    const plan = await data.getPlan(id);
    if (!plan) return { error: '未找到计划' };
    const recentRecords = await data.getRecords(10);
    return await callAI('adjustPlan', { plan, feedback, recentRecords });
  }),

  analyzePlan: (id: number) => ensureDb().then(async () => {
    const plan = await data.getPlan(id);
    if (!plan) return { result: '未找到计划' };
    const runs = plan.runs?.map((r: any) =>
      `日期:${r.date} 距离:${r.distance}km 类型:${r.run_type} 说明:${r.description || '无'}`
    ).join('\n') || '';
    return { result: await callAI('analyzePlan', { name: plan.name, goal: plan.goal, start_date: plan.start_date, end_date: plan.end_date, runs }) };
  }),

  analyzeRecord: (id: number) => ensureDb().then(async () => {
    const records = await data.getRecords();
    const r = records.find((x: any) => x.id === id);
    if (!r) return { result: '未找到记录' };
    return { result: await callAI('analyzeRecord', r) };
  }),

  askQuestion: (question: string) => ensureDb().then(() => callAI('ask', question).then((result: string) => ({ result }))),

  // Settings
  getSettings: () => ensureDb().then(() => data.getSettings()),
  saveSetting: (key: string, value: string) => ensureDb().then(() => data.saveSetting(key, value)),

  // Providers
  getProviders: () => Promise.resolve([
    { id: 'deepseek', name: 'DeepSeek', keyHint: 'sk-xxxxxxxx', keyUrl: 'https://platform.deepseek.com/api_keys' },
    { id: 'qwen', name: '通义千问 (Qwen)', keyHint: 'sk-xxxxxxxx', keyUrl: 'https://bailian.console.aliyun.com/' },
    { id: 'zhipu', name: '智谱 GLM', keyHint: 'xxxxxxxx.xxxxxxxx', keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys' },
    { id: 'moonshot', name: 'Moonshot (Kimi)', keyHint: 'sk-xxxxxxxx', keyUrl: 'https://platform.moonshot.cn/console/api-keys' },
    { id: 'openai', name: 'OpenAI', keyHint: 'sk-xxxxxxxx', keyUrl: 'https://platform.openai.com/api-keys' },
  ]),

  // Milestones
  getMilestones: () => ensureDb().then(() => data.getMilestones()),
  createMilestone: (d: any) => ensureDb().then(() => data.createMilestone(d)),
  updateMilestone: (id: number, d: any) => ensureDb().then(() => data.updateMilestone(id, d)),
  deleteMilestone: (id: number) => ensureDb().then(() => data.deleteMilestone(id)),

  // Templates
  getTemplates: () => ensureDb().then(() => data.getTemplates()),
  createTemplate: (d: any) => ensureDb().then(() => data.createTemplate(d)),
  deleteTemplate: (id: number) => ensureDb().then(() => data.deleteTemplate(id)),

  // Weekly Report
  getWeeklyReport: () => ensureDb().then(() => data.getWeeklyReport()),

  // Saved Plans
  getSavedPlans: () => ensureDb().then(() => data.getSavedPlans()),
  deleteSavedPlan: (id: number) => ensureDb().then(() => data.deleteSavedPlan(id)),
};

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob(['﻿' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
