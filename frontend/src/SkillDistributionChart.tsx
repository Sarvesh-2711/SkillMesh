import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

type SkillDatum = { name: string; category: string; students: number }

export default function SkillDistributionChart({ data }: { data: SkillDatum[] }) {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} layout="vertical" margin={{ top: 2, right: 12, left: 0, bottom: 2 }}>
          <CartesianGrid stroke="#202b40" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fill: '#8290a8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={104} tick={{ fill: '#8290a8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'rgba(0,217,255,0.06)' }} contentStyle={{ background: '#111a2e', border: '1px solid #27334a', borderRadius: 10, color: '#f4f7ff' }} />
          <Bar dataKey="students" name="Students with skill" fill="#00d9ff" radius={[0, 5, 5, 0]} maxBarSize={15} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
