import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '../api';

interface PlanRun {
  date: string;
  distance: number;
  run_type: string;
  description: string;
}

interface PlanData {
  name: string;
  description: string;
  goal: string;
  start_date: string;
  end_date: string;
  runs: PlanRun[];
}

interface SavedPlan {
  id: number;
  name: string;
  goal: string;
  start_date: string;
  end_date: string;
  plan_data: PlanData;
  created_at: string;
}

const runTypeOptions = ['easy', 'tempo', 'interval', 'long', 'recovery', 'race'];
const runTypeMap: Record<string, string> = {
  easy: '轻松跑', tempo: '节奏跑', interval: '间歇跑', long: '长距离', recovery: '恢复跑', race: '比赛',
};

export default function AIAnalysis() {
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'preview' | 'table'>('table');
  const [mode, setMode] = useState<'empty' | 'analysis' | 'plan'>('empty');

  // API Key & Provider
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [keyLoading, setKeyLoading] = useState(false);
  const [provider, setProvider] = useState('deepseek');
  const [providers, setProviders] = useState<any[]>([]);

  useEffect(() => {
    api.getProviders().then(setProviders).catch(() => {});
    api.getSettings().then((s: any) => {
      if (s.ai_provider) setProvider(s.ai_provider);
      const pid = s.ai_provider || 'deepseek';
      if (s[`${pid}_api_key`]) { setApiKey(s[`${pid}_api_key`]); setKeySaved(true); }
    });
  }, []);

  const currentProvider = providers.find(p => p.id === provider);

  const handleSaveKey = async () => {
    setKeyLoading(true);
    try {
      await api.saveSetting('ai_provider', provider);
      await api.saveSetting(`${provider}_api_key`, apiKey.trim());
      setKeySaved(true);
      setTimeout(() => setKeySaved(false), 2000);
    } catch { setError('保存失败'); }
    setKeyLoading(false);
  };

  const handleProviderChange = async (pid: string) => {
    setProvider(pid);
    try {
      const s = await api.getSettings();
      setApiKey(s[`${pid}_api_key`] || '');
      setKeySaved(!!s[`${pid}_api_key`]);
    } catch {}
  };
  const [planForm, setPlanForm] = useState({
    goal: '',
    daysPerWeek: '4',
    currentLevel: '',
    startDate: new Date().toISOString().slice(0, 10),
    weeks: '8',
  });

  // Parsed plan data for preview/edit
  const [planData, setPlanData] = useState<PlanData | null>(null);
  const [importing, setImporting] = useState(false);
  const [importDone, setImportDone] = useState(false);

  // Saved plans history
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => { loadSavedPlans(); }, []);

  const loadSavedPlans = async () => {
    try { const data = await api.getSavedPlans(); setSavedPlans(data); } catch { /* ignore */ }
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setError('');
    setResult('');
    setPlanData(null);
    setMode('empty');
    try {
      const { result } = await api.analyzeTraining();
      setResult(result);
      setMode('analysis');
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  };

  // Load a saved plan into the editor
  const loadPlanFromHistory = (saved: SavedPlan) => {
    const pd: PlanData = {
      name: saved.name,
      description: saved.plan_data?.description || '',
      goal: saved.goal || '',
      start_date: saved.start_date,
      end_date: saved.end_date,
      runs: (saved.plan_data?.runs || []).map((r: any) => ({
        date: r.date || '',
        distance: Number(r.distance) || 0,
        run_type: r.run_type || 'easy',
        description: r.description || '',
      })),
    };
    setPlanData(pd);
    setResult(`# ${pd.name}\n\n${pd.description}`);
    setMode('plan');
    setTab('table');
    setImportDone(false);
    setTimeout(() => {
      document.getElementById('plan-preview')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleDeleteSaved = async (id: number) => {
    if (!confirm('确定删除此历史记录？')) return;
    await api.deleteSavedPlan(id);
    loadSavedPlans();
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult('');
    setPlanData(null);
    setMode('empty');
    setImportDone(false);
    try {
      const data = await api.generatePlan(planForm);

      // Extract planData and markdown from response (supports both formats)
      let pd = data.planData;
      let md = data.markdown;
      if (!pd && data.result) {
        pd = data.result.planData;
        md = md || data.result.markdown;
      }

      if (pd && pd.runs && pd.runs.length > 0) {
        setPlanData(pd);
        setResult(md || '');
        setMode('plan');
        setTab('table');
        loadSavedPlans();
      } else if (md) {
        setResult(md);
        setMode('analysis');
      } else {
        setResult(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
        setMode('analysis');
      }
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  };

  const updateRun = (index: number, field: keyof PlanRun, value: any) => {
    if (!planData) return;
    const runs = [...planData.runs];
    runs[index] = { ...runs[index], [field]: field === 'distance' ? parseFloat(value) || 0 : value };
    setPlanData({ ...planData, runs });
  };

  const removeRun = (index: number) => {
    if (!planData) return;
    const runs = planData.runs.filter((_, i) => i !== index);
    setPlanData({ ...planData, runs });
  };

  const addRun = () => {
    if (!planData) return;
    const lastRun = planData.runs[planData.runs.length - 1];
    setPlanData({
      ...planData,
      runs: [...planData.runs, {
        date: lastRun?.date || planData.start_date,
        distance: 5,
        run_type: 'easy',
        description: '',
      }],
    });
  };

  const handleImport = async () => {
    if (!planData || !planData.runs?.length) return;
    setImporting(true);
    try {
      await api.importPlan({
        name: planData.name,
        description: planData.description || '',
        goal: planData.goal || '',
        start_date: planData.start_date,
        end_date: planData.end_date,
        runs: planData.runs,
      });
      setImportDone(true);
    } catch (e: any) {
      setError(e.message);
    }
    setImporting(false);
  };

  const totalDist = planData ? planData.runs.reduce((s, r) => s + (r.distance || 0), 0).toFixed(1) : '0';

  // Q&A
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaResult, setQaResult] = useState<{ question: string; answer: string } | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  const handleAsk = async (q: string) => {
    if (!q.trim() || qaLoading) return;
    setQaLoading(true);
    setQaResult(null);
    try {
      const { result } = await api.askQuestion(q.trim());
      setQaResult({ question: q.trim(), answer: result });
      setQaQuestion('');
    } catch (e: any) {
      setQaResult({ question: q.trim(), answer: '提问失败：' + e.message });
    }
    setQaLoading(false);
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">🤖 AI 教练</h1>

      {/* API Key Settings */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow dark:shadow-gray-900/30 p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm dark:text-gray-200">🔑 API Key 设置</h2>
          {keySaved && <span className="text-xs text-green-600 bg-green-50 dark:bg-green-900 dark:text-green-300 px-2 py-0.5 rounded">已保存</span>}
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">AI 提供商</label>
            <select value={provider} onChange={e => handleProviderChange(e.target.value)} className="w-full dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600">
              {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          {currentProvider && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              在 <a href={currentProvider.keyUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">{currentProvider.name} 控制台</a> 获取 API Key
            </p>
          )}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input type={showKey ? 'text' : 'password'} className="w-full pr-16 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600" placeholder={currentProvider?.keyHint || '输入 API Key'} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600" onClick={() => setShowKey(!showKey)}>{showKey ? '隐藏' : '显示'}</button>
            </div>
            <button onClick={handleSaveKey} disabled={keyLoading || !apiKey.trim()} className="bg-blue-600 text-white px-4 py-1.5 rounded text-sm hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap">{keyLoading ? '保存中' : '保存'}</button>
          </div>
        </div>
      </div>

      {/* History */}
      {savedPlans.length > 0 && (
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <button onClick={() => setShowHistory(!showHistory)} className="flex items-center justify-between w-full text-left">
            <h2 className="font-semibold text-sm">📚 生成历史 ({savedPlans.length})</h2>
            <span className="text-xs text-gray-400">{showHistory ? '收起' : '展开'}</span>
          </button>
          {showHistory && (
            <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
              {savedPlans.map((sp) => (
                <div key={sp.id} className="flex items-center justify-between border rounded p-2 text-sm hover:bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{sp.name}</div>
                    <div className="text-xs text-gray-400">
                      {sp.goal && <span>目标：{sp.goal} · </span>}
                      {sp.plan_data?.runs?.length || 0} 次训练 · {sp.created_at?.slice(0, 16)}
                    </div>
                  </div>
                  <div className="flex gap-1 ml-2">
                    <button onClick={() => loadPlanFromHistory(sp)} className="text-blue-600 hover:text-blue-800 text-xs px-2 py-1">查看</button>
                    <button onClick={async () => {
                      if (!sp.plan_data?.runs?.length) return;
                      try {
                        await api.importPlan({ name: sp.name, description: sp.plan_data.description || '', goal: sp.goal || '', start_date: sp.start_date, end_date: sp.end_date, runs: sp.plan_data.runs });
                        alert('已导入到训练计划！');
                      } catch (e: any) { setError(e.message); }
                    }} className="text-green-600 hover:text-green-800 text-xs px-2 py-1">导入</button>
                    <button onClick={() => handleDeleteSaved(sp.id)} className="text-red-400 hover:text-red-600 text-xs px-2 py-1">删除</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* Analyze Training */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-3">📊 训练分析</h2>
          <p className="text-sm text-gray-500 mb-4">基于你最近的跑步数据，AI 教练会分析你的训练状态并给出改进建议。</p>
          <button onClick={handleAnalyze} disabled={loading} className="bg-blue-600 text-white px-6 py-2 rounded text-sm hover:bg-blue-700 disabled:opacity-50">{loading ? '分析中...' : '开始分析'}</button>
        </div>

        {/* Generate Plan */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="font-semibold mb-3">📝 生成训练计划</h2>
          <form onSubmit={handleGeneratePlan} className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标</label>
              <input className="w-full" placeholder="如：完成半程马拉松、5km跑进25分钟" value={planForm.goal} onChange={(e) => setPlanForm({ ...planForm, goal: e.target.value })} required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">当前水平</label>
              <input className="w-full" placeholder="如：能跑5km配速6分、坚持跑步3个月..." value={planForm.currentLevel} onChange={(e) => setPlanForm({ ...planForm, currentLevel: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">每周训练天数</label>
                <select className="w-full" value={planForm.daysPerWeek} onChange={(e) => setPlanForm({ ...planForm, daysPerWeek: e.target.value })}>
                  {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} 天</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">开始日期</label>
                <input type="date" className="w-full" value={planForm.startDate} onChange={(e) => setPlanForm({ ...planForm, startDate: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">训练周数</label>
                <select className="w-full" value={planForm.weeks} onChange={(e) => setPlanForm({ ...planForm, weeks: e.target.value })}>
                  {[4, 6, 8, 10, 12, 16].map(n => <option key={n} value={n}>{n} 周</option>)}
                </select>
              </div>
            </div>
            <button type="submit" disabled={loading} className="bg-green-600 text-white px-6 py-2 rounded text-sm hover:bg-green-700 disabled:opacity-50">{loading ? '生成中...' : '生成计划'}</button>
          </form>
        </div>
      </div>

      {/* ====== PLAN TABLE VIEW ====== */}
      {mode === 'plan' && planData && planData.runs && planData.runs.length > 0 && (
        <div id="plan-preview" className="mt-6 bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden">
          {/* Header */}
          <div className="p-3 sm:p-4 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 border-b dark:border-gray-700">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xl">📋</span>
              <input
                className="font-semibold text-base sm:text-lg bg-transparent border-0 border-b-2 border-blue-300 focus:border-blue-500 outline-none px-1 flex-1 min-w-0 dark:text-gray-100"
                value={planData.name || ''}
                onChange={(e) => setPlanData({ ...planData, name: e.target.value })}
              />
              <span className="text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 px-2 py-0.5 rounded-full whitespace-nowrap font-medium">
                {planData.runs.length} 次 · {totalDist} km
              </span>
            </div>
            <input
              className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 w-full bg-transparent border-0 border-b border-gray-200 dark:border-gray-600 focus:border-blue-300 outline-none px-1"
              value={planData.description || ''}
              onChange={(e) => setPlanData({ ...planData, description: e.target.value })}
              placeholder="计划描述（可编辑）..."
            />
          </div>

          {/* Table View - soft card design */}
          <div className="divide-y divide-gray-100 dark:divide-gray-700">
            {[...planData.runs]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((run, i) => (
                <div key={i} className="flex items-center gap-2 px-3 sm:px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-750 group transition-colors">
                  <span className="text-gray-300 dark:text-gray-600 text-xs font-mono w-5 text-right">{i + 1}</span>
                  <input type="date" className="border-0 bg-transparent text-xs sm:text-sm w-28 sm:w-32 outline-none focus:bg-blue-50 dark:focus:bg-gray-700 rounded px-1.5 py-1 dark:text-gray-200" value={run.date} onChange={(e) => updateRun(i, 'date', e.target.value)} />
                  <input type="number" step="0.1" className="border-0 bg-transparent text-xs sm:text-sm w-14 sm:w-16 text-right outline-none focus:bg-blue-50 dark:focus:bg-gray-700 rounded px-1.5 py-1 dark:text-gray-200" value={run.distance || ''} onChange={(e) => updateRun(i, 'distance', e.target.value)} />
                  <span className="text-gray-400 text-[10px] sm:text-xs w-5 sm:w-7 text-center">km</span>
                  <select className="border-0 bg-transparent text-[10px] sm:text-xs outline-none focus:bg-blue-50 dark:focus:bg-gray-700 rounded px-1 py-1 dark:text-gray-200" value={run.run_type} onChange={(e) => updateRun(i, 'run_type', e.target.value)}>
                    {runTypeOptions.map(t => <option key={t} value={t}>{runTypeMap[t]}</option>)}
                  </select>
                  <input className="border-0 bg-transparent text-[10px] sm:text-xs flex-1 min-w-0 outline-none focus:bg-blue-50 dark:focus:bg-gray-700 rounded px-1.5 py-1 dark:text-gray-200 text-gray-500" value={run.description || ''} onChange={(e) => updateRun(i, 'description', e.target.value)} placeholder="说明..." />
                  <button onClick={() => removeRun(i)} className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 text-sm px-1 transition-opacity">✕</button>
                </div>
              ))}
          </div>

          {/* Bottom bar */}
          <div className="px-3 sm:px-4 py-3 border-t dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 text-xs">
              <button onClick={addRun} className="text-blue-600 hover:text-blue-800 px-2 py-1">+ 添加</button>
              <span className="text-gray-300 dark:text-gray-600">|</span>
              <button onClick={() => setTab('preview')} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 px-2 py-1">查看原文</button>
            </div>
            <button
              onClick={handleImport}
              disabled={importing || importDone}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg transition-all ${
                importDone
                  ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                  : 'bg-green-500 hover:bg-green-600 text-white shadow-green-500/30 active:scale-95'
              } disabled:opacity-60`}
            >
              {importDone ? '✅ 已导入训练计划' : importing ? '⏳ 导入中...' : '📥 一键导入到训练计划'}
            </button>
          </div>

          {/* Markdown preview (hidden normally) */}
          {tab === 'preview' && (
            <div className="p-4 border-t dark:border-gray-700 prose prose-sm max-w-none dark:prose-invert">
              {result ? <ReactMarkdown>{result}</ReactMarkdown> : <p className="text-gray-400">暂无内容</p>}
            </div>
          )}
        </div>
      )}

      {/* When AI generated text but we couldn't parse structured data */}
      {mode === 'analysis' && result && (
        <div className="mt-6 bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-gray-50 to-blue-50 dark:from-gray-900 dark:to-blue-950 border-b dark:border-gray-700 flex items-center justify-between">
            <h2 className="font-semibold dark:text-gray-100">📋 AI 回复</h2>
            <button
              onClick={() => {
                // Try to make a basic plan from the result text
                const name = 'AI 生成计划';
                const runs: PlanRun[] = [];
                const lines = result.split('\n');
                const dateRe = /(\d{4}[-/]\d{2}[-/]\d{2})/;
                const distRe = /(\d+(?:\.\d+)?)\s*(?:km|公里)/;
                const typeRe = /(轻松跑|节奏跑|间歇跑|长距离|恢复跑|比赛|easy|tempo|interval|long|recovery)/;
                lines.forEach(line => {
                  const dateM = line.match(dateRe);
                  const distM = line.match(distRe);
                  const typeM = line.match(typeRe);
                  if (dateM) {
                    runs.push({
                      date: dateM[1].replace(/\//g, '-'),
                      distance: distM ? parseFloat(distM[1]) : 5,
                      run_type: typeM ? (typeM[1] === '轻松跑' ? 'easy' : typeM[1] === '节奏跑' ? 'tempo' : typeM[1] === '间歇跑' ? 'interval' : typeM[1] === '长距离' ? 'long' : typeM[1] === '恢复跑' ? 'recovery' : 'easy') : 'easy',
                      description: line.trim().slice(0, 80),
                    });
                  }
                });
                if (runs.length > 0) {
                  setPlanData({ name, description: '从 AI 回复提取', goal: planForm.goal, start_date: planForm.startDate, end_date: runs[runs.length-1].date, runs });
                  setMode('plan');
                  setTab('table');
                } else {
                  // Just import as a single plan entry
                  setPlanData({
                    name,
                    description: '请在下表中手动编辑训练安排',
                    goal: planForm.goal,
                    start_date: planForm.startDate,
                    end_date: planForm.startDate,
                    runs: [{ date: planForm.startDate, distance: 5, run_type: 'easy', description: '第一天' }],
                  });
                  setMode('plan');
                  setTab('table');
                }
              }}
              className="text-xs bg-indigo-100 hover:bg-indigo-200 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300 px-3 py-1.5 rounded-lg font-medium transition-colors"
            >
              📥 尝试提取并导入
            </button>
          </div>
          <div className="p-4 prose prose-sm max-w-none dark:prose-invert">
            <ReactMarkdown>{result}</ReactMarkdown>
          </div>
        </div>
      )}

      {/* Empty state */}
      {mode === 'empty' && !loading && (
        <div className="mt-6 bg-white rounded-lg shadow p-6 text-center text-gray-400">
          <p className="text-3xl mb-3">🤖</p>
          <p className="mb-1">AI 教练可以帮你：</p>
          <ul className="text-sm space-y-1">
            <li>分析最近的训练数据，找出改进空间</li>
            <li>根据你的目标生成个性化训练计划，表格编辑后一键导入</li>
            <li>对单次训练给出专业点评（在训练记录中使用）</li>
          </ul>
        </div>
      )}

      {/* ====== AI Knowledge Q&A ====== */}
      <div className="mt-6 bg-white rounded-lg shadow p-6">
        <h2 className="font-semibold mb-3">💬 跑步知识问答</h2>

        {/* Quick questions */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {[
            '怎么热身不伤膝盖？',
            '间歇跑怎么跑、间隔多久？',
            '跑完腿酸怎么恢复？',
            '跑步减脂怎么跑最有效？',
            '跑鞋怎么选？',
            '什么是LSD训练？',
          ].map(q => (
            <button
              key={q}
              onClick={() => handleAsk(q)}
              disabled={qaLoading}
              className="text-xs bg-gray-100 hover:bg-gray-200 px-2.5 py-1.5 rounded-full text-gray-600 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Q&A input */}
        <div className="flex gap-2">
          <input
            className="flex-1 border rounded-lg px-3 py-2 text-sm"
            placeholder="问任何跑步相关问题..."
            value={qaQuestion}
            onChange={e => setQaQuestion(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && qaQuestion.trim()) handleAsk(qaQuestion); }}
          />
          <button
            onClick={() => handleAsk(qaQuestion)}
            disabled={qaLoading || !qaQuestion.trim()}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {qaLoading ? '...' : '提问'}
          </button>
        </div>

        {/* Q&A Result */}
        {qaResult && (
          <div className="mt-4 bg-indigo-50 rounded-lg p-4">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs text-indigo-400 font-medium">Q: {qaResult.question}</span>
              <button onClick={() => setQaResult(null)} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
            </div>
            <div className="text-sm text-gray-800 prose prose-sm max-w-none">
              <ReactMarkdown>{qaResult.answer}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
