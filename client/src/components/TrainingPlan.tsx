import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '../api';
import { showToast } from './Toast';
import { showConfirm } from './ConfirmDialog';

interface Plan {
  id: number;
  name: string;
  description: string;
  goal: string;
  start_date: string;
  end_date: string;
  runs?: Run[];
}

interface Run {
  id: number;
  plan_id: number;
  date: string;
  distance: number;
  run_type: string;
  description: string;
  completed: number;
}

const runTypeOptions = ['easy', 'tempo', 'interval', 'long', 'recovery', 'race'];
const runTypeMap: Record<string, string> = {
  easy: '轻松跑', tempo: '节奏跑', interval: '间歇跑', long: '长距离', recovery: '恢复跑', race: '比赛',
};

export default function TrainingPlan() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: '', description: '', goal: '', start_date: '', end_date: '' });
  const [runForm, setRunForm] = useState({ date: '', distance: '', run_type: 'easy', description: '' });

  // AI analysis
  const [analyzingPlanId, setAnalyzingPlanId] = useState<number | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<{ planId: number; text: string } | null>(null);

  useEffect(() => { loadPlans(); }, []);

  const loadPlans = async () => {
    const data = await api.getPlans();
    setPlans(data);
  };

  const loadPlanDetail = async (id: number) => {
    const data = await api.getPlan(id);
    setPlans(prev => prev.map(p => p.id === id ? data : p));
  };

  const toggleExpand = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      await loadPlanDetail(id);
    }
  };

  const resetForm = () => {
    setForm({ name: '', description: '', goal: '', start_date: '', end_date: '' });
    setEditingPlanId(null);
    setShowForm(false);
  };

  const handleEditPlan = (plan: Plan) => {
    setForm({ name: plan.name, description: plan.description, goal: plan.goal, start_date: plan.start_date, end_date: plan.end_date });
    setEditingPlanId(plan.id);
    setShowForm(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingPlanId) {
      await api.updatePlan(editingPlanId, form);
    } else {
      await api.createPlan(form);
    }
    resetForm();
    loadPlans();
  };

  const handleDeletePlan = async (id: number) => {
    if (!(await showConfirm('确定删除此计划？关联的训练安排也将删除。'))) return;
    await api.deletePlan(id);
    if (expandedId === id) setExpandedId(null);
    if (aiAnalysis?.planId === id) setAiAnalysis(null);
    loadPlans();
    showToast('计划已删除');
  };

  const handleAddRun = async (e: React.FormEvent, planId: number) => {
    e.preventDefault();
    await api.addRun(planId, { ...runForm, distance: parseFloat(runForm.distance) || 0 });
    setRunForm({ date: '', distance: '', run_type: 'easy', description: '' });
    loadPlanDetail(planId);
  };

  const handleToggleRun = async (planId: number, run: Run) => {
    const completed = run.completed ? 0 : 1;
    await api.updateRun(run.id, { ...run, completed });
    if (completed) {
      // Auto-create training record
      await api.createRecord({
        date: run.date, distance: run.distance, duration_minutes: Math.round(run.distance * 6),
        pace: '', heart_rate_avg: 0, run_type: run.run_type, notes: run.description || '', feeling: 3, plan_id: planId,
      });
      showToast('已标记完成并生成训练记录');
    }
    loadPlanDetail(planId);
  };

  const handleDeleteRun = async (planId: number, runId: number) => {
    if (!(await showConfirm('删除这项训练安排？'))) return;
    await api.deleteRun(runId);
    loadPlanDetail(planId);
    showToast('训练安排已删除');
  };

  const handleAnalyzePlan = async (planId: number) => {
    setAnalyzingPlanId(planId);
    setAiAnalysis(null);
    try {
      const { result } = await api.analyzePlan(planId);
      setAiAnalysis({ planId, text: result });
    } catch (e: any) {
      setAiAnalysis({ planId, text: 'AI 分析失败：' + e.message });
    }
    setAnalyzingPlanId(null);
  };

  // AI Adjust Plan
  const [adjustPlanId, setAdjustPlanId] = useState<number | null>(null);
  const [adjustFeedback, setAdjustFeedback] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustedData, setAdjustedData] = useState<any>(null);

  const handleOpenAdjust = (planId: number) => {
    setAdjustPlanId(planId);
    setAdjustFeedback('');
    setAdjustedData(null);
  };

  const handleAdjustPlan = async () => {
    if (!adjustPlanId || !adjustFeedback.trim()) return;
    setAdjusting(true);
    try {
      const data = await api.adjustPlan(adjustPlanId, adjustFeedback);
      setAdjustedData(data);
    } catch (e: any) {
      setAiAnalysis({ planId: adjustPlanId, text: '调整失败：' + e.message });
      setAdjustPlanId(null);
    }
    setAdjusting(false);
  };

  const handleImportAdjusted = async () => {
    if (!adjustedData?.planData?.runs?.length) return;
    try {
      await api.importPlan({
        name: adjustedData.planData.name,
        description: adjustedData.planData.description || '',
        goal: adjustedData.planData.goal || '',
        start_date: adjustedData.planData.start_date,
        end_date: adjustedData.planData.end_date,
        runs: adjustedData.planData.runs,
      });
      alert('调整后的计划已导入！');
      setAdjustPlanId(null);
      setAdjustedData(null);
      loadPlans();
    } catch (e: any) {
      setAiAnalysis({ planId: adjustPlanId!, text: '导入失败：' + e.message });
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">📋 训练计划</h1>
        <button
          onClick={() => { resetForm(); setShowForm(!showForm); }}
          className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700"
        >
          + 新建计划
        </button>
      </div>

      {/* AI Analysis Result */}
      {aiAnalysis && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-semibold text-blue-800 text-sm">
              🤖 AI 计划分析 — {plans.find(p => p.id === aiAnalysis.planId)?.name || '#' + aiAnalysis.planId}
            </h3>
            <button onClick={() => setAiAnalysis(null)} className="text-blue-500 text-xs">关闭</button>
          </div>
          <div className="text-sm text-blue-900 prose prose-sm max-w-none">
            <ReactMarkdown>{aiAnalysis.text}</ReactMarkdown>
          </div>
        </div>
      )}

      {/* AI Adjust Dialog */}
      {adjustPlanId && (
        <div className="bg-white rounded-xl shadow-lg p-5 mb-6 border-2 border-indigo-200">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold text-indigo-800">
              🔧 AI 调整计划 — {plans.find(p => p.id === adjustPlanId)?.name}
            </h3>
            <button onClick={() => { setAdjustPlanId(null); setAdjustedData(null); }} className="text-gray-400 hover:text-gray-600 text-sm">✕ 关闭</button>
          </div>

          {!adjustedData ? (
            <>
              <p className="text-sm text-gray-500 mb-3">
                描述你的感受和需求，AI 会据此调整计划。<br/>
                例如：「连续几天太累了，降低强度」「膝盖不舒服，减少间歇跑」「状态很好，加大训练量」
              </p>
              <textarea
                className="w-full border rounded-lg p-3 text-sm mb-3"
                rows={3}
                placeholder="描述你最近的感受..."
                value={adjustFeedback}
                onChange={e => setAdjustFeedback(e.target.value)}
              />
              <button
                onClick={handleAdjustPlan}
                disabled={adjusting || !adjustFeedback.trim()}
                className="bg-indigo-600 text-white px-4 py-2 rounded text-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {adjusting ? 'AI 调整中...' : '开始调整'}
              </button>
            </>
          ) : (
            <>
              {adjustedData.planData ? (
                <div className="space-y-3">
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
                    ✅ AI 已生成调整方案：<strong>{adjustedData.planData.name}</strong>，
                    共 {adjustedData.planData.runs?.length || 0} 次训练
                  </div>
                  <div className="text-sm text-gray-600 prose prose-sm max-h-40 overflow-y-auto">
                    <ReactMarkdown>{adjustedData.markdown?.slice(0, 600) || ''}</ReactMarkdown>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleImportAdjusted} className="bg-green-600 text-white px-4 py-1.5 rounded text-sm hover:bg-green-700">
                      📥 导入调整方案
                    </button>
                    <button onClick={() => setAdjustedData(null)} className="text-gray-500 text-sm">重新调整</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-sm text-gray-600 prose prose-sm max-h-40 overflow-y-auto">
                    <ReactMarkdown>{adjustedData.markdown || '调整完成'}</ReactMarkdown>
                  </div>
                  <button onClick={() => setAdjustedData(null)} className="text-gray-500 text-sm">重新调整</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Plan Form Modal */}
      {showForm && (
        <form onSubmit={handleSavePlan} className="bg-white rounded-lg shadow p-4 mb-6 grid gap-3">
          <h3 className="font-semibold text-sm">{editingPlanId ? '编辑计划' : '新建计划'}</h3>
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">计划名称</label>
              <input className="w-full" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标</label>
              <input className="w-full" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="如：完成半马、5km进20分" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">开始日期</label>
              <input type="date" className="w-full" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">结束日期</label>
              <input type="date" className="w-full" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">描述</label>
            <textarea className="w-full" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 text-white px-4 py-1.5 rounded text-sm">{editingPlanId ? '保存修改' : '创建'}</button>
            <button type="button" onClick={resetForm} className="text-gray-500 text-sm">取消</button>
          </div>
        </form>
      )}

      {/* Plans Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {plans.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <p className="text-lg mb-2">📋</p>
            <p>还没有训练计划，可以从 AI 教练生成并一键导入</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b bg-gray-50">
                  <th className="py-2.5 px-3 font-normal w-8"></th>
                  <th className="py-2.5 px-3 font-normal">计划名称</th>
                  <th className="py-2.5 px-3 font-normal">目标</th>
                  <th className="py-2.5 px-3 font-normal">日期范围</th>
                  <th className="py-2.5 px-3 font-normal">进度</th>
                  <th className="py-2.5 px-3 font-normal">操作</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => {
                  const totalRuns = plan.runs?.length || 0;
                  const completedRuns = plan.runs?.filter(r => r.completed).length || 0;
                  return (
                    <>
                      <tr key={plan.id} className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => toggleExpand(plan.id)}>
                        <td className="py-2.5 px-3 text-gray-400">
                          {expandedId === plan.id ? '▼' : '▶'}
                        </td>
                        <td className="py-2.5 px-3 font-medium">{plan.name}</td>
                        <td className="py-2.5 px-3 text-gray-500">{plan.goal || '-'}</td>
                        <td className="py-2.5 px-3 text-gray-500 text-xs">{plan.start_date} ~ {plan.end_date}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-24 bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-blue-600 h-2 rounded-full transition-all"
                                style={{ width: `${totalRuns > 0 ? (completedRuns / totalRuns) * 100 : 0}%` }}
                              />
                            </div>
                            <span className="text-xs text-gray-500">{completedRuns}/{totalRuns}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleAnalyzePlan(plan.id)}
                              disabled={analyzingPlanId === plan.id}
                              className="text-purple-600 hover:text-purple-800 text-xs"
                            >
                              {analyzingPlanId === plan.id ? '分析中' : 'AI分析'}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleOpenAdjust(plan.id); }}
                              className="text-indigo-600 hover:text-indigo-800 text-xs"
                            >
                              AI调整
                            </button>
                            <button
                              onClick={() => api.exportPlan(plan.id, 'word')}
                              className="text-gray-500 hover:text-gray-700 text-xs"
                              title="导出为Word文档"
                            >导出</button>
                            <button onClick={() => handleEditPlan(plan)} className="text-blue-600 hover:text-blue-800 text-xs">编辑</button>
                            <button onClick={() => handleDeletePlan(plan.id)} className="text-red-400 hover:text-red-600 text-xs">删除</button>
                          </div>
                        </td>
                      </tr>
                      {/* Expanded runs */}
                      {expandedId === plan.id && (
                        <tr key={`exp-${plan.id}`}>
                          <td colSpan={6} className="bg-gray-50 p-0">
                            <div className="p-4">
                              {plan.description && (
                                <p className="text-sm text-gray-500 mb-3">{plan.description}</p>
                              )}

                              {/* Add Run Form */}
                              <form onSubmit={(e) => handleAddRun(e, plan.id)} className="flex gap-2 mb-3 flex-wrap items-end">
                                <div>
                                  <label className="block text-xs text-gray-400 mb-0.5">日期</label>
                                  <input type="date" className="w-32" value={runForm.date} onChange={(e) => setRunForm({ ...runForm, date: e.target.value })} required />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-400 mb-0.5">距离(km)</label>
                                  <input type="number" className="w-20" step="0.1" value={runForm.distance} onChange={(e) => setRunForm({ ...runForm, distance: e.target.value })} />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-400 mb-0.5">类型</label>
                                  <select className="w-24" value={runForm.run_type} onChange={(e) => setRunForm({ ...runForm, run_type: e.target.value })}>
                                    {runTypeOptions.map((t) => <option key={t} value={t}>{runTypeMap[t]}</option>)}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-400 mb-0.5">说明</label>
                                  <input className="w-40" value={runForm.description} onChange={(e) => setRunForm({ ...runForm, description: e.target.value })} />
                                </div>
                                <button type="submit" className="bg-blue-600 text-white px-3 py-1.5 rounded text-sm h-8">添加</button>
                              </form>

                              {/* Runs table */}
                              {!plan.runs?.length ? (
                                <p className="text-gray-400 text-xs">还没有添加训练安排</p>
                              ) : (
                                <table className="w-full text-xs">
                                  <thead>
                                    <tr className="text-left text-gray-400 border-b">
                                      <th className="py-1.5 w-8"></th>
                                      <th className="py-1.5">日期</th>
                                      <th className="py-1.5">距离</th>
                                      <th className="py-1.5">类型</th>
                                      <th className="py-1.5">说明</th>
                                      <th className="py-1.5 w-12"></th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {[...plan.runs]
                                      .sort((a, b) => a.date.localeCompare(b.date))
                                      .map((run) => (
                                        <tr key={run.id} className={`border-b last:border-0 ${run.completed ? 'bg-green-50 text-gray-400' : ''}`}>
                                          <td className="py-1.5">
                                            <input
                                              type="checkbox"
                                              checked={!!run.completed}
                                              onChange={() => handleToggleRun(plan.id, run)}
                                              className="w-3.5 h-3.5"
                                            />
                                          </td>
                                          <td className={`py-1.5 ${run.completed ? 'line-through' : ''}`}>{run.date}</td>
                                          <td className="py-1.5">{run.distance}km</td>
                                          <td className="py-1.5">
                                            <span className="bg-gray-100 rounded px-1.5 py-0.5">{runTypeMap[run.run_type] || run.run_type}</span>
                                          </td>
                                          <td className="py-1.5 text-gray-500">{run.description}</td>
                                          <td className="py-1.5">
                                            <button onClick={() => handleDeleteRun(plan.id, run.id)} className="text-red-400 hover:text-red-600">✕</button>
                                          </td>
                                        </tr>
                                      ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
