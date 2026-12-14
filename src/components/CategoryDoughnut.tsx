import type { RefObject } from 'react';
import { Doughnut } from 'react-chartjs-2';
import {
  ArcElement,
  Chart as ChartJS,
  Tooltip,
  type Chart as ChartInstance,
  type ChartOptions,
  type TooltipItem,
} from 'chart.js';
import { PieChart } from 'lucide-react';
import type { CategorySlice } from '../lib/analytics';
import { formatMoney } from '../lib/money';

ChartJS.register(ArcElement, Tooltip);

interface CategoryDoughnutProps {
  slices: CategorySlice[];
  currency: string;
  locale: string;
  height?: number;
  chartRef?: RefObject<ChartInstance<'doughnut'> | null>;
}

export default function CategoryDoughnut({
  slices,
  currency,
  locale,
  height = 230,
  chartRef,
}: CategoryDoughnutProps) {
  if (slices.length === 0) {
    return (
      <div className="empty-chart">
        <PieChart size={30} />
        <span>Sin gastos para mostrar en este periodo.</span>
      </div>
    );
  }

  const data = {
    labels: slices.map((slice) => slice.name),
    datasets: [
      {
        data: slices.map((slice) => slice.amount / 100),
        backgroundColor: slices.map((slice) => slice.color),
        borderWidth: 0,
        hoverOffset: 4,
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: TooltipItem<'doughnut'>) => {
            const value = Number(context.raw) || 0;
            return `${context.label || ''}: ${formatMoney(
              Math.round(value * 100),
              currency,
              locale,
            )}`;
          },
        },
      },
    },
  };

  return (
    <div className="doughnut-block">
      <div className="chart-wrap" style={{ height }}>
        <Doughnut ref={chartRef} data={data} options={options} />
      </div>
      <div className="legend">
        {slices.map((slice) => (
          <div className="legend-item" key={slice.categoryId}>
            <span
              className="legend-dot"
              style={{ backgroundColor: slice.color }}
            />
            <span className="legend-name">
              <span aria-hidden="true">{slice.icon}</span> {slice.name}
            </span>
            <span className="legend-value">
              {formatMoney(slice.amount, currency, locale)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
