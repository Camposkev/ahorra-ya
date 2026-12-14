import { Bar } from 'react-chartjs-2';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartOptions,
  type TooltipItem,
} from 'chart.js';
import type { MonthlyPoint } from '../lib/analytics';
import { monthShortLabel } from '../lib/dates';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
);

interface MonthlyBarsProps {
  series: MonthlyPoint[];
  locale: string;
  height?: number;
}

export default function MonthlyBars({
  series,
  locale,
  height = 220,
}: MonthlyBarsProps) {
  const compact = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });

  const data = {
    labels: series.map((item) => monthShortLabel(item.month)),
    datasets: [
      {
        label: 'Ingresos',
        data: series.map((item) => item.income / 100),
        backgroundColor: '#22a06b',
        borderRadius: 6,
        maxBarThickness: 26,
      },
      {
        label: 'Gastos',
        data: series.map((item) => item.expense / 100),
        backgroundColor: '#ef6c4d',
        borderRadius: 6,
        maxBarThickness: 26,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          boxHeight: 8,
          padding: 16,
          color: '#65756b',
          font: { size: 11 },
        },
      },
      tooltip: {
        callbacks: {
          label: (context: TooltipItem<'bar'>) =>
            `${context.dataset.label || ''}: ${compact.format(
              Number(context.raw) || 0,
            )}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#65756b', font: { size: 10 } },
      },
      y: {
        beginAtZero: true,
        grid: { color: 'rgba(120, 140, 125, 0.12)' },
        ticks: {
          color: '#65756b',
          font: { size: 10 },
          callback: (value) => compact.format(Number(value)),
        },
      },
    },
  };

  return (
    <div className="chart-wrap" style={{ height }}>
      <Bar data={data} options={options} />
    </div>
  );
}
