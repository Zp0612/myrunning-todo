import { useEffect, useState } from 'react';
import { api } from '../api';
import { showToast } from './Toast';
import { showConfirm } from './ConfirmDialog';

interface Milestone {
  id: number;
  name: string;
  description: string;
  goal_type: 'distance' | 'pace' | 'race';
  target_value: number;
  current_value: number;
  current_pace?: string;
  unit: string;
  start_date: string;
  end_date: string;
  status: 'active' | 'completed';
  created_at: string;
}

const TYPE_LABELS: Record<string, string> = {
  distance: '累计跑量', pace: '配速目标', race: '比赛目标',
};

const TYPE_ICONS: Record<string, string> = {
  distance: '📏', pace: '⏱️', race: '🏅',
};

const UNIT_OPTIONS: Record<string, string[]> = {
  distance: ['km'],
  pace: ['/km (分钟)'],
  race: ['km', '半马(21.1km)', '全马(42.2km)'],
};

export default function Milestones() {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [form, setForm] = useState({
    name: '', description: '', goal_type: 'race',
    target_value: '', unit: 'km',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
  });

  const load = async () => {
    const data = await api.getMilestones();
    setMilestones(data);
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setForm({ name: '', description: '', goal_type: 'race', target_value: '', unit: 'km', start_date: new Date().toISOString().slice(0, 10), end_date: '' });
    setEditing(null);
    setShowForm(false);
  };

  const handleGoalTypeChange = (t: string) => {
    const defaults: Record<string, string> = { distance: 'km', pace: '/km', race: 'km' };
    setForm({ ...form, goal_type: t, unit: defaults[t] || '', target_value: '' });
  };

  const handleUnitQuick = (u: string, val: number) => {
    setForm({ ...form, unit: u, target_value: String(val) });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      description: form.description,
      goal_type: form.goal_type,
      target_value: parseFloat(form.target_value),
      unit: form.unit,
      start_date: form.start_date,
      end_date: form.end_date,
    };
    if (editing) {
      await api.updateMilestone(editing.id, payload);
    } else {
      await api.createMilestone(payload);
    }
    resetForm();
    load();
  };

  const handleDelete = async (id: number) => {
    if (!(await showConfirm('删除此里程碑？'))) return;
    await api.deleteMilestone(id);
    load();
    showToast('里程碑已删除');
  };

  const handleComplete = async (m: Milestone) => {
    await api.updateMilestone(m.id, { ...m, status: 'completed' });
    load();
    showToast('🎉 里程碑达成！');
  };

  const progressPct = (m: Milestone) => {
    if (m.goal_type === 'pace') {
      if (!Number(m.current_value) || !Number(m.target_value)) return 0;
      const pct = Math.round((Number(m.target_value) / Number(m.current_value)) * 100);
      return Math.min(100, Math.max(0, pct));
    }
    return Math.min(100, Math.round((Number(m.current_value) / Number(m.target_value)) * 100));
  };

  const formatVal = (m: Milestone) => {
    const cur = Number(m.current_value) || 0;
    const tgt = Number(m.target_value) || 0;
    if (m.goal_type === 'pace') {
      return m.current_pace || '-';
    }
    if (m.goal_type === 'race') {
      return `${cur} / ${tgt} km`;
    }
    return `${cur} / ${tgt} ${m.unit || 'km'}`;
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">🏅 目标里程碑</h1>
        <button onClick={() => { resetForm(); setShowForm(!showForm); }} className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700">
          + 设定新目标
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-lg p-6 mb-6 space-y-4">
          <h3 className="font-semibold">{editing ? '编辑目标' : '设定新目标'}</h3>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标名称</label>
              <input className="w-full" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="如：完成半马、5km跑进25分钟" required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标类型</label>
              <div className="flex gap-2">
                {Object.entries(TYPE_LABELS).map(([k, v]) => (
                  <button type="button" key={k} onClick={() => handleGoalTypeChange(k)}
                    className={`px-3 py-2 rounded text-xs font-medium border ${form.goal_type === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                    {TYPE_ICONS[k]} {v}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标值</label>
              {form.goal_type === 'race' ? (
                <div className="space-y-1">
                  <div className="flex gap-1 flex-wrap">
                    {[{ l: '5 km', v: 5 }, { l: '10 km', v: 10 }, { l: '半马', v: 21.1 }, { l: '全马', v: 42.2 }].map(q => (
                      <button type="button" key={q.v} onClick={() => handleUnitQuick('km', q.v)}
                        className={`text-xs px-2 py-1 rounded border ${form.target_value === String(q.v) ? 'bg-blue-100 border-blue-400 text-blue-700' : 'bg-gray-50 hover:bg-gray-100'}`}>{q.l}</button>
                    ))}
                  </div>
                  <div className="flex gap-2 items-center">
                    <input type="number" step="0.1" className="w-24" value={form.target_value} onChange={e => setForm({ ...form, target_value: e.target.value })} placeholder="自定义" />
                    <span className="text-xs text-gray-400">km</span>
                  </div>
                </div>
              ) : form.goal_type === 'pace' ? (
                <div className="space-y-1">
                  <div className="flex gap-1 flex-wrap">
                    {[{ l: '5km 进25分', v: 5 }, { l: '5km 进20分', v: 4 }, { l: '10km 进50分', v: 5 }, { l: '10km 进45分', v: 4.5 }, { l: '半马进2h', v: 5.68 }, { l: '全马进4h', v: 5.68 }].map(q => (
                      <button type="button" key={q.l} onClick={() => { setForm({ ...form, target_value: String(q.v), description: q.l }); }}
                        className={`text-xs px-2 py-1 rounded border ${form.description === q.l ? 'bg-blue-100 border-blue-400 text-blue-700' : 'bg-gray-50 hover:bg-gray-100'}`}>{q.l}</button>
                    ))}
                  </div>
                  <div className="flex gap-2 items-center">
                    <input type="number" step="0.01" className="w-24" value={form.target_value} onChange={e => setForm({ ...form, target_value: e.target.value })} placeholder="配速" />
                    <span className="text-xs text-gray-400">min/km</span>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 items-center">
                  <input type="number" step="0.1" className="w-24" value={form.target_value} onChange={e => setForm({ ...form, target_value: e.target.value })} placeholder="目标" required />
                  <span className="text-xs text-gray-400">{form.unit}</span>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">描述（可选）</label>
              <input className="w-full" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="如：月跑量目标" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">开始日期</label>
              <input type="date" className="w-full" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">目标日期（可选）</label>
              <input type="date" className="w-full" value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 text-white px-4 py-1.5 rounded text-sm">{editing ? '保存' : '创建'}</button>
            <button type="button" onClick={resetForm} className="text-gray-500 text-sm">取消</button>
          </div>
        </form>
      )}

      {/* Milestones List */}
      <div className="grid gap-4">
        {milestones.length === 0 ? (
          <div className="bg-white rounded-xl shadow-lg p-12 text-center text-gray-400">
            <p className="text-5xl mb-4">🏅</p>
            <p className="text-lg mb-1">还没有设定目标</p>
            <p className="text-sm">设定一个跑步目标，开始追踪进度吧</p>
          </div>
        ) : (
          milestones.map(m => {
            const pct = progressPct(m);
            const isDone = m.status === 'completed' || pct >= 100;
            return (
              <div key={m.id} className={`bg-white rounded-xl shadow-lg p-5 border-l-4 transition-all ${isDone ? 'border-green-400' : m.goal_type === 'race' ? 'border-yellow-400' : 'border-blue-400'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{TYPE_ICONS[m.goal_type]}</span>
                      <h3 className="font-semibold text-lg">{m.name}</h3>
                      {isDone && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">🎉 已完成</span>}
                    </div>
                    {m.description && <p className="text-sm text-gray-500 mt-1">{m.description}</p>}
                    <div className="flex gap-4 text-xs text-gray-400 mt-1">
                      <span>{TYPE_LABELS[m.goal_type]}</span>
                      <span>{m.start_date}{m.end_date ? ` ~ ${m.end_date}` : ''}</span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {!isDone && (
                      <button onClick={() => handleComplete(m)} className="text-green-600 hover:text-green-800 text-xs px-2 py-1" title="标记完成">✓ 完成</button>
                    )}
                    <button onClick={() => { setEditing(m); setForm({ name: m.name, description: m.description, goal_type: m.goal_type, target_value: String(m.target_value), unit: m.unit, start_date: m.start_date, end_date: m.end_date }); setShowForm(true); }} className="text-blue-600 hover:text-blue-800 text-xs px-2 py-1">编辑</button>
                    <button onClick={() => handleDelete(m.id)} className="text-red-400 hover:text-red-600 text-xs px-2 py-1">删除</button>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>进度</span>
                    <span className="font-medium">{formatVal(m)}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className={`h-3 rounded-full transition-all duration-500 ${isDone ? 'bg-green-500' : pct > 50 ? 'bg-blue-500' : 'bg-orange-400'}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="text-xs text-gray-400 mt-1 text-right">{pct}%</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
