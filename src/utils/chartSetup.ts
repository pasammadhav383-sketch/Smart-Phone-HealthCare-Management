import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Filler,
  Tooltip,
  Legend
);

export const BASE_LINE_OPTIONS: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 250 },
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: {
      labels: {
        color: '#94a3b8',
        boxWidth: 12,
        boxHeight: 2,
        font: { family: "'JetBrains Mono', monospace", size: 11 },
      },
    },
    tooltip: {
      backgroundColor: '#0b1222',
      titleColor: '#f8fafc',
      bodyColor: '#cbd5e1',
      borderColor: '#1e293b',
      borderWidth: 1,
      padding: 10,
      titleFont: { family: "'Plus Jakarta Sans', sans-serif", size: 12, weight: 'bold' },
      bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
    },
  },
  scales: {
    x: {
      grid: { color: 'rgba(148, 163, 184, 0.08)' },
      ticks: {
        color: '#64748b',
        maxRotation: 0,
        autoSkip: true,
        maxTicksLimit: 8,
        font: { family: "'JetBrains Mono', monospace", size: 10 },
      },
    },
    y: {
      grid: { color: 'rgba(148, 163, 184, 0.08)' },
      ticks: {
        color: '#64748b',
        font: { family: "'JetBrains Mono', monospace", size: 10 },
      },
    },
  },
};

export const BASE_BAR_OPTIONS: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 250 },
  plugins: {
    legend: {
      labels: {
        color: '#94a3b8',
        font: { family: "'JetBrains Mono', monospace", size: 11 },
      },
    },
    tooltip: {
      backgroundColor: '#0b1222',
      titleColor: '#f8fafc',
      bodyColor: '#cbd5e1',
      borderColor: '#1e293b',
      borderWidth: 1,
      padding: 10,
      bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
    },
  },
  scales: {
    x: {
      grid: { color: 'rgba(148, 163, 184, 0.08)' },
      ticks: {
        color: '#64748b',
        font: { family: "'JetBrains Mono', monospace", size: 10 },
      },
    },
    y: {
      grid: { color: 'rgba(148, 163, 184, 0.08)' },
      ticks: {
        color: '#64748b',
        font: { family: "'JetBrains Mono', monospace", size: 10 },
      },
    },
  },
};
