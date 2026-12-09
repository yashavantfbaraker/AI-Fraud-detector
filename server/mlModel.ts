/**
 * FraudGuard AI — Isolation Forest Machine Learning Engine
 *
 * Implements the Liu, Ting, and Zhou (2008) Isolation Forest algorithm for
 * real-time unsupervised anomaly detection on financial transactions.
 *
 * Five behavioral & contextual features analyzed per transaction:
 *  1. log_amount:          ln(1 + transaction amount in USD)
 *  2. tx_frequency_1h:     customer transaction count in the trailing 60 minutes
 *  3. distance_km:         geodesic distance from customer home location (km)
 *  4. spend_deviation:     amount / customer baseline average spend
 *  5. merchant_risk_index: historical chargeback/fraud risk for merchant category (0..1)
 */

export type RiskLevel = 'Low Risk' | 'Medium Risk' | 'High Risk';
export type TransactionStatus = 'Approved' | 'Flagged' | 'Blocked' | 'Reviewed';

export interface TransactionFeatures {
  amount: number;
  txFrequency1h: number;
  distanceKm: number;
  avgCustomerSpend: number;
  merchantRiskIndex: number;
  merchantCategory: string;
  location: string;
  homeLocation: string;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  impact: number; // 0-100 relative anomaly contribution
  observed: string;
  baseline: string;
}

export interface PredictionResult {
  isolationScore: number; // Raw s(x, n) in (0, 1)
  avgPathLength: number;  // E(h(x)) across ensemble trees
  riskScore: number;      // Calibrated 0..100 integer
  riskLevel: RiskLevel;
  recommendedStatus: TransactionStatus;
  anomalyReasons: string[];
  featureContributions: FeatureContribution[];
}

interface ITreeNode {
  size: number;
  splitFeature: number;
  splitValue: number;
  left: ITreeNode | null;
  right: ITreeNode | null;
}

const EULER_MASCHERONI = 0.5772156649;

/** Deterministic Mulberry32 PRNG for reproducible forest training */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller normal random variable */
function sampleNormal(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

/** Average path length of unsuccessful search in a Binary Search Tree of size n */
function averagePathLengthC(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  const harmonic = Math.log(n - 1) + EULER_MASCHERONI;
  return 2.0 * harmonic - (2.0 * (n - 1)) / n;
}

/** Build a single Isolation Tree recursively */
function buildITree(
  samples: number[][],
  depth: number,
  maxDepth: number,
  rng: () => number
): ITreeNode {
  const n = samples.length;
  if (depth >= maxDepth || n <= 1) {
    return { size: n, splitFeature: -1, splitValue: 0, left: null, right: null };
  }

  const numFeatures = samples[0].length;
  // Pick a non-constant feature randomly
  const candidateFeatures = [0, 1, 2, 3, 4].sort(() => rng() - 0.5);

  for (const featureIdx of candidateFeatures) {
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < n; i++) {
      const val = samples[i][featureIdx];
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
    if (maxVal - minVal > 1e-9 && featureIdx < numFeatures) {
      const splitVal = minVal + rng() * (maxVal - minVal);
      const leftSamples: number[][] = [];
      const rightSamples: number[][] = [];
      for (let i = 0; i < n; i++) {
        if (samples[i][featureIdx] < splitVal) {
          leftSamples.push(samples[i]);
        } else {
          rightSamples.push(samples[i]);
        }
      }
      return {
        size: n,
        splitFeature: featureIdx,
        splitValue: splitVal,
        left: buildITree(leftSamples, depth + 1, maxDepth, rng),
        right: buildITree(rightSamples, depth + 1, maxDepth, rng),
      };
    }
  }

  return { size: n, splitFeature: -1, splitValue: 0, left: null, right: null };
}

/** Compute path length h(x) for one sample in an Isolation Tree */
function computePathLength(x: number[], node: ITreeNode, currentDepth: number): number {
  if (node.splitFeature === -1 || node.left === null || node.right === null) {
    return currentDepth + averagePathLengthC(node.size);
  }
  if (x[node.splitFeature] < node.splitValue) {
    return computePathLength(x, node.left, currentDepth + 1);
  }
  return computePathLength(x, node.right, currentDepth + 1);
}

/** Feature statistics from the training baseline for feature attribution */
interface BaselineStats {
  means: number[];
  stds: number[];
}

export class IsolationForestEngine {
  public readonly nEstimators: number;
  public readonly maxSamples: number;
  public readonly trainingSampleCount: number;
  public readonly trainedAt: string;

  private readonly trees: ITreeNode[];
  private readonly cSubsample: number;
  private readonly stats: BaselineStats;

  constructor(nEstimators = 128, maxSamples = 256, seed = 20260417) {
    this.nEstimators = nEstimators;
    this.maxSamples = maxSamples;
    this.trainedAt = new Date().toISOString();

    const rng = createSeededRng(seed);
    const trainingData = this.generateBaselineTrainingData(720, rng);
    this.trainingSampleCount = trainingData.length;
    this.stats = this.computeStats(trainingData);
    this.cSubsample = averagePathLengthC(this.maxSamples);

    const maxDepth = Math.ceil(Math.log2(this.maxSamples));
    this.trees = [];

    for (let t = 0; t < this.nEstimators; t++) {
      const subsample = this.drawSubsample(trainingData, this.maxSamples, rng);
      this.trees.push(buildITree(subsample, 0, maxDepth, rng));
    }
  }

  /**
   * Generates a realistic baseline distribution of normal banking transactions
   * (plus ~3% mild edge-case noise, consistent with Isolation Forest contamination=0.05)
   */
  private generateBaselineTrainingData(count: number, rng: () => number): number[][] {
    const rows: number[][] = [];
    for (let i = 0; i < count; i++) {
      const isMildEdge = rng() < 0.04;
      const normalAmount = isMildEdge
        ? Math.max(15, sampleNormal(rng, 480, 180))
        : Math.max(4, Math.exp(sampleNormal(rng, 4.15, 0.88)) - 1); // ~$15-$350 typical

      const txFrequency1h = isMildEdge
        ? Math.min(4, Math.max(1, Math.round(sampleNormal(rng, 2.5, 0.8))))
        : Math.min(3, Math.max(1, Math.round(Math.abs(sampleNormal(rng, 1.2, 0.55)))));

      const distanceKm = isMildEdge
        ? Math.max(0, sampleNormal(rng, 180, 90))
        : Math.max(0, Math.abs(sampleNormal(rng, 14, 18)));

      const spendDeviation = isMildEdge
        ? Math.max(0.4, sampleNormal(rng, 2.1, 0.6))
        : Math.max(0.15, Math.min(2.6, Math.abs(sampleNormal(rng, 1.0, 0.42))));

      const merchantRiskIndex = isMildEdge
        ? Math.min(0.48, Math.max(0.08, sampleNormal(rng, 0.34, 0.08)))
        : Math.min(0.36, Math.max(0.04, sampleNormal(rng, 0.16, 0.07)));

      rows.push([
        Math.log1p(normalAmount),
        txFrequency1h,
        Math.log1p(distanceKm),
        spendDeviation,
        merchantRiskIndex,
      ]);
    }
    return rows;
  }

  private drawSubsample(data: number[][], size: number, rng: () => number): number[][] {
    const indices = data.map((_, idx) => idx);
    for (let i = 0; i < size && i < indices.length; i++) {
      const j = i + Math.floor(rng() * (indices.length - i));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    return indices.slice(0, size).map((idx) => data[idx]);
  }

  private computeStats(data: number[][]): BaselineStats {
    const dims = data[0].length;
    const means = new Array<number>(dims).fill(0);
    const stds = new Array<number>(dims).fill(0);

    for (const row of data) {
      for (let d = 0; d < dims; d++) means[d] += row[d];
    }
    for (let d = 0; d < dims; d++) means[d] /= data.length;

    for (const row of data) {
      for (let d = 0; d < dims; d++) {
        const diff = row[d] - means[d];
        stds[d] += diff * diff;
      }
    }
    for (let d = 0; d < dims; d++) {
      stds[d] = Math.max(Math.sqrt(stds[d] / data.length), 1e-4);
    }
    return { means, stds };
  }

  private toFeatureVector(input: TransactionFeatures): number[] {
    const safeAvg = Math.max(input.avgCustomerSpend, 15);
    const spendDeviation = input.amount / safeAvg;
    return [
      Math.log1p(Math.max(0, input.amount)),
      Math.max(1, input.txFrequency1h),
      Math.log1p(Math.max(0, input.distanceKm)),
      spendDeviation,
      Math.min(1, Math.max(0, input.merchantRiskIndex)),
    ];
  }

  public predict(input: TransactionFeatures): PredictionResult {
    const x = this.toFeatureVector(input);
    let totalPath = 0;
    for (let t = 0; t < this.trees.length; t++) {
      totalPath += computePathLength(x, this.trees[t], 0);
    }
    const avgPathLength = totalPath / this.trees.length;
    const isolationScore = Math.pow(2, -avgPathLength / this.cSubsample);

    // Calibrate raw Isolation Forest score s(x) ~ [0.35, 0.85] -> 0..100 risk score
    // Normal inliers cluster near s = 0.42 - 0.51; anomalies isolate rapidly (s >= 0.56)
    const safeAvg = Math.max(input.avgCustomerSpend, 15);
    const spendRatio = input.amount / safeAvg;

    const zAmount = Math.max(0, (x[0] - this.stats.means[0]) / this.stats.stds[0]);
    const zVelocity = Math.max(0, (x[1] - this.stats.means[1]) / this.stats.stds[1]);
    const zDistance = Math.max(0, (x[2] - this.stats.means[2]) / this.stats.stds[2]);
    const zSpendDev = Math.max(0, (x[3] - this.stats.means[3]) / this.stats.stds[3]);
    const zMerchant = Math.max(0, (x[4] - this.stats.means[4]) / this.stats.stds[4]);

    // Primary score driven directly by Isolation Forest path depth ratio s(x)
    // Normal inliers cluster near s <= 0.54 (0..32); anomalies isolate rapidly (s >= 0.58)
    const baseIfScore = Math.max(0, (isolationScore - 0.41) / 0.38) * 62;
    const extremeSeverity =
      (zAmount > 2.0 ? Math.min(9, (zAmount - 2.0) * 3.0) : 0) +
      (zVelocity > 2.2 ? Math.min(10, (zVelocity - 2.2) * 3.2) : 0) +
      (zDistance > 2.2 ? Math.min(9, (zDistance - 2.2) * 2.5) : 0) +
      (zSpendDev > 2.2 ? Math.min(8, (zSpendDev - 2.2) * 1.8) : 0) +
      (zMerchant > 2.2 ? Math.min(9, (zMerchant - 2.2) * 2.2) : 0);

    const rawRisk = Math.round(Math.max(4, Math.min(99, baseIfScore + extremeSeverity)));

    let riskLevel: RiskLevel = 'Low Risk';
    let recommendedStatus: TransactionStatus = 'Approved';
    if (rawRisk >= 70) {
      riskLevel = 'High Risk';
      recommendedStatus = 'Blocked';
    } else if (rawRisk >= 40) {
      riskLevel = 'Medium Risk';
      recommendedStatus = 'Flagged';
    }

    const anomalyReasons: string[] = [];

    if (spendRatio >= 4.0) {
      anomalyReasons.push(
        `Spending deviation: $${input.amount.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} is ${spendRatio.toFixed(1)}x above customer baseline ($${safeAvg.toFixed(0)}).`
      );
    } else if (input.amount >= 1800) {
      anomalyReasons.push(
        `Unusual transaction amount: $${input.amount.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} exceeds normal ticket distribution.`
      );
    }

    if (input.txFrequency1h >= 4) {
      anomalyReasons.push(
        `High transaction velocity: ${input.txFrequency1h} transactions recorded within the last 60 minutes.`
      );
    }

    if (input.distanceKm >= 900) {
      anomalyReasons.push(
        `Unusual location pattern: ${input.location} is ${Math.round(
          input.distanceKm
        ).toLocaleString()} km from customer home (${input.homeLocation}).`
      );
    } else if (input.distanceKm >= 250) {
      anomalyReasons.push(
        `Out-of-region activity: ${input.location} (${Math.round(
          input.distanceKm
        ).toLocaleString()} km from ${input.homeLocation}).`
      );
    }

    if (input.merchantRiskIndex >= 0.60) {
      anomalyReasons.push(
        `High-risk merchant category: ${input.merchantCategory} (risk index ${input.merchantRiskIndex.toFixed(
          2
        )}).`
      );
    } else if (input.merchantRiskIndex >= 0.42 && rawRisk >= 40) {
      anomalyReasons.push(
        `Elevated merchant risk indicator for ${input.merchantCategory} (${input.merchantRiskIndex.toFixed(
          2
        )}).`
      );
    }

    if (anomalyReasons.length === 0 && rawRisk >= 40) {
      anomalyReasons.push(
        `Combined multi-feature isolation anomaly detected (score ${isolationScore.toFixed(
          3
        )}, avg tree depth ${avgPathLength.toFixed(2)}).`
      );
    }

    const normalizeImpact = (z: number) => Math.round(Math.min(100, Math.max(4, (z / 5.5) * 100)));

    const featureContributions: FeatureContribution[] = [
      {
        feature: 'amount',
        label: 'Transaction Amount',
        impact: normalizeImpact(zAmount),
        observed: `$${input.amount.toFixed(2)}`,
        baseline: `$${safeAvg.toFixed(2)} avg`,
      },
      {
        feature: 'velocity',
        label: '1h Velocity',
        impact: normalizeImpact(zVelocity),
        observed: `${input.txFrequency1h} tx/hr`,
        baseline: '1–2 tx/hr',
      },
      {
        feature: 'location',
        label: 'Geo Distance',
        impact: normalizeImpact(zDistance),
        observed: `${Math.round(input.distanceKm).toLocaleString()} km`,
        baseline: '< 50 km',
      },
      {
        feature: 'deviation',
        label: 'Spend Deviation',
        impact: normalizeImpact(zSpendDev),
        observed: `${spendRatio.toFixed(1)}x`,
        baseline: '0.5x–1.8x',
      },
      {
        feature: 'merchant',
        label: 'Merchant Risk',
        impact: normalizeImpact(zMerchant),
        observed: input.merchantRiskIndex.toFixed(2),
        baseline: '0.08–0.25',
      },
    ];

    return {
      isolationScore: Number(isolationScore.toFixed(4)),
      avgPathLength: Number(avgPathLength.toFixed(3)),
      riskScore: rawRisk,
      riskLevel,
      recommendedStatus,
      anomalyReasons,
      featureContributions,
    };
  }
}

export const isolationForest = new IsolationForestEngine(128, 256, 20260417);
