import { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import RunTimer from './RunTimer';
import { showToast } from './Toast';
import { showConfirm } from './ConfirmDialog';

interface Record {
  id: number;
  date: string;
  distance: number;
  duration_minutes: number;
  pace: string;
  heart_rate_avg: number;
  run_type: string;
  notes: string;
  feeling: number;
  plan_id: number | null;
  created_at: string;
}

const runTypeOptions = ['easy', 'tempo', 'interval', 'long', 'recovery', 'race'];
const runTypeMap: { [key: string]: string } = {
  easy: '轻松跑', tempo: '节奏跑', interval: '间歇跑', long: '长距离', recovery: '恢复跑', race: '比赛',
};

function calcPace(distance: string, durationMinutes: string): string {
  const dist = parseFloat(distance);
  const dur = parseInt(durationMinutes);
  if (!dist || !dur || dist <= 0 || dur <= 0) return '';
  const paceMin = dur / dist;
  const min = Math.floor(paceMin);
  const sec = Math.round((paceMin - min) * 60);
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export default function TrainingLog() {
  const [records, setRecords] = useState<Record[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [autoPace, setAutoPace] = useState('');
  const [showTimer, setShowTimer] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [tplForm, setTplForm] = useState({ name: '', run_type: 'interval', sets: 6, work_distance: 0.4, work_unit: 'km', rest_minutes: 2, description: '' });
  const [showTplForm, setShowTplForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importLoading, setImportLoading] = useState(false);

  const handleImport = async () => {
    if (!importText.trim()) return;
    setImportLoading(true);
    try {
      // Try to parse as JSON first, then CSV
      let records: any[] = [];
      if (importText.trim().startsWith('{') || importText.trim().startsWith('[')) {
        records = JSON.parse(importText);
        if (!Array.isArray(records)) records = [records];
      } else {
        const lines = importText.trim().split('\n');
        const headers = lines[0].replace(/^﻿/, '').split(',').map(h => h.trim());
        for (let i = 1; i < lines.length; i++) {
          const vals = lines[i].split(',');
          const row: any = {};
          headers.forEach((h, j) => { row[h] = (vals[j] || '').replace(/^"|"$/g, ''); });
          records.push(row);
        }
      }
      const result = await api.importRecords(records);
      alert(`导入完成：${result.imported}/${result.total} 条记录`);
      setShowImport(false);
      setImportText('');
      loadRecords();
    } catch (e: any) {
      alert('导入失败：' + (e.message || '格式错误'));
    }
    setImportLoading(false);
  };

  const loadTemplates = async () => {
    try { const d = await api.getTemplates(); setTemplates(d); } catch { /* ignore */ }
  };

  const applyTemplate = (tpl: any) => {
    const desc = tpl.name + (tpl.description ? ` - ${tpl.description}` : '');
    setForm({ ...form, distance: String(tpl.work_distance * tpl.sets), run_type: tpl.run_type, notes: `${tpl.sets}组×${tpl.work_distance}${tpl.work_unit} 休${tpl.rest_minutes}min` + (tpl.description ? ` (${tpl.description})` : '') });
    setAutoPace('');
    setShowForm(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tplForm.name && tplForm.work_distance > 0) {
      await api.createTemplate(tplForm);
      setTplForm({ name: '', run_type: 'interval', sets: 6, work_distance: 0.4, work_unit: 'km', rest_minutes: 2, description: '' });
      setShowTplForm(false);
      loadTemplates();
    }
  };
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    distance: '',
    duration_minutes: '',
    pace: '',
    heart_rate_avg: '',
    run_type: 'easy',
    notes: '',
    feeling: '3',
    plan_id: '',
  });

  useEffect(() => { loadRecords(); }, []);

  const loadRecords = async () => {
    const data = await api.getRecords();
    setRecords(data);
  };

  const updateForm = useCallback((updates: Partial<typeof form>) => {
    setForm(prev => {
      const next = { ...prev, ...updates };
      const computed = calcPace(next.distance, next.duration_minutes);
      if (computed) {
        setAutoPace(computed);
      } else {
        setAutoPace('');
      }
      return next;
    });
  }, []);

  const resetForm = () => {
    setForm({ date: new Date().toISOString().slice(0, 10), distance: '', duration_minutes: '', pace: '', heart_rate_avg: '', run_type: 'easy', notes: '', feeling: '3', plan_id: '' });
    setAutoPace('');
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      date: form.date,
      distance: parseFloat(form.distance),
      duration_minutes: parseInt(form.duration_minutes),
      pace: form.pace || autoPace,
      heart_rate_avg: parseInt(form.heart_rate_avg) || 0,
      run_type: form.run_type,
      notes: form.notes,
      feeling: parseInt(form.feeling),
      plan_id: form.plan_id ? parseInt(form.plan_id) : null,
    };

    if (editingId) {
      await api.updateRecord(editingId, payload);
    } else {
      await api.createRecord(payload);
    }
    resetForm();
    loadRecords();
  };

  const handleEdit = (r: Record) => {
    setForm({
      date: r.date,
      distance: String(r.distance),
      duration_minutes: String(r.duration_minutes),
      pace: r.pace,
      heart_rate_avg: r.heart_rate_avg ? String(r.heart_rate_avg) : '',
      run_type: r.run_type,
      notes: r.notes,
      feeling: String(r.feeling),
      plan_id: r.plan_id ? String(r.plan_id) : '',
    });
    setAutoPace(r.pace);
    setEditingId(r.id);
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!(await showConfirm('确定删除此训练记录？'))) return;
    await api.deleteRecord(id);
    loadRecords();
    showToast('记录已删除');
  };

  const handleAnalyzeRecord = async (id: number) => {
    setAnalyzingId(id);
    setAiResult(null);
    try {
      const { result } = await api.analyzeRecord(id);
      setAiResult(result);
    } catch {
      setAiResult('AI 分析失败，请检查 API Key 配置');
    }
    setAnalyzingId(null);
  };

  const totalDist = records.reduce((s, r) => s + r.distance, 0).toFixed(1);
  const avgPace = records.length > 0
    ? (() => {
        const withPace = records.filter(r => r.pace);
        if (withPace.length === 0) return '-';
        const totalSec = withPace.reduce((s, r) => {
          const parts = r.pace.split(':');
          return s + (parseInt(parts[0]) * 60 + (parseInt(parts[1]) || 0));
        }, 0);
        const avg = totalSec / withPace.length;
        return `${Math.floor(avg / 60)}:${Math.round(avg % 60).toString().padStart(2, '0')}`;
      })()
    : '-';

  return (
    <div>
      {/* Header - responsive */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 sm:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold">🏃 训练记录</h1>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <span className="text-xs sm:text-sm text-gray-500 w-full sm:w-auto order-first sm:order-none">累计 {totalDist} km | 均配速 {avgPace}</span>
          <div className="flex gap-1.5">
            <button onClick={() => api.exportRecords('csv')} className="text-gray-500 hover:text-gray-700 text-xs border rounded px-2 py-1.5" title="导出CSV">CSV</button>
            <button onClick={() => api.exportRecords('word')} className="text-gray-500 hover:text-gray-700 text-xs border rounded px-2 py-1.5" title="导出Word">Word</button>
            <button onClick={() => { setShowImport(!showImport); setImportText(''); }} className="text-gray-500 hover:text-gray-700 text-xs border rounded px-2 py-1.5" title="导入数据">导入</button>
          </div>
          <button
            onClick={() => { resetForm(); setShowForm(!showForm); }}
            className="bg-blue-600 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded text-xs sm:text-sm hover:bg-blue-700 whitespace-nowrap"
          >
            + 记录
          </button>
        </div>
      </div>

      {/* Run Timer */}
      <div className="mb-6">
        <button
          onClick={() => setShowTimer(!showTimer)}
          className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
        >
          <span className={`transform transition-transform ${showTimer ? 'rotate-90' : ''}`}>▶</span>
          ⏱ 跑步计时器
        </button>
        {showTimer && (
          <div className="mt-3">
            <RunTimer onSaved={loadRecords} />
          </div>
        )}
      </div>

      {/* Import Dialog */}
      {showImport && (
        <div className="mb-6 bg-white dark:bg-gray-800 rounded-lg shadow p-4">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-semibold text-sm dark:text-gray-200">📥 导入数据</h3>
            <button onClick={() => setShowImport(false)} className="text-gray-400 text-xs">✕</button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
            支持 CSV（日期,距离,时长,配速,...）或 JSON 格式。<br/>
            从小米运动、华为健康、佳明等导出的 CSV 可直接粘贴。
          </p>
          <textarea
            className="w-full border rounded-lg p-3 text-xs font-mono dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600"
            rows={8}
            placeholder={`支持小米运动/华为健康/佳明导出的CSV
格式：日期,距离(km),时长(分钟),配速,心率,类型,备注,体感
示例：
2026-05-12,5,30,6:00,145,easy,轻松跑,4
2026-05-14,8,48,6:00,150,long,长距离,3
也可粘贴JSON：[{"date":"2026-05-12","distance":5,"duration_minutes":30,...}]`}
            value={importText}
            onChange={e => setImportText(e.target.value)}
          />
          <button
            onClick={handleImport}
            disabled={importLoading || !importText.trim()}
            className="mt-2 bg-blue-600 text-white px-4 py-1.5 rounded text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {importLoading ? '导入中...' : '开始导入'}
          </button>
        </div>
      )}

      {/* Training Templates */}
      <div className="mb-6">
        <button
          onClick={() => { setShowTemplates(!showTemplates); if (!showTemplates) loadTemplates(); }}
          className="flex items-center gap-2 text-sm text-purple-600 hover:text-purple-800 font-medium"
        >
          <span className={`transform transition-transform ${showTemplates ? 'rotate-90' : ''}`}>▶</span>
          📐 训练模板
        </button>
        {showTemplates && (
          <div className="mt-3 bg-white rounded-lg shadow p-4">
            {templates.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {templates.map((tpl: any) => (
                  <button
                    key={tpl.id}
                    onClick={() => applyTemplate(tpl)}
                    className="text-xs bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg px-3 py-2 text-left transition-colors"
                    title="点击应用到训练记录"
                  >
                    <div className="font-medium text-purple-700">{tpl.name}</div>
                    <div className="text-gray-500 mt-0.5">
                      {tpl.sets}组×{tpl.work_distance}{tpl.work_unit} 休{tpl.rest_minutes}min
                    </div>
                  </button>
                ))}
              </div>
            )}

            {showTplForm ? (
              <form onSubmit={handleSaveTemplate} className="border-t pt-3 space-y-2">
                <div className="flex gap-2 flex-wrap items-end">
                  <div>
                    <label className="block text-xs text-gray-400">名称</label>
                    <input className="w-28" value={tplForm.name} onChange={e => setTplForm({ ...tplForm, name: e.target.value })} placeholder="如：400m间歇" required />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400">类型</label>
                    <select className="w-20" value={tplForm.run_type} onChange={e => setTplForm({ ...tplForm, run_type: e.target.value })}>
                      {runTypeOptions.map(t => <option key={t} value={t}>{runTypeMap[t]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400">组数</label>
                    <input type="number" className="w-16" value={tplForm.sets} onChange={e => setTplForm({ ...tplForm, sets: parseInt(e.target.value) || 1 })} />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400">单组距离</label>
                    <input type="number" step="0.01" className="w-16" value={tplForm.work_distance} onChange={e => setTplForm({ ...tplForm, work_distance: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400">单位</label>
                    <select className="w-14" value={tplForm.work_unit} onChange={e => setTplForm({ ...tplForm, work_unit: e.target.value })}>
                      <option value="km">km</option><option value="m">m</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400">休息(min)</label>
                    <input type="number" step="0.5" className="w-16" value={tplForm.rest_minutes} onChange={e => setTplForm({ ...tplForm, rest_minutes: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <button type="submit" className="bg-purple-600 text-white px-3 py-1.5 rounded text-sm h-8">保存</button>
                  <button type="button" onClick={() => setShowTplForm(false)} className="text-gray-400 text-sm">取消</button>
                </div>
              </form>
            ) : (
              <button onClick={() => setShowTplForm(true)} className="text-purple-600 text-xs hover:text-purple-800">+ 新建模板</button>
            )}
          </div>
        )}
      </div>

      {/* Record Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-4 mb-6 grid gap-3">
          <h3 className="font-semibold text-sm">{editingId ? '编辑记录' : '新训练记录'}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">日期</label>
              <input type="date" className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.date} onChange={(e) => updateForm({ date: e.target.value })} required />
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">距离(km)</label>
              <input type="number" step="0.1" className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.distance} onChange={(e) => updateForm({ distance: e.target.value })} required />
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">时长(分)</label>
              <input type="number" className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.duration_minutes} onChange={(e) => updateForm({ duration_minutes: e.target.value })} required />
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">
                配速{autoPace ? '(自动)' : ''}
              </label>
              <input
                className={`w-full text-xs sm:text-sm py-1.5 sm:py-2 ${autoPace ? 'bg-blue-50' : ''}`}
                placeholder={autoPace || '5:30'}
                value={form.pace}
                onChange={(e) => { setForm({ ...form, pace: e.target.value }); setAutoPace(''); }}
              />
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">心率</label>
              <input type="number" className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.heart_rate_avg} onChange={(e) => setForm({ ...form, heart_rate_avg: e.target.value })} />
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">类型</label>
              <select className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.run_type} onChange={(e) => setForm({ ...form, run_type: e.target.value })}>
                {runTypeOptions.map((t) => <option key={t} value={t}>{runTypeMap[t]}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">体感</label>
              <select className="w-full text-xs sm:text-sm py-1.5 sm:py-2" value={form.feeling} onChange={(e) => setForm({ ...form, feeling: e.target.value })}>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{'⭐'.repeat(n)}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] sm:text-xs text-gray-500 mb-0.5">计划ID</label>
              <input type="number" className="w-full text-xs sm:text-sm py-1.5 sm:py-2" placeholder="可选" value={form.plan_id} onChange={(e) => setForm({ ...form, plan_id: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">备注</label>
            <textarea className="w-full" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="跑步感受、路线等..." />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 text-white px-4 py-1.5 rounded text-sm">
              {editingId ? '保存修改' : '添加记录'}
            </button>
            <button type="button" onClick={resetForm} className="text-gray-500 text-sm">取消</button>
          </div>
        </form>
      )}

      {/* AI Result */}
      {aiResult && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-semibold text-blue-800 text-sm">🤖 AI 教练点评</h3>
            <button onClick={() => setAiResult(null)} className="text-blue-500 text-xs">关闭</button>
          </div>
          <p className="text-sm text-blue-900 whitespace-pre-wrap">{aiResult}</p>
        </div>
      )}

      {/* Records Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {records.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <p className="text-lg mb-2">🏃‍♂️</p>
            <p>还没有训练记录，去跑一次吧！</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-3 sm:mx-0">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b bg-gray-50">
                  <th className="py-2 px-1.5 sm:px-3 font-normal whitespace-nowrap">日期</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal">距离</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal">时长</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal hidden sm:table-cell">配速</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal hidden sm:table-cell">心率</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal">类型</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal hidden sm:table-cell">体感</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal hidden md:table-cell">备注</th>
                  <th className="py-2 px-1.5 sm:px-3 font-normal">操作</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 text-[11px] sm:text-sm whitespace-nowrap">{r.date.slice(5)}</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 font-medium">{r.distance}km</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3">{r.duration_minutes}min</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 hidden sm:table-cell">{r.pace || '-'}</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 hidden sm:table-cell">{r.heart_rate_avg || '-'}</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3">
                      <span className="text-[10px] sm:text-xs bg-gray-100 rounded px-1 py-0.5 whitespace-nowrap">{runTypeMap[r.run_type] || r.run_type}</span>
                    </td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 hidden sm:table-cell">{'⭐'.repeat(r.feeling)}</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 text-gray-500 max-w-[80px] sm:max-w-xs truncate hidden md:table-cell">{r.notes}</td>
                    <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3">
                      <div className="flex gap-0.5 sm:gap-1">
                        <button onClick={() => handleEdit(r)} className="text-blue-600 hover:text-blue-800 text-[10px] sm:text-xs px-0.5 sm:px-0">编辑</button>
                        <button onClick={() => handleAnalyzeRecord(r.id)} className="text-green-600 hover:text-green-800 text-[10px] sm:text-xs px-0.5 sm:px-0" disabled={analyzingId === r.id}>
                          {analyzingId === r.id ? '…' : 'AI'}
                        </button>
                        <button onClick={() => handleDelete(r.id)} className="text-red-400 hover:text-red-600 text-[10px] sm:text-xs px-0.5 sm:px-0">删</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
