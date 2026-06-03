import { useState, useEffect, useRef } from 'react';
import { api } from '../api';

interface TimerProps {
  onSaved: () => void;
}

export default function RunTimer({ onSaved }: TimerProps) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds
  const [distance, setDistance] = useState('');
  const [runType, setRunType] = useState('easy');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  const startStop = () => {
    if (running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
    } else {
      intervalRef.current = setInterval(() => setElapsed(e => e + 1), 1000);
    }
    setRunning(!running);
  };

  const reset = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setRunning(false);
    setElapsed(0);
    setDistance('');
    setNotes('');
  };

  const formatTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const calcPace = () => {
    const dist = parseFloat(distance);
    if (!dist || dist <= 0 || elapsed === 0) return '';
    const paceMin = (elapsed / 60) / dist;
    const min = Math.floor(paceMin);
    const sec = Math.round((paceMin - min) * 60);
    return `${min}:${String(sec).padStart(2, '0')}`;
  };

  const handleSave = async () => {
    const dist = parseFloat(distance);
    if (!dist || dist <= 0) return;
    setSaving(true);
    try {
      await api.createRecord({
        date: new Date().toISOString().slice(0, 10),
        distance: dist,
        duration_minutes: Math.round(elapsed / 60),
        pace: calcPace(),
        heart_rate_avg: 0,
        run_type: runType,
        notes,
        feeling: 3,
        plan_id: null,
      });
      reset();
      onSaved();
    } catch { /* ignore */ }
    setSaving(false);
  };

  const runTypeMap: Record<string, string> = {
    easy: '轻松跑', tempo: '节奏跑', interval: '间歇跑', long: '长距离', recovery: '恢复跑', race: '比赛',
  };

  const pace = calcPace();

  return (
    <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 rounded-xl shadow-xl p-6 text-white">
      {/* Timer display */}
      <div className="text-center mb-6">
        <div className="text-[64px] font-mono font-bold tracking-wider leading-none mb-2">
          {formatTime(elapsed)}
        </div>
        <div className="flex items-center justify-center gap-4 text-slate-400 text-sm">
          {pace && <span>配速 {pace} /km</span>}
          {distance && <span>{parseFloat(distance).toFixed(1)} km</span>}
        </div>
      </div>

      {/* Controls */}
      <div className="flex justify-center gap-3 mb-6">
        <button
          onClick={startStop}
          className={`w-16 h-16 rounded-full text-xl font-bold transition-all ${
            running
              ? 'bg-red-500 hover:bg-red-400 shadow-lg shadow-red-500/30'
              : 'bg-green-500 hover:bg-green-400 shadow-lg shadow-green-500/30'
          }`}
        >
          {running ? '⏸' : '▶'}
        </button>
        <button
          onClick={reset}
          disabled={running || elapsed === 0}
          className="w-12 h-12 rounded-full bg-slate-600 hover:bg-slate-500 disabled:opacity-30 text-lg"
        >
          ↺
        </button>
      </div>

      {/* Input fields */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-400 mb-1">距离 (km)</label>
          <input
            type="number" step="0.01"
            className="w-full bg-slate-700 border-slate-600 text-white rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400"
            placeholder="0.00"
            value={distance}
            onChange={(e) => setDistance(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">训练类型</label>
          <select
            className="w-full bg-slate-700 border-slate-600 text-white rounded-lg px-3 py-2 text-sm"
            value={runType}
            onChange={(e) => setRunType(e.target.value)}
          >
            {Object.entries(runTypeMap).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="block text-xs text-slate-400 mb-1">备注</label>
          <input
            className="w-full bg-slate-700 border-slate-600 text-white rounded-lg px-3 py-2 text-sm"
            placeholder="跑步感受..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      {/* Save button */}
      <button
        onClick={handleSave}
        disabled={saving || elapsed < 60 || !distance}
        className="w-full mt-4 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-30 text-white py-2.5 rounded-lg font-medium text-sm transition-all"
      >
        {saving ? '保存中...' : elapsed < 60 ? '至少跑1分钟才能保存' : '💾 保存训练记录'}
      </button>
    </div>
  );
}
