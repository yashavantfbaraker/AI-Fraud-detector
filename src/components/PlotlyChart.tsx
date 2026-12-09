import { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';

type PlotlyData = Parameters<typeof Plotly.react>[1][number];
type PlotlyLayout = NonNullable<Parameters<typeof Plotly.react>[2]>;
type PlotlyConfig = NonNullable<Parameters<typeof Plotly.react>[3]>;

interface PlotlyChartProps {
  data: PlotlyData[];
  layout?: Partial<PlotlyLayout>;
  config?: Partial<PlotlyConfig>;
  className?: string;
  height?: number;
}

export default function PlotlyChart({
  data,
  layout,
  config,
  className = '',
  height = 280,
}: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mergedLayout: Partial<PlotlyLayout> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      font: {
        family: 'DM Sans, Plus Jakarta Sans, sans-serif',
        color: '#94a3b8',
        size: 12,
      },
      margin: { t: 18, r: 16, b: 36, l: 46 },
      autosize: true,
      height,
      ...layout,
      xaxis: {
        gridcolor: 'rgba(30, 41, 59, 0.7)',
        zerolinecolor: 'rgba(51, 65, 85, 0.7)',
        tickfont: { size: 11, color: '#94a3b8' },
        ...layout?.xaxis,
      },
      yaxis: {
        gridcolor: 'rgba(30, 41, 59, 0.7)',
        zerolinecolor: 'rgba(51, 65, 85, 0.7)',
        tickfont: { size: 11, color: '#94a3b8' },
        ...layout?.yaxis,
      },
    };

    const mergedConfig: Partial<PlotlyConfig> = {
      responsive: true,
      displayModeBar: false,
      ...config,
    };

    void Plotly.react(el, data, mergedLayout, mergedConfig);

    const observer = new ResizeObserver(() => {
      if (containerRef.current) {
        Plotly.Plots.resize(containerRef.current);
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [data, layout, config, height]);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      if (el) {
        Plotly.purge(el);
      }
    };
  }, []);

  return <div ref={containerRef} className={`w-full ${className}`} style={{ minHeight: height }} />;
}
