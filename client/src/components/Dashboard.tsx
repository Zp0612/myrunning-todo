import { useEffect, useState } from 'react';
import { api } from '../api';
import { Link } from 'react-router-dom';
import WeeklyReport from './WeeklyReport';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts';

interface DashboardData {
  totalRuns: number;
  totalDistance: string;
  totalTime: number;
  thisWeek: string;
  thisMonth: string;
  recentRecords: any[];
  activePlans: any[];
  monthlyStats: { month: string; total_dist: number; count: number }[];
}

const runTypeMap: Record<string, string> = {
  easy: '轻松跑', tempo: '节奏跑', interval: '间歇跑', long: '长距离', recovery: '恢复跑', race: '比赛',
};

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [weeklyData, setWeeklyData] = useState<any[]>([]);
  const [paceData, setPaceData] = useState<any[]>([]);
  const [typeData, setTypeData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDashboard().then(d => {
      setData(d);
      buildCharts(d);
    }).finally(() => setLoading(false));
  }, []);

  const buildCharts = (d: DashboardData) => {
    // Recent records for weekly view (reverse for chronological)
    const recent = [...d.recentRecords].reverse().slice(-14);
    setWeeklyData(recent.map((r: any) => ({
      date: r.date.slice(5), // MM-DD
      distance: r.distance,
      type: r.run_type,
    })));

    // Pace data (only records that have pace)
    const withPace = recent.filter((r: any) => r.pace);
    setPaceData(withPace.map((r: any) => {
      const parts = r.pace.split(':');
      const paceMin = parts.length === 2 ? parseInt(parts[0]) + parseInt(parts[1]) / 60 : 0;
      return {
        date: r.date.slice(5),
        pace: paceMin || 0,
        paceLabel: r.pace,
      };
    }));

    // Run type distribution
    const typeCount: Record<string, number> = {};
    d.recentRecords.forEach((r: any) => {
      typeCount[r.run_type] = (typeCount[r.run_type] || 0) + 1;
    });
    setTypeData(Object.entries(typeCount).map(([type, count]) => ({
      name: runTypeMap[type] || type,
      value: count,
    })));
  };

  if (loading) return <div className="text-center py-12 text-gray-500">加载中...</div>;
  if (!data) return <div className="text-center py-12 text-gray-500">加载失败</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">📊 训练仪表盘</h1>

      {/* Weekly Report */}
      <WeeklyReport />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <StatCard label="总跑量" value={`${data.totalDistance} km`} color="text-blue-600" />
        <StatCard label="总次数" value={`${data.totalRuns} 次`} color="text-green-600" />
        <StatCard label="总时长" value={`${Math.round(data.totalTime / 60)} h`} color="text-purple-600" />
        <StatCard label="本周" value={`${data.thisWeek} km`} color="text-orange-600" />
        <StatCard label="本月" value={`${data.thisMonth} km`} color="text-red-600" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        {/* Weekly Distance Bar Chart */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-sm mb-3">📈 近期训练距离</h3>
          {weeklyData.length === 0 ? (
            <div className="text-gray-400 text-sm py-8 text-center">还没有数据</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={weeklyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="km" />
                <Tooltip
                  formatter={(value: any) => [`${value} km`, '距离']}
                  labelStyle={{ fontSize: 12 }}
                />
                <Bar dataKey="distance" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Pace Trend Line Chart */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-sm mb-3">⏱ 配速趋势 (min/km)</h3>
          {paceData.length < 2 ? (
            <div className="text-gray-400 text-sm py-8 text-center">
              需要至少 2 条有配速的记录才能显示趋势
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={paceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} reversed domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                <Tooltip
                  formatter={(_value: any, _name: any, props: any) => [props.payload.paceLabel, '配速']}
                  labelStyle={{ fontSize: 12 }}
                />
                <Line type="monotone" dataKey="pace" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid md:grid-cols-3 gap-6 mb-6">
        {/* Monthly Distance */}
        <div className="md:col-span-2 bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-sm mb-3">📅 月度跑量统计</h3>
          {data.monthlyStats.length === 0 ? (
            <div className="text-gray-400 text-sm py-8 text-center">还没有数据</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={[...data.monthlyStats].reverse()} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 11 }} unit="km" />
                <YAxis type="category" dataKey="month" tick={{ fontSize: 11 }} width={60} />
                <Tooltip formatter={(value: any) => [`${Number(value).toFixed(1)} km`, '总距离']} />
                <Bar dataKey="total_dist" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Run Type Distribution */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-sm mb-3">🎯 训练类型分布</h3>
          {typeData.length === 0 ? (
            <div className="text-gray-400 text-sm py-8 text-center">还没有数据</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={typeData}
                  cx="50%"
                  cy="50%"
                  outerRadius={70}
                  dataKey="value"
                  label={({ name, value }) => `${name} ${value}`}
                  labelLine={{ strokeWidth: 1 }}
                >
                  {typeData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Active Plans */}
      {data.activePlans.length > 0 && (
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-semibold">📋 进行中的计划</h2>
            <Link to="/plans" className="text-xs text-blue-600">全部</Link>
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            {data.activePlans.map((plan: any) => (
              <div key={plan.id} className="border rounded p-3 text-sm">
                <div className="font-medium">{plan.name}</div>
                <div className="text-gray-500 text-xs">
                  {plan.start_date} ~ {plan.end_date}
                </div>
                {plan.goal && <div className="text-xs text-blue-600 mt-1">目标：{plan.goal}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Records */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold">🏃 最近训练</h2>
          <Link to="/records" className="text-xs text-blue-600">全部</Link>
        </div>
        {data.recentRecords.length === 0 ? (
          <p className="text-gray-400 text-sm py-4">还没有训练记录，开始第一次跑步吧</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="pb-2 font-normal">日期</th>
                  <th className="pb-2 font-normal">距离</th>
                  <th className="pb-2 font-normal">时长</th>
                  <th className="pb-2 font-normal">配速</th>
                  <th className="pb-2 font-normal">心率</th>
                  <th className="pb-2 font-normal">类型</th>
                  <th className="pb-2 font-normal">感受</th>
                </tr>
              </thead>
              <tbody>
                {data.recentRecords.map((r: any) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2">{r.date}</td>
                    <td className="py-2">{r.distance} km</td>
                    <td className="py-2">{r.duration_minutes} min</td>
                    <td className="py-2">{r.pace || '-'}</td>
                    <td className="py-2">{r.heart_rate_avg || '-'}</td>
                    <td className="py-2">{runTypeMap[r.run_type] || r.run_type}</td>
                    <td className="py-2">{'⭐'.repeat(r.feeling)}</td>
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

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-white rounded-lg shadow p-3 text-center">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`font-bold text-lg ${color}`}>{value}</div>
    </div>
  );
}
