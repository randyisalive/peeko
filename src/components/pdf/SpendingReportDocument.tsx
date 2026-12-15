import React from 'react';
import {
  Circle,
  Document,
  Font,
  G,
  Line,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
  type DocumentProps,
} from '@react-pdf/renderer';
import {
  buildDonutArcPath,
  computeNiceAxisMax,
  formatPdfMoney,
  sanitizePdfText,
  type SpendingReportData,
  type SpendingReportRow,
} from '@/lib/finance/spending-report';

// Disable automatic mid-word hyphenation so merchant/category names never split awkwardly.
Font.registerHyphenationCallback((word) => [word]);

const COLORS = {
  ink: '#1F1B3A',
  guava: '#FF5C7A',
  guavaSoft: '#FFE8ED',
  emerald: '#0F8B6A',
  emeraldSoft: '#E1F7F0',
  lilac: '#6C63B5',
  lilacSoft: '#EEECF9',
  cream: '#FFF8F0',
  rowAlt: '#FAF6F0',
  card: '#FFFFFF',
  border: '#E8DFD3',
  borderStrong: '#D5C9B9',
  muted: '#5D5875',
  mutedLight: '#88839E',
  slateSoft: '#EEF1F6',
  slateText: '#475569',
  dangerText: '#B3243F',
  dangerSoft: '#FFE3E9',
  track: '#F2E9DD',
};

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 8.5,
    color: COLORS.ink,
    backgroundColor: '#FFFFFF',
    paddingTop: 28,
    paddingBottom: 46,
    paddingHorizontal: 30,
  },

  // Masthead
  masthead: {
    backgroundColor: COLORS.ink,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 12,
  },
  mastheadAccent: {
    height: 4,
    backgroundColor: COLORS.guava,
  },
  mastheadInner: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mastheadLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 12,
  },
  mascotTile: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    marginRight: 12,
    flexShrink: 0,
  },
  mastheadEyebrow: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7,
    letterSpacing: 1.2,
    color: '#FFB4C2',
    marginBottom: 3,
  },
  mastheadTitle: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 2,
  },
  mastheadPeriod: {
    fontSize: 9.5,
    color: '#E7E3F7',
  },
  mastheadMeta: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  metaPill: {
    backgroundColor: '#2D2852',
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  metaPillText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.5,
    color: '#FFFFFF',
  },
  metaLine: {
    fontSize: 7.5,
    color: '#CFCBE6',
    marginBottom: 2,
  },

  // KPI Grid
  kpiRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  kpiAccent: {
    height: 3,
  },
  kpiBody: {
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  kpiLabel: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7,
    letterSpacing: 0.7,
    color: COLORS.muted,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  kpiValue: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 13,
    color: COLORS.ink,
    marginBottom: 2,
  },
  kpiSecondaryValue: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 9.5,
    color: COLORS.ink,
    marginBottom: 1,
  },
  kpiHint: {
    fontSize: 7,
    color: COLORS.muted,
    marginTop: 2,
  },

  // Insights strip
  insightsRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  insightTile: {
    flex: 1,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  insightEyebrow: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 6.8,
    letterSpacing: 0.6,
    color: COLORS.muted,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  insightPrimary: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 8.8,
    color: COLORS.ink,
    marginBottom: 2,
  },
  insightSub: {
    fontSize: 7.2,
    color: COLORS.muted,
  },

  // Chart cards
  chartCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    padding: 12,
    marginBottom: 10,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  chartTitle: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    color: COLORS.ink,
  },
  chartSubtitle: {
    fontSize: 7.3,
    color: COLORS.muted,
    marginTop: 1.5,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 4,
    flexShrink: 0,
  },
  legendDash: {
    width: 10,
    height: 2,
    backgroundColor: COLORS.guava,
    marginRight: 4,
  },
  legendLabel: {
    fontSize: 7.2,
    color: COLORS.muted,
  },
  currencyBadge: {
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  currencyBadgeText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7,
    color: COLORS.ink,
  },

  // Analytics 2-column row (535pt total = 252 + 10 + 273)
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 10,
  },
  twoColLeft: {
    width: 252,
    marginRight: 10,
    marginBottom: 0,
  },
  twoColRight: {
    width: 273,
    marginBottom: 0,
  },

  // Donut
  donutWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  donutSvgBox: {
    width: 104,
    height: 104,
    marginRight: 10,
    position: 'relative',
  },
  donutCenterOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  donutCenterLabel: {
    fontSize: 5.8,
    fontFamily: 'Helvetica-Bold',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  donutCenterValue: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: COLORS.ink,
    marginTop: 1,
    textAlign: 'center',
  },
  donutLegend: {
    width: 114,
  },
  donutLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  donutLegendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
    flexShrink: 0,
  },
  donutLegendName: {
    width: 78,
    fontSize: 7.2,
    color: COLORS.ink,
  },
  donutLegendPct: {
    width: 25,
    textAlign: 'right',
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.2,
    color: COLORS.muted,
  },

  // Horizontal Category Bars
  catBarRow: {
    width: '100%',
  },
  catBarTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  catBarNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    paddingRight: 8,
  },
  catBarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
    flexShrink: 0,
  },
  catBarName: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.5,
    color: COLORS.ink,
    marginRight: 4,
  },
  catBarCount: {
    fontSize: 6.8,
    color: COLORS.mutedLight,
  },
  catBarNumbers: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.4,
    color: COLORS.ink,
    flexShrink: 0,
  },
  catBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.track,
    overflow: 'hidden',
  },
  catBarFill: {
    height: 6,
    borderRadius: 3,
  },

  // Tables
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 6,
  },
  sectionHeading: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 11,
    color: COLORS.ink,
  },
  countChip: {
    backgroundColor: COLORS.rowAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countChipText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.2,
    color: COLORS.muted,
  },
  tableContainer: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: COLORS.ink,
    paddingHorizontal: 9,
    paddingVertical: 6.5,
    alignItems: 'center',
  },
  tableHeaderText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.1,
    color: '#FFFFFF',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 9,
    paddingVertical: 6,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tableFooter: {
    flexDirection: 'row',
    backgroundColor: COLORS.cream,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cellText: {
    fontSize: 7.8,
    color: COLORS.ink,
  },
  cellBold: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.8,
    color: COLORS.ink,
  },
  cellSub: {
    fontSize: 6.8,
    color: COLORS.muted,
    marginTop: 1.5,
  },
  typeBadge: {
    borderRadius: 99,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  typeBadgeText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 6.6,
  },

  // Fixed footer
  footer: {
    position: 'absolute',
    bottom: 16,
    left: 30,
    right: 30,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerText: {
    fontSize: 7,
    color: COLORS.mutedLight,
  },
});

function truncateLabel(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, Math.max(1, maxChars - 2)).trimEnd()}..`;
}

function roundedTopBarPath(x: number, y: number, w: number, h: number, radius = 3): string {
  if (h <= 0 || w <= 0) return '';
  const r = Math.min(radius, w / 2, h);
  const right = x + w;
  const bottom = y + h;
  return [
    `M ${x.toFixed(2)} ${bottom.toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + r).toFixed(2)}`,
    `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(right - r).toFixed(2)} ${y.toFixed(2)}`,
    `Q ${right.toFixed(2)} ${y.toFixed(2)} ${right.toFixed(2)} ${(y + r).toFixed(2)}`,
    `L ${right.toFixed(2)} ${bottom.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function PeekoVectorMark() {
  return (
    <Svg width={36} height={36} viewBox="0 0 44 44">
      <Path
        d="M7 35C7 22.5 13.2 14 22 14C30.8 14 37 22.5 37 35V42H7V35Z"
        fill="#FF5C7A"
      />
      <Circle cx={13.5} cy={29.5} r={2.2} fill="#FFB4C2" />
      <Circle cx={30.5} cy={29.5} r={2.2} fill="#FFB4C2" />
      <Circle cx={17.2} cy={24.5} r={3.4} fill="#FFF8F0" />
      <Circle cx={26.8} cy={24.5} r={3.4} fill="#FFF8F0" />
      <Circle cx={17.8} cy={24.5} r={1.7} fill="#1F1B3A" />
      <Circle cx={27.4} cy={24.5} r={1.7} fill="#1F1B3A" />
      <Circle cx={16.8} cy={23.4} r={0.7} fill="#FFFFFF" />
      <Circle cx={26.4} cy={23.4} r={0.7} fill="#FFFFFF" />
      <Path d="M3 34.5C11 32.5 33 32.5 41 34.5V44H3V34.5Z" fill="#FF5C7A" opacity={0.18} />
      <Path
        d="M4 34.5C12 32.5 32 32.5 40 34.5"
        stroke="#1F1B3A"
        strokeOpacity={0.18}
        strokeWidth={1.4}
        fill="none"
      />
    </Svg>
  );
}

function TotalsStack({
  totals,
  fallbackCurrency,
  signed = false,
  positiveColor,
  negativeColor,
}: {
  totals: Array<{ currency: string; amount: number }>;
  fallbackCurrency: string;
  signed?: boolean;
  positiveColor?: string;
  negativeColor?: string;
}) {
  if (totals.length === 0) {
    return <Text style={styles.kpiValue}>{formatPdfMoney(0, fallbackCurrency)}</Text>;
  }

  return (
    <View>
      {totals.map((item, idx) => {
        const textColor =
          item.amount > 0 && positiveColor
            ? positiveColor
            : item.amount < 0 && negativeColor
              ? negativeColor
              : COLORS.ink;
        return (
          <Text
            key={item.currency}
            style={[
              idx === 0 ? styles.kpiValue : styles.kpiSecondaryValue,
              { color: textColor },
            ]}
          >
            {formatPdfMoney(item.amount, item.currency, { signed })}
          </Text>
        );
      })}
    </View>
  );
}

function CategoryDonutSection({
  report,
  title,
}: {
  report: SpendingReportData;
  title: string;
}) {
  const chartExpense =
    report.expenseTotals.find((t) => t.currency === report.chartCurrency)?.amount ?? 0;
  const svgSize = 104;
  const cx = 52;
  const cy = 52;
  const outerR = 46;
  const innerR = 30;
  const strokeR = (outerR + innerR) / 2;
  const ringWidth = outerR - innerR;

  return (
    <View>
      <View style={styles.chartHeader}>
        <View>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartSubtitle}>Share of {report.chartCurrency} spending</Text>
        </View>
      </View>

      <View style={styles.donutWrap}>
        <View style={styles.donutSvgBox}>
          <Svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
            {report.donutSlices.length === 0 && (
              <Circle
                cx={cx}
                cy={cy}
                r={strokeR}
                stroke={COLORS.border}
                strokeWidth={ringWidth}
                fill="none"
              />
            )}
            {report.donutSlices.length === 1 && (
              <Circle
                cx={cx}
                cy={cy}
                r={strokeR}
                stroke={report.donutSlices[0].color}
                strokeWidth={ringWidth}
                fill="none"
              />
            )}
            {report.donutSlices.length > 1 && (
              <G>
                {report.donutSlices.map((slice, idx) => (
                  <Path
                    key={`${slice.categoryName}-${idx}`}
                    d={buildDonutArcPath(
                      cx,
                      cy,
                      outerR,
                      innerR,
                      slice.startAngle,
                      slice.endAngle
                    )}
                    fill={slice.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                ))}
              </G>
            )}
          </Svg>
          <View style={styles.donutCenterOverlay}>
            <Text style={styles.donutCenterLabel}>SPENT</Text>
            <Text style={styles.donutCenterValue}>
              {formatPdfMoney(chartExpense, report.chartCurrency, { compact: true })}
            </Text>
          </View>
        </View>

        <View style={styles.donutLegend}>
          {report.donutSlices.length > 0 ? (
            report.donutSlices.map((slice, idx) => (
              <View
                key={`${slice.categoryName}-${idx}`}
                style={[
                  styles.donutLegendRow,
                  { marginBottom: idx === report.donutSlices.length - 1 ? 0 : 5 },
                ]}
              >
                <View style={[styles.donutLegendDot, { backgroundColor: slice.color }]} />
                <Text style={styles.donutLegendName}>
                  {truncateLabel(slice.categoryName, 14)}
                </Text>
                <Text style={styles.donutLegendPct}>{slice.sharePct.toFixed(0)}%</Text>
              </View>
            ))
          ) : (
            <Text style={{ fontSize: 7.4, color: COLORS.muted }}>
              No expenses in {report.chartCurrency}.
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

function CategoryHorizontalBars({
  report,
  title,
  maxItems,
  maxNameChars = 22,
}: {
  report: SpendingReportData;
  title: string;
  maxItems: number;
  maxNameChars?: number;
}) {
  const items = report.categoryBars.slice(0, maxItems);

  return (
    <View>
      <View style={styles.chartHeader}>
        <View>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartSubtitle}>Ranked by amount ({report.chartCurrency})</Text>
        </View>
      </View>

      {items.length > 0 ? (
        <View>
          {items.map((item, idx) => (
            <View
              key={`${item.categoryId ?? 'none'}-${item.categoryName}-${idx}`}
              style={[
                styles.catBarRow,
                { marginBottom: idx === items.length - 1 ? 0 : 7 },
              ]}
            >
              <View style={styles.catBarTop}>
                <View style={styles.catBarNameWrap}>
                  <View style={[styles.catBarDot, { backgroundColor: item.color }]} />
                  <Text style={styles.catBarName}>
                    {truncateLabel(item.categoryName, maxNameChars)}
                  </Text>
                  <Text style={styles.catBarCount}>
                    ({item.txCount} {item.txCount === 1 ? 'tx' : 'txns'})
                  </Text>
                </View>
                <Text style={styles.catBarNumbers}>
                  {formatPdfMoney(item.amount, item.currency)} ({item.sharePct.toFixed(0)}%)
                </Text>
              </View>
              <View style={styles.catBarTrack}>
                <View
                  style={[
                    styles.catBarFill,
                    {
                      width: `${Math.max(4, Math.min(100, item.barPct))}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View
          style={{
            backgroundColor: COLORS.rowAlt,
            borderRadius: 8,
            padding: 12,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 8, color: COLORS.muted }}>
            No {report.chartCurrency} category expenses to display for this period.
          </Text>
        </View>
      )}
    </View>
  );
}

function WeeklyGroupedBarChart({ report }: { report: SpendingReportData }) {
  const maxVal = Math.max(
    0,
    ...report.dailySeries.flatMap((d) => [d.expense, d.income])
  );
  const axis = computeNiceAxisMax(maxVal);
  const hasIncome = report.dailySeries.some((d) => d.income > 0);

  const yAxisW = 56;
  const yGap = 6;
  const svgW = 449; // 56 + 6 + 449 = 511pt (exact inner width of 535pt card with 12pt padding)
  const svgH = 122;
  const yTop = 10;
  const yBottom = 114;
  const plotH = yBottom - yTop;
  const slotW = svgW / 7;

  const groupedBarW = 14;
  const groupedBarGap = 4;
  const groupW = groupedBarW * 2 + groupedBarGap;
  const singleBarW = 22;

  const avgY =
    report.averageDailyExpense > 0
      ? yBottom - Math.min(1, report.averageDailyExpense / axis.max) * plotH
      : null;

  return (
    <View style={styles.chartCard} wrap={false}>
      <View style={styles.chartHeader}>
        <View>
          <Text style={styles.chartTitle}>7-Day Expense vs. Income Trend</Text>
          <Text style={styles.chartSubtitle}>
            Monday to Sunday daily comparison ({report.chartCurrency})
            {report.hasOtherCurrencies ? ' - primary currency shown' : ''}
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.guava }]} />
            <Text style={styles.legendLabel}>Expenses</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.emerald }]} />
            <Text style={styles.legendLabel}>Income</Text>
          </View>
          {avgY !== null && (
            <View style={styles.legendItem}>
              <View style={styles.legendDash} />
              <Text style={styles.legendLabel}>Daily Avg</Text>
            </View>
          )}
          <View style={styles.currencyBadge}>
            <Text style={styles.currencyBadgeText}>{report.chartCurrency}</Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={{
            width: yAxisW,
            height: svgH,
            position: 'relative',
            marginRight: yGap,
          }}
        >
          {[0, 1, 2, 3, 4].map((step) => {
            const y = yTop + (step * plotH) / 4;
            const tickVal = axis.ticks[4 - step];
            return (
              <Text
                key={`ytick-${step}`}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: y - 4,
                  fontSize: 6.8,
                  color: COLORS.mutedLight,
                  textAlign: 'right',
                }}
              >
                {formatPdfMoney(tickVal, report.chartCurrency, { compact: true })}
              </Text>
            );
          })}
        </View>

        <View style={{ width: svgW }}>
          <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
            {[0, 1, 2, 3, 4].map((step) => {
              const y = yTop + (step * plotH) / 4;
              const isBaseline = step === 4;
              return (
                <Line
                  key={`grid-${step}`}
                  x1={0}
                  y1={y}
                  x2={svgW}
                  y2={y}
                  stroke={isBaseline ? COLORS.borderStrong : COLORS.border}
                  strokeWidth={isBaseline ? 1 : 0.75}
                />
              );
            })}

            {avgY !== null && (
              <Line
                x1={0}
                y1={avgY}
                x2={svgW}
                y2={avgY}
                stroke={COLORS.guava}
                strokeWidth={1}
                strokeDasharray="3 3"
                strokeOpacity={0.75}
              />
            )}

            {report.dailySeries.map((day, idx) => {
              const slotStart = idx * slotW;
              if (hasIncome) {
                const groupStart = slotStart + (slotW - groupW) / 2;
                const incomeX = groupStart;
                const expenseX = groupStart + groupedBarW + groupedBarGap;

                const incomeH =
                  day.income > 0
                    ? Math.max(3, (day.income / axis.max) * plotH)
                    : 0;
                const expenseH =
                  day.expense > 0
                    ? Math.max(3, (day.expense / axis.max) * plotH)
                    : 0;

                const incomeY = yBottom - incomeH;
                const expenseY = yBottom - expenseH;

                return (
                  <G key={day.date}>
                    {incomeH > 0 ? (
                      <Path
                        d={roundedTopBarPath(
                          incomeX,
                          incomeY,
                          groupedBarW,
                          incomeH,
                          3
                        )}
                        fill={COLORS.emerald}
                      />
                    ) : (
                      <Rect
                        x={incomeX}
                        y={yBottom - 1.5}
                        width={groupedBarW}
                        height={1.5}
                        fill={COLORS.border}
                      />
                    )}
                    {expenseH > 0 ? (
                      <Path
                        d={roundedTopBarPath(
                          expenseX,
                          expenseY,
                          groupedBarW,
                          expenseH,
                          3
                        )}
                        fill={COLORS.guava}
                      />
                    ) : (
                      <Rect
                        x={expenseX}
                        y={yBottom - 1.5}
                        width={groupedBarW}
                        height={1.5}
                        fill={COLORS.border}
                      />
                    )}
                    {day.isPeakExpense && expenseH > 0 && (
                      <Circle
                        cx={expenseX + groupedBarW / 2}
                        cy={Math.max(4, expenseY - 4.5)}
                        r={2.5}
                        fill={COLORS.ink}
                      />
                    )}
                  </G>
                );
              }

              const expenseX = slotStart + (slotW - singleBarW) / 2;
              const expenseH =
                day.expense > 0
                  ? Math.max(3, (day.expense / axis.max) * plotH)
                  : 0;
              const expenseY = yBottom - expenseH;

              return (
                <G key={day.date}>
                  {expenseH > 0 ? (
                    <Path
                      d={roundedTopBarPath(
                        expenseX,
                        expenseY,
                        singleBarW,
                        expenseH,
                        3
                      )}
                      fill={COLORS.guava}
                    />
                  ) : (
                    <Rect
                      x={expenseX}
                      y={yBottom - 1.5}
                      width={singleBarW}
                      height={1.5}
                      fill={COLORS.border}
                    />
                  )}
                  {day.isPeakExpense && expenseH > 0 && (
                    <Circle
                      cx={expenseX + singleBarW / 2}
                      cy={Math.max(4, expenseY - 4.5)}
                      r={2.5}
                      fill={COLORS.ink}
                    />
                  )}
                </G>
              );
            })}
          </Svg>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          width: svgW,
          marginLeft: yAxisW + yGap,
          marginTop: 5,
        }}
      >
        {report.dailySeries.map((day) => (
          <View
            key={`lbl-${day.date}`}
            style={{ width: slotW, alignItems: 'center' }}
          >
            <Text
              style={{
                fontFamily: 'Helvetica-Bold',
                fontSize: 7.4,
                color: day.isPeakExpense ? COLORS.guava : COLORS.ink,
              }}
            >
              {day.dayShort} {day.dayNumber}
            </Text>
            <Text style={{ fontSize: 6.6, color: COLORS.muted, marginTop: 1.5 }}>
              {day.expense > 0
                ? formatPdfMoney(day.expense, report.chartCurrency, { compact: true })
                : '-'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function DailyCashflowBarChart({ report }: { report: SpendingReportData }) {
  const maxVal = Math.max(0, ...report.cashflowBars.map((b) => b.amount));
  const axis = computeNiceAxisMax(maxVal);

  const yAxisW = 48;
  const yGap = 6;
  const svgW = 195; // 48 + 6 + 195 = 249pt (exact inner width of 273pt card with 12pt padding)
  const svgH = 104;
  const yTop = 8;
  const yBottom = 96;
  const plotH = yBottom - yTop;
  const slotW = svgW / report.cashflowBars.length;
  const barW = 24;

  return (
    <View>
      <View style={styles.chartHeader}>
        <View>
          <Text style={styles.chartTitle}>Cash Flow Comparison</Text>
          <Text style={styles.chartSubtitle}>Daily totals ({report.chartCurrency})</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={{
            width: yAxisW,
            height: svgH,
            position: 'relative',
            marginRight: yGap,
          }}
        >
          {[0, 1, 2, 3, 4].map((step) => {
            const y = yTop + (step * plotH) / 4;
            const tickVal = axis.ticks[4 - step];
            return (
              <Text
                key={`dc-tick-${step}`}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: y - 4,
                  fontSize: 6.6,
                  color: COLORS.mutedLight,
                  textAlign: 'right',
                }}
              >
                {formatPdfMoney(tickVal, report.chartCurrency, { compact: true })}
              </Text>
            );
          })}
        </View>

        <View style={{ width: svgW }}>
          <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
            {[0, 1, 2, 3, 4].map((step) => {
              const y = yTop + (step * plotH) / 4;
              const isBaseline = step === 4;
              return (
                <Line
                  key={`dc-grid-${step}`}
                  x1={0}
                  y1={y}
                  x2={svgW}
                  y2={y}
                  stroke={isBaseline ? COLORS.borderStrong : COLORS.border}
                  strokeWidth={isBaseline ? 1 : 0.75}
                />
              );
            })}

            {report.cashflowBars.map((bar, idx) => {
              const barH =
                bar.amount > 0 ? Math.max(3, (bar.amount / axis.max) * plotH) : 0;
              const x = idx * slotW + (slotW - barW) / 2;
              const y = yBottom - barH;
              return barH > 0 ? (
                <Path
                  key={bar.key}
                  d={roundedTopBarPath(x, y, barW, barH, 3.5)}
                  fill={bar.color}
                />
              ) : (
                <Rect
                  key={bar.key}
                  x={x}
                  y={yBottom - 1.5}
                  width={barW}
                  height={1.5}
                  fill={COLORS.borderStrong}
                />
              );
            })}
          </Svg>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          width: svgW,
          marginLeft: yAxisW + yGap,
          marginTop: 5,
        }}
      >
        {report.cashflowBars.map((bar) => (
          <View
            key={`dc-lbl-${bar.key}`}
            style={{ width: slotW, alignItems: 'center' }}
          >
            <Text
              style={{
                fontFamily: 'Helvetica-Bold',
                fontSize: 7.2,
                color: COLORS.ink,
              }}
            >
              {bar.label}
            </Text>
            <Text style={{ fontSize: 6.5, color: COLORS.muted, marginTop: 1.5 }}>
              {formatPdfMoney(bar.signedAmount, report.chartCurrency, {
                compact: true,
                signed: bar.key === 'net',
              })}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function WeeklyDailyBreakdownTable({ report }: { report: SpendingReportData }) {
  const weekExpense =
    report.expenseTotals.find((t) => t.currency === report.chartCurrency)?.amount ?? 0;
  const weekIncome =
    report.incomeTotals.find((t) => t.currency === report.chartCurrency)?.amount ?? 0;
  const weekRefund =
    report.refundTotals.find((t) => t.currency === report.chartCurrency)?.amount ?? 0;
  const weekNet = weekIncome + weekRefund - weekExpense;

  return (
    <View style={styles.tableContainer} wrap={false}>
      <View style={styles.tableHeader}>
        <Text style={[styles.tableHeaderText, { width: 64 }]}>Day</Text>
        <Text style={[styles.tableHeaderText, { width: 70 }]}>Date</Text>
        <Text style={[styles.tableHeaderText, { width: 44, textAlign: 'right' }]}>Txns</Text>
        <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>
          Income ({report.chartCurrency})
        </Text>
        <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>
          Expenses ({report.chartCurrency})
        </Text>
        <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>
          Net ({report.chartCurrency})
        </Text>
      </View>

      {report.dailySeries.map((day, idx) => (
        <View
          key={day.date}
          style={[
            styles.tableRow,
            { backgroundColor: idx % 2 === 1 ? COLORS.rowAlt : COLORS.card },
          ]}
        >
          <View style={{ width: 64, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[styles.cellBold, { marginRight: 4 }]}>{day.dayShort}</Text>
            {day.isPeakExpense && (
              <View
                style={{
                  backgroundColor: COLORS.guavaSoft,
                  borderRadius: 4,
                  paddingHorizontal: 3.5,
                  paddingVertical: 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: 'Helvetica-Bold',
                    fontSize: 5.6,
                    color: COLORS.dangerText,
                  }}
                >
                  PEAK
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.cellText, { width: 70, color: COLORS.muted }]}>
            {day.dateLabel}
          </Text>
          <Text style={[styles.cellText, { width: 44, textAlign: 'right' }]}>
            {day.txCount}
          </Text>
          <Text
            style={[
              styles.cellText,
              {
                flex: 1,
                textAlign: 'right',
                color: day.income > 0 ? COLORS.emerald : COLORS.mutedLight,
              },
            ]}
          >
            {day.income > 0 ? formatPdfMoney(day.income, report.chartCurrency) : '-'}
          </Text>
          <Text
            style={[
              styles.cellBold,
              {
                flex: 1,
                textAlign: 'right',
                color: day.expense > 0 ? COLORS.ink : COLORS.mutedLight,
              },
            ]}
          >
            {day.expense > 0 ? formatPdfMoney(day.expense, report.chartCurrency) : '-'}
          </Text>
          <Text
            style={[
              styles.cellBold,
              {
                flex: 1,
                textAlign: 'right',
                color:
                  day.net > 0
                    ? COLORS.emerald
                    : day.net < 0
                      ? COLORS.dangerText
                      : COLORS.mutedLight,
              },
            ]}
          >
            {day.net !== 0
              ? formatPdfMoney(day.net, report.chartCurrency, { signed: true })
              : '-'}
          </Text>
        </View>
      ))}

      <View
        style={[
          styles.tableRow,
          {
            backgroundColor: COLORS.cream,
            borderTopColor: COLORS.borderStrong,
          },
        ]}
      >
        <Text style={[styles.cellBold, { width: 134 }]}>Weekly Total</Text>
        <Text style={[styles.cellBold, { width: 44, textAlign: 'right' }]}>
          {report.transactionCount}
        </Text>
        <Text
          style={[
            styles.cellBold,
            { flex: 1, textAlign: 'right', color: COLORS.emerald },
          ]}
        >
          {formatPdfMoney(weekIncome, report.chartCurrency)}
        </Text>
        <Text style={[styles.cellBold, { flex: 1, textAlign: 'right' }]}>
          {formatPdfMoney(weekExpense, report.chartCurrency)}
        </Text>
        <Text
          style={[
            styles.cellBold,
            {
              flex: 1,
              textAlign: 'right',
              color: weekNet >= 0 ? COLORS.emerald : COLORS.dangerText,
            },
          ]}
        >
          {formatPdfMoney(weekNet, report.chartCurrency, { signed: true })}
        </Text>
      </View>
    </View>
  );
}

function kindBadgeStyle(kind: SpendingReportRow['kind']) {
  switch (kind) {
    case 'income':
      return {
        bg: COLORS.emeraldSoft,
        text: COLORS.emerald,
        label: 'Income',
      };
    case 'refund':
      return {
        bg: COLORS.lilacSoft,
        text: COLORS.lilac,
        label: 'Refund',
      };
    case 'transfer':
      return {
        bg: COLORS.slateSoft,
        text: COLORS.slateText,
        label: 'Transfer',
      };
    default:
      return {
        bg: COLORS.guavaSoft,
        text: COLORS.dangerText,
        label: 'Expense',
      };
  }
}

export function SpendingReportDocument({
  report,
}: {
  report: SpendingReportData;
}): React.ReactElement<DocumentProps> {
  const isWeekly = report.period === 'weekly';
  const showDateCol = isWeekly;

  const netPositive = report.netTotals.every((t) => t.amount >= 0);

  return (
    <Document
      title={sanitizePdfText(`${report.title} - ${report.periodLabel}`)}
      author="Peeko Personal Finance"
      subject={sanitizePdfText(`${report.title} (${report.from} to ${report.to})`)}
    >
      <Page size="A4" style={styles.page}>
        {/* 1. Executive Masthead Banner */}
        <View style={styles.masthead} wrap={false}>
          <View style={styles.mastheadAccent} />
          <View style={styles.mastheadInner}>
            <View style={styles.mastheadLeft}>
              <View style={styles.mascotTile}>
                <PeekoVectorMark />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mastheadEyebrow}>PEEKO PERSONAL FINANCE</Text>
                <Text style={styles.mastheadTitle}>{report.title}</Text>
                <Text style={styles.mastheadPeriod}>{report.periodLabel}</Text>
              </View>
            </View>
            <View style={styles.mastheadMeta}>
              <View style={styles.metaPill}>
                <Text style={styles.metaPillText}>
                  {report.chartCurrency} {isWeekly ? 'WEEKLY' : 'DAILY'}
                </Text>
              </View>
              {report.ownerName && (
                <Text style={styles.metaLine}>Prepared for {report.ownerName}</Text>
              )}
              <Text style={styles.metaLine}>Generated {report.generatedLabel}</Text>
              <Text style={[styles.metaLine, { marginBottom: 0 }]}>
                {report.transactionCount}{' '}
                {report.transactionCount === 1 ? 'transaction' : 'transactions'}
              </Text>
            </View>
          </View>
        </View>

        {/* 2. 4-Column KPI Summary Cards */}
        <View style={styles.kpiRow} wrap={false}>
          <View style={[styles.kpiCard, { marginRight: 8 }]}>
            <View style={[styles.kpiAccent, { backgroundColor: COLORS.guava }]} />
            <View style={styles.kpiBody}>
              <Text style={styles.kpiLabel}>Total Expenses</Text>
              <TotalsStack
                totals={report.expenseTotals}
                fallbackCurrency={report.defaultCurrency}
              />
              <Text style={styles.kpiHint}>
                {report.expenseCount} {report.expenseCount === 1 ? 'expense' : 'expenses'}
              </Text>
            </View>
          </View>

          <View style={[styles.kpiCard, { marginRight: 8 }]}>
            <View style={[styles.kpiAccent, { backgroundColor: COLORS.emerald }]} />
            <View style={styles.kpiBody}>
              <Text style={styles.kpiLabel}>Total Income</Text>
              <TotalsStack
                totals={report.incomeTotals}
                fallbackCurrency={report.defaultCurrency}
                positiveColor={COLORS.emerald}
              />
              <Text style={styles.kpiHint}>
                {report.incomeCount} {report.incomeCount === 1 ? 'deposit' : 'deposits'}
              </Text>
            </View>
          </View>

          <View style={[styles.kpiCard, { marginRight: 8 }]}>
            <View style={[styles.kpiAccent, { backgroundColor: COLORS.lilac }]} />
            <View style={styles.kpiBody}>
              <Text style={styles.kpiLabel}>Refunds</Text>
              <TotalsStack
                totals={report.refundTotals}
                fallbackCurrency={report.defaultCurrency}
                positiveColor={COLORS.lilac}
              />
              <Text style={styles.kpiHint}>
                {report.refundCount} {report.refundCount === 1 ? 'refund' : 'refunds'}
              </Text>
            </View>
          </View>

          <View style={styles.kpiCard}>
            <View
              style={[
                styles.kpiAccent,
                { backgroundColor: netPositive ? COLORS.ink : COLORS.dangerText },
              ]}
            />
            <View style={styles.kpiBody}>
              <Text style={styles.kpiLabel}>Net Cash Flow</Text>
              <TotalsStack
                totals={report.netTotals}
                fallbackCurrency={report.defaultCurrency}
                signed
                positiveColor={COLORS.emerald}
                negativeColor={COLORS.dangerText}
              />
              <Text style={styles.kpiHint}>
                {report.savingsRatePct !== null
                  ? `${report.savingsRatePct.toFixed(1)}% savings rate`
                  : 'Income + refunds - spend'}
              </Text>
            </View>
          </View>
        </View>

        {/* 3. Executive Insights Bar */}
        <View style={styles.insightsRow} wrap={false}>
          <View style={[styles.insightTile, { marginRight: 8 }]}>
            <Text style={styles.insightEyebrow}>Top Category</Text>
            {report.topCategory ? (
              <>
                <Text style={styles.insightPrimary}>
                  {truncateLabel(report.topCategory.label, 20)} -{' '}
                  {formatPdfMoney(report.topCategory.amount, report.topCategory.currency)}
                </Text>
                <Text style={styles.insightSub}>{report.topCategory.detail}</Text>
              </>
            ) : (
              <>
                <Text style={styles.insightPrimary}>No category spend</Text>
                <Text style={styles.insightSub}>0 expenses in {report.chartCurrency}</Text>
              </>
            )}
          </View>

          <View style={[styles.insightTile, { marginRight: 8 }]}>
            <Text style={styles.insightEyebrow}>Largest Expense</Text>
            {report.largestExpense ? (
              <>
                <Text style={styles.insightPrimary}>
                  {formatPdfMoney(
                    report.largestExpense.amount,
                    report.largestExpense.currency
                  )}{' '}
                  - {truncateLabel(report.largestExpense.label, 24)}
                </Text>
                <Text style={styles.insightSub}>{report.largestExpense.detail}</Text>
              </>
            ) : (
              <>
                <Text style={styles.insightPrimary}>None recorded</Text>
                <Text style={styles.insightSub}>No expense items in period</Text>
              </>
            )}
          </View>

          <View style={styles.insightTile}>
            <Text style={styles.insightEyebrow}>
              {isWeekly ? 'Daily Pace' : 'Activity Mix'}
            </Text>
            {isWeekly ? (
              <>
                <Text style={styles.insightPrimary}>
                  {formatPdfMoney(report.averageDailyExpense, report.chartCurrency)} / day
                </Text>
                <Text style={styles.insightSub}>
                  Active spend on {report.activeSpendDays} of 7 days
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.insightPrimary}>
                  {report.expenseCount} exp / {report.incomeCount + report.refundCount} in
                </Text>
                <Text style={styles.insightSub}>
                  {report.transferCount}{' '}
                  {report.transferCount === 1 ? 'transfer' : 'transfers'} excluded from spend
                </Text>
              </>
            )}
          </View>
        </View>

        {/* 4. Charts & Bars Section */}
        {isWeekly ? (
          <>
            <WeeklyGroupedBarChart report={report} />

            <View style={styles.twoColRow} wrap={false}>
              <View style={[styles.chartCard, styles.twoColLeft]}>
                <CategoryDonutSection report={report} title="Category Mix" />
              </View>
              <View style={[styles.chartCard, styles.twoColRight]}>
                <CategoryHorizontalBars
                  report={report}
                  title="Top Categories"
                  maxItems={5}
                  maxNameChars={18}
                />
              </View>
            </View>

            <View wrap={false}>
              <View style={styles.sectionHeadingRow}>
                <Text style={styles.sectionHeading}>Daily Breakdown (Mon - Sun)</Text>
                <View style={styles.countChip}>
                  <Text style={styles.countChipText}>{report.chartCurrency}</Text>
                </View>
              </View>
              <WeeklyDailyBreakdownTable report={report} />
            </View>
          </>
        ) : (
          <>
            <View style={styles.twoColRow} wrap={false}>
              <View style={[styles.chartCard, styles.twoColLeft]}>
                <CategoryDonutSection report={report} title="Spending by Category" />
              </View>
              <View style={[styles.chartCard, styles.twoColRight]}>
                <DailyCashflowBarChart report={report} />
              </View>
            </View>

            <View style={styles.chartCard} wrap={false}>
              <CategoryHorizontalBars
                report={report}
                title="Category Breakdown Bars"
                maxItems={8}
                maxNameChars={34}
              />
            </View>
          </>
        )}

        {/* 5. Detailed Transaction Ledger Table */}
        <View style={styles.sectionHeadingRow} minPresenceAhead={60}>
          <Text style={styles.sectionHeading}>Transaction Ledger</Text>
          <View style={styles.countChip}>
            <Text style={styles.countChipText}>
              {report.rows.length} {report.rows.length === 1 ? 'entry' : 'entries'}
            </Text>
          </View>
        </View>

        <View style={styles.tableContainer}>
          <View style={styles.tableHeader}>
            {showDateCol && (
              <Text style={[styles.tableHeaderText, { width: 50 }]}>Date</Text>
            )}
            <Text style={[styles.tableHeaderText, { flex: 2.1, paddingRight: 8 }]}>
              Description
            </Text>
            <Text style={[styles.tableHeaderText, { flex: 1.15, paddingRight: 8 }]}>
              Category
            </Text>
            <Text style={[styles.tableHeaderText, { flex: 0.9, paddingRight: 8 }]}>
              Account
            </Text>
            <Text style={[styles.tableHeaderText, { width: 58 }]}>Type</Text>
            <Text style={[styles.tableHeaderText, { width: 88, textAlign: 'right' }]}>
              Amount
            </Text>
          </View>

          {report.rows.length > 0 ? (
            report.rows.map((row, idx) => {
              const badge = kindBadgeStyle(row.kind);
              const signedPrefix =
                row.kind === 'expense'
                  ? '-'
                  : row.kind === 'income' || row.kind === 'refund'
                    ? '+'
                    : '';
              const amountColor =
                row.kind === 'income'
                  ? COLORS.emerald
                  : row.kind === 'refund'
                    ? COLORS.lilac
                    : row.kind === 'transfer'
                      ? COLORS.slateText
                      : COLORS.ink;

              return (
                <View
                  key={row.id}
                  wrap={false}
                  style={[
                    styles.tableRow,
                    { backgroundColor: idx % 2 === 1 ? COLORS.rowAlt : COLORS.card },
                  ]}
                >
                  {showDateCol && (
                    <Text style={[styles.cellText, { width: 50, color: COLORS.muted }]}>
                      {row.dateShort}
                    </Text>
                  )}

                  <View style={{ flex: 2.1, paddingRight: 8 }}>
                    <Text style={styles.cellBold}>{row.description}</Text>
                    {row.subtext ? (
                      <Text style={styles.cellSub}>{row.subtext}</Text>
                    ) : null}
                  </View>

                  <View
                    style={{
                      flex: 1.15,
                      paddingRight: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: row.categoryColor,
                        marginRight: 5,
                        flexShrink: 0,
                      }}
                    />
                    <Text style={[styles.cellText, { flex: 1 }]}>
                      {row.categoryName}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.cellText,
                      { flex: 0.9, paddingRight: 8, color: COLORS.muted },
                    ]}
                  >
                    {row.accountName}
                  </Text>

                  <View style={{ width: 58 }}>
                    <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.typeBadgeText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.cellBold,
                      { width: 88, textAlign: 'right', color: amountColor },
                    ]}
                  >
                    {signedPrefix}
                    {formatPdfMoney(row.amount, row.currency)}
                  </Text>
                </View>
              );
            })
          ) : (
            <View style={[styles.tableRow, { justifyContent: 'center', paddingVertical: 16 }]}>
              <Text style={{ fontSize: 8.5, color: COLORS.muted }}>
                No transactions recorded for this {isWeekly ? 'week' : 'day'}.
              </Text>
            </View>
          )}

          <View style={styles.tableFooter} wrap={false}>
            <Text style={styles.cellBold}>
              Summary ({report.transactionCount}{' '}
              {report.transactionCount === 1 ? 'transaction' : 'transactions'})
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {report.netTotals.length > 0 ? (
                report.netTotals.map((item, idx) => (
                  <Text
                    key={`ftr-${item.currency}`}
                    style={[
                      styles.cellBold,
                      {
                        color:
                          item.amount >= 0 ? COLORS.emerald : COLORS.dangerText,
                        marginLeft: idx === 0 ? 0 : 10,
                      },
                    ]}
                  >
                    Net: {formatPdfMoney(item.amount, item.currency, { signed: true })}
                  </Text>
                ))
              ) : (
                <Text style={styles.cellBold}>
                  Net: {formatPdfMoney(0, report.defaultCurrency)}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* 6. Fixed Running Page Footer */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Peeko - Personal Finance Report</Text>
          <Text style={styles.footerText}>{report.periodLabel}</Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
