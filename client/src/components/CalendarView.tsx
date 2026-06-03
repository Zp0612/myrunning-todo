import { useEffect, useState, useMemo } from 'react';
import { api } from '../api';

const DAY_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];
const TYPE_COLORS: Record<string, string> = {
  easy: '#4ade80', tempo: '#facc15', interval: '#fb923c',
  long: '#60a5fa', recovery: '#2dd4bf', race: '#f87171',
};

interface DayEntry {
  type: 'record' | 'planned';
  distance: number;
  run_type: string;
  completed?: number;
  pace?: string;
  duration_minutes?: number;
  feeling?: number;
  plan_name?: string;
}

interface EntryMap { [date: string]: DayEntry[] }

export default function CalendarView() {
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [entries, setEntries] = useState<EntryMap>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    api.getWeeklyReport()
      .then((data: any) => {
        try {
          const map: EntryMap = {};
          const records = Array.isArray(data?.calendar?.records) ? data.calendar.records : [];
          const planned = Array.isArray(data?.calendar?.planned) ? data.calendar.planned : [];
          records.forEach((r: any) => {
            const d = String(r.date || '');
            if (!d) return;
            if (!map[d]) map[d] = [];
            map[d].push({ type: 'record', distance: Number(r.distance) || 0, run_type: String(r.run_type || 'easy'), pace: r.pace, duration_minutes: r.duration_minutes, feeling: r.feeling });
          });
          planned.forEach((p: any) => {
            const d = String(p.date || '');
            if (!d) return;
            if (!map[d]) map[d] = [];
            map[d].push({ type: 'planned', distance: Number(p.distance) || 0, run_type: String(p.run_type || 'easy'), completed: p.completed, plan_name: p.plan_name });
          });
          setEntries(map);
        } catch (e: any) {
          console.error('Parse calendar data:', e);
          setLoadError('数据解析失败');
        }
      })
      .catch((e: any) => {
        console.error('Load calendar:', e);
        setLoadError('加载失败：' + (e.message || '网络错误'));
      })
      .finally(() => setLoading(false));
  }, []);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const today = new Date().toISOString().slice(0, 10);

  // Build calendar grid: array of { dateStr, dayNum, isToday, dayEntries }
  const grid = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDate = new Date(year, month + 1, 0).getDate();
    const startPad = (firstDay.getDay() + 6) % 7; // Mon=0
    const totalCells = startPad + lastDate;
    const rows = Math.ceil(totalCells / 7);
    const cells = [];
    for (let i = 0; i < rows * 7; i++) {
      const dayNum = i - startPad + 1;
      if (dayNum < 1 || dayNum > lastDate) {
        cells.push(null);
      } else {
        const mm = String(month + 1).padStart(2, '0');
        const dd = String(dayNum).padStart(2, '0');
        const dateStr = `${year}-${mm}-${dd}`;
        cells.push({
          dateStr,
          dayNum,
          isToday: dateStr === today,
          dayEntries: entries[dateStr] || [],
        });
      }
    }
    return cells;
  }, [year, month, entries, today]);

  const goMonth = (delta: number) => {
    setCurrentMonth(new Date(year, month + delta, 1));
  };

  const selectedEntries: DayEntry[] = (selectedDate && entries[selectedDate]) ? entries[selectedDate] : [];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">📅 训练日历</h1>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{loadError}</div>
      )}

      {loading && (
        <div className="text-center py-12 text-gray-400">加载中...</div>
      )}

      {!loading && (
        <div className="grid md:grid-cols-3 gap-6">
          {/* Calendar panel */}
          <div className="md:col-span-2 bg-white rounded-xl shadow-lg overflow-hidden">
            {/* Month header */}
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-500 to-indigo-600 text-white select-none">
              <button onClick={() => goMonth(-1)} className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center text-xl leading-none">‹</button>
              <h2 className="text-lg font-semibold">{year}年{month + 1}月</h2>
              <button onClick={() => goMonth(1)} className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center text-xl leading-none">›</button>
            </div>

            {/* Day names */}
            <div className="grid grid-cols-7 border-b bg-gray-50">
              {DAY_HEADERS.map((d, i) => (
                <div key={d} className={`py-2.5 text-center text-xs font-medium ${i >= 5 ? 'text-orange-400' : 'text-gray-500'}`}>{d}</div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7">
              {grid.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="aspect-square bg-gray-50/50 border-b border-r" />;
                }
                const { dateStr, dayNum, isToday, dayEntries } = cell;
                const isSel = dateStr === selectedDate;
                return (
                  <div
                    key={dateStr}
                    onClick={() => setSelectedDate(isSel ? null : dateStr)}
                    className={`aspect-square p-1.5 border-b border-r cursor-pointer transition-colors
                      ${isSel ? 'bg-blue-100 ring-2 ring-blue-400 ring-inset' : 'hover:bg-blue-50/60'}`}
                  >
                    <div className={`text-xs w-6 h-6 flex items-center justify-center rounded-full mb-0.5
                      ${isToday ? 'bg-blue-600 text-white font-bold' : 'text-gray-600'}`}>
                      {dayNum}
                    </div>
                    {dayEntries.length > 0 && (
                      <div className="flex flex-wrap gap-0.5">
                        {dayEntries.slice(0, 4).map((e, j) => {
                          let color = '#94a3b8'; // default gray
                          if (e.type === 'record') {
                            color = TYPE_COLORS[e.run_type] || '#60a5fa';
                          } else if (e.completed) {
                            color = '#4ade80';
                          }
                          return (
                            <span
                              key={j}
                              className="inline-block w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: color }}
                              title={`${e.type === 'planned' ? (e.completed ? '已完成' : '计划') : '跑步'} ${e.distance}km`}
                            />
                          );
                        })}
                        {dayEntries.length > 4 && (
                          <span className="text-[9px] text-gray-400 leading-none">+{dayEntries.length - 4}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail sidebar */}
          <div className="bg-white rounded-xl shadow-lg p-5">
            <h3 className="font-semibold mb-4">
              {selectedDate || '选择日期'}
            </h3>
            {!selectedDate ? (
              <div className="text-center text-gray-400 py-12">
                <p className="text-4xl mb-3">👆</p>
                <p className="text-sm">点击日历上的日期查看详情</p>
              </div>
            ) : selectedEntries.length === 0 ? (
              <div className="text-center text-gray-400 py-12">
                <p className="text-4xl mb-3">🏖️</p>
                <p className="text-sm">这天没有训练安排</p>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedEntries.map((e, i) => (
                  <div key={i} className={`border-l-4 rounded-lg p-3 text-sm ${
                    e.type === 'planned'
                      ? (e.completed ? 'border-green-400 bg-green-50' : 'border-gray-300 bg-gray-50')
                      : 'border-blue-400 bg-blue-50'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{e.distance} km</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                        e.type === 'planned'
                          ? (e.completed ? 'bg-green-200 text-green-700' : 'bg-gray-200 text-gray-600')
                          : 'bg-blue-200 text-blue-700'
                      }`}>
                        {e.type === 'planned' ? (e.completed ? '已完成' : '计划中') : e.run_type}
                      </span>
                    </div>
                    {e.type === 'record' && e.pace && (
                      <div className="text-xs text-gray-500 mt-1.5">
                        配速 {e.pace} · {e.duration_minutes}分钟
                        {e.feeling ? ` · ${'⭐'.repeat(e.feeling)}` : ''}
                      </div>
                    )}
                    {e.plan_name && (
                      <div className="text-xs text-gray-500 mt-1">{e.plan_name}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
