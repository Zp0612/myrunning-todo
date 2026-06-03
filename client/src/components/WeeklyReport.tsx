import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../api';

interface WeeklyData {
  thisWeek: { days: any[]; totalDist: string; count: number; totalTime: number; avgPace: string };
  lastWeek: { totalDist: string; count: number };
  planCompletion: { planned: number; done: number };
}

export default function WeeklyReport() {
  const [data, setData] = useState<WeeklyData | null>(null);

  useEffect(() => {
    api.getWeeklyReport().then(setData);
  }, []);

  if (!data) return <div className="text-center py-8 text-gray-400">加载中...</div>;

  const { thisWeek, lastWeek, planCompletion } = data;
  const distChange = parseFloat(thisWeek.totalDist) - parseFloat(lastWeek.totalDist);
  const countChange = thisWeek.count - lastWeek.count;

  const chartData = thisWeek.days.map((d: any) => ({
    date: d.date.slice(5),
    km: d.total_dist,
  }));

  const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (today.getDay() + 6) % 7);

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold">📊 训练周报</h2>
        <span className="text-xs text-gray-400">
          {monday.toISOString().slice(0, 10)} ~ {new Date(monday.getTime() + 6 * 86400000).toISOString().slice(0, 10)}
        </span>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-blue-700">{thisWeek.totalDist}</div>
          <div className="text-xs text-gray-500 mt-1">本周跑量 (km)</div>
          <div className={`text-xs mt-1 ${distChange >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            vs 上周 {distChange >= 0 ? '+' : ''}{distChange.toFixed(1)} km
          </div>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-green-700">{thisWeek.count}</div>
          <div className="text-xs text-gray-500 mt-1">训练次数</div>
          <div className={`text-xs mt-1 ${countChange >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            vs 上周 {countChange >= 0 ? '+' : ''}{countChange} 次
          </div>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-purple-700">{thisWeek.avgPace}</div>
          <div className="text-xs text-gray-500 mt-1">平均配速 /km</div>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-4 text-center">
          <div className="text-2xl font-bold text-orange-700">
            {planCompletion.planned > 0 ? `${Math.round((planCompletion.done / planCompletion.planned) * 100)}%` : '-'}
          </div>
          <div className="text-xs text-gray-500 mt-1">计划完成率</div>
          <div className="text-xs text-gray-400 mt-1">{planCompletion.done}/{planCompletion.planned} 项</div>
        </div>
      </div>

      {/* Daily chart */}
      {chartData.length > 0 && (
        <div className="mb-4">
          <h3 className="text-sm font-semibold mb-2 text-gray-500">每日跑量</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="km" />
              <Tooltip formatter={(v: any) => [`${v} km`, '距离']} />
              <Bar dataKey="km" fill="#6366f1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Weekday summary */}
      <div className="grid grid-cols-7 gap-1">
        {weekDays.map((wd, i) => {
          const date = new Date(monday.getTime() + i * 86400000).toISOString().slice(0, 10);
          const dayData = thisWeek.days.find((d: any) => d.date === date);
          const isToday = date === today.toISOString().slice(0, 10);
          return (
            <div key={i} className={`text-center rounded-lg py-2 ${isToday ? 'bg-blue-100 ring-2 ring-blue-400' : 'bg-gray-50'}`}>
              <div className="text-[10px] text-gray-400">{wd}</div>
              <div className="text-sm font-semibold mt-0.5">{dayData ? dayData.total_dist.toFixed(1) : '-'}</div>
              <div className="text-[9px] text-gray-400">km</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
