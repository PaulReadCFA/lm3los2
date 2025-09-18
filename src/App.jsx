import React, { useState, useMemo, useCallback } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList
} from "recharts";

// === Styling to mimic Excel defaults ===
const excelFont = { fontFamily: "Calibri, Segoe UI, Arial, Helvetica, sans-serif" };
const excelBlue = "#5B9BD5";   // Accent 1 (left-axis bars)
const excelOrange = "#D2691E"; // More accessible orange for CV bar and axis
const excelGrid = "#D9D9D9";   // Light gridlines
const excelAxis = "#595959";   // Axis text/line gray

// === Accessible Form Components ===
function FormField({ id, label, error, helpText, required, children, className = "" }) {
  return (
    <div className={`flex flex-col ${className}`}>
      <label htmlFor={id} className="text-sm font-medium mb-1" style={{ color: excelAxis }}>
        {label}
        {required && <span className="text-red-600 ml-1" aria-label="required">*</span>}
      </label>
      {helpText && (
        <div id={`${id}-help`} className="text-xs text-gray-600 mb-2">
          {helpText}
        </div>
      )}
      {children}
      {error && (
        <div 
          id={`${id}-error`} 
          className="text-sm text-red-600 mt-1 flex items-center" 
          role="alert"
          aria-live="polite"
        >
          <span className="mr-1">⚠</span>
          {error}
        </div>
      )}
    </div>
  );
}

function NumericInput({ id, value, onChange, error, placeholder, min, max, step = "any", ...props }) {
  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`rounded-lg border px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
        error ? 'border-red-500' : 'border-gray-300'
      }`}
      style={excelFont}
      aria-describedby={`${id}-help ${error ? `${id}-error` : ''}`}
      aria-invalid={error ? 'true' : 'false'}
      {...props}
    />
  );
}

// === Random Return Generation with Realistic Market Parameters ===
function generateRandomReturns(numPeriods = 372, targetReturn = 0.0005, baseVolatility = 0.012) {
  const returns = [];
  
  // Simulate realistic market conditions with some randomness
  // Sometimes bull market (mean > 0), sometimes bear market (mean < 0)
  const marketRegime = Math.random();
  let actualMean;
  
  if (marketRegime < 0.4) {
    // 40% chance: Bear market (negative mean)
    actualMean = -Math.abs(targetReturn) * (0.5 + Math.random() * 2); // -0.5x to -2.5x target
  } else if (marketRegime < 0.7) {
    // 30% chance: Bull market (positive mean > target)
    actualMean = Math.abs(targetReturn) * (1.2 + Math.random() * 1.8); // 1.2x to 3x target
  } else {
    // 30% chance: Neutral market (close to target, can be slightly positive or negative)
    actualMean = targetReturn * (0.8 + Math.random() * 0.4); // 0.8x to 1.2x target
  }
  
  // Volatility varies with market regime
  const volatility = baseVolatility * (0.8 + Math.random() * 0.6); // 80% to 140% of base volatility
  
  for (let i = 0; i < numPeriods; i++) {
    // Generate normally distributed returns using Box-Muller transform
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const returnValue = actualMean + (volatility * z);
    returns.push(returnValue);
  }
  
  return { returns, actualMean, actualVolatility: volatility };
}

function calculateRiskMeasures(returns, targetReturn) {
  const n = returns.length;
  const mean = returns.reduce((sum, r) => sum + r, 0) / n;
  
  // Range
  const range = Math.max(...returns) - Math.min(...returns);
  
  // Mean Absolute Deviation
  const mad = returns.reduce((sum, r) => sum + Math.abs(r - mean), 0) / n;
  
  // Sample Standard Deviation
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / (n - 1);
  const stdDev = Math.sqrt(variance);
  
  // Sample Downside Semideviation (only negative deviations from mean)
  const downSideDeviations = returns
    .filter(r => r < mean)
    .map(r => Math.pow(r - mean, 2));
  const downSideSemiDev = downSideDeviations.length > 0 
    ? Math.sqrt(downSideDeviations.reduce((sum, d) => sum + d, 0) / (n - 1))
    : 0;
  
  // Sample Target Demideviation (deviations below target)
  const targetDeviations = returns
    .filter(r => r < targetReturn)
    .map(r => Math.pow(r - targetReturn, 2));
  const targetDemiDev = targetDeviations.length > 0 
    ? Math.sqrt(targetDeviations.reduce((sum, d) => sum + d, 0) / (n - 1))
    : 0;
  
  // Coefficient of Variation
  const cv = mean !== 0 ? stdDev / mean : NaN;
  
  return {
    range,
    mad,
    stdDev,
    downSideSemiDev,
    targetDemiDev,
    cv,
    mean
  };
}

// === Dynamic Axis Calculation ===
function calculateCVAxisBounds(cvValue) {
  if (!Number.isFinite(cvValue)) {
    return { min: -20, max: 0, ticks: [0, -5, -10, -15, -20] };
  }
  
  const absCV = Math.abs(cvValue);
  const isNegative = cvValue < 0;
  
  // Add 30% padding to the absolute value
  const paddedValue = absCV * 1.3;
  
  // Round to nice numbers for axis bounds
  let axisLimit;
  let tickInterval;
  
  if (paddedValue <= 25) {
    axisLimit = Math.ceil(paddedValue / 5) * 5;
    tickInterval = 5;
  } else if (paddedValue <= 100) {
    axisLimit = Math.ceil(paddedValue / 10) * 10;
    tickInterval = 10;
  } else if (paddedValue <= 200) {
    axisLimit = Math.ceil(paddedValue / 20) * 20;
    tickInterval = 20;
  } else {
    axisLimit = Math.ceil(paddedValue / 50) * 50;
    tickInterval = 50;
  }
  
  // Generate ticks
  const ticks = [];
  if (isNegative) {
    // Negative CV: axis goes from 0 down to -axisLimit
    for (let i = 0; i >= -axisLimit; i -= tickInterval) {
      ticks.push(i);
    }
    return { min: -axisLimit, max: 0, ticks };
  } else {
    // Positive CV: axis goes from 0 up to +axisLimit
    for (let i = 0; i <= axisLimit; i += tickInterval) {
      ticks.push(i);
    }
    return { min: 0, max: axisLimit, ticks };
  }
}

// === Helper Functions ===
const parsePercentString = (s) => {
  if (!s || typeof s !== 'string') return NaN;
  const cleaned = s.trim().replace(/,/g, "");
  if (!cleaned) return NaN;
  
  if (cleaned.endsWith("%")) {
    const val = parseFloat(cleaned.slice(0, -1));
    return Number.isFinite(val) ? val / 100 : NaN;
  }
  
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : NaN;
};

const formatNumber = (v, decimals = 6) =>
  typeof v === "number" && Number.isFinite(v)
    ? v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : "N/A";

// === Initial baseline data (will be replaced by random generation) ===
const initialBars = [
  { measure: "Range", value: 0.07945793785603616, description: "Difference between highest and lowest returns" },
  { measure: "Mean Absolute Deviation", value: 0.00994079353190078, description: "Average of absolute deviations from the mean" },
  { measure: "Sample Standard Deviation", value: 0.012376069785273764, description: "Classic volatility measure (square root of variance)" },
  { measure: "Sample Downside Semideviation", value: 0.008524845196560599, description: "Standard deviation of negative returns only" },
  { measure: "Sample Target Demideviation", value: 0.00879710442907103, description: "Deviation below a specific target return" },
];

const baselineCVPct = -17.180172686544516;

// === Custom Components ===
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="rounded-lg border bg-white p-3 shadow-lg max-w-xs" style={excelFont}>
      <div className="text-sm font-medium mb-2" style={{ color: excelAxis }}>
        {label}
      </div>
      {payload.map((p, index) => (
        <div key={index} className="text-sm">
          <span style={{ color: p.color }}>■</span>
          <span className="ml-2">
            {p.name}: {typeof p.value === "number" ? formatNumber(p.value) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

// === Main Component ===
export default function AccessibleLM3LOS2Chart() {
  const [targetPctInput, setTargetPctInput] = useState("0.0500%");
  const [bars, setBars] = useState(initialBars);
  const [showDataTable, setShowDataTable] = useState(false);
  const [errors, setErrors] = useState({});
  const [currentReturns, setCurrentReturns] = useState(null);
  const [cvPct, setCvPct] = useState(baselineCVPct);
  const [simulationCount, setSimulationCount] = useState(1);
  const [marketRegime, setMarketRegime] = useState("");

  // Input validation
  const validateInputs = useCallback((input) => {
    const newErrors = {};
    const targetDecimal = parsePercentString(input);
    
    if (!input.trim()) {
      newErrors.target = "Target return is required";
    } else if (!Number.isFinite(targetDecimal)) {
      newErrors.target = "Please enter a valid percentage (e.g., 0.0500% for 5% annual target)";
    } else if (targetDecimal === 0) {
      newErrors.target = "Target return cannot be zero (would make CV infinite)";
    } else if (Math.abs(targetDecimal) > 0.005) {
      newErrors.target = "Daily target return must be between -0.5% and +0.5% (-0.005 to +0.005)";
    } else if (Math.abs(targetDecimal) < 0.00001) {
      newErrors.target = "Daily target return too small - enter at least 0.001%";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, []);

  const handleTargetChange = useCallback((e) => {
    setTargetPctInput(e.target.value);
    setErrors({}); // Clear errors on input change
  }, []);

  // Generate completely new simulation data
  const generateNewSimulation = useCallback(() => {
    if (!validateInputs(targetPctInput)) return;

    const targetDecimal = parsePercentString(targetPctInput);
    
    // Generate new random return series with realistic market conditions
    const { returns, actualMean, actualVolatility } = generateRandomReturns(372, targetDecimal);
    const measures = calculateRiskMeasures(returns, targetDecimal);
    
    // Determine market regime based on actual mean vs target
    let regime;
    if (measures.mean < -Math.abs(targetDecimal) * 0.3) {
      regime = "Bear Market 🐻";
    } else if (measures.mean > Math.abs(targetDecimal) * 1.1) {
      regime = "Bull Market 🐂";
    } else {
      regime = "Neutral Market ⚖️";
    }
    
    // Update all risk measures with newly calculated values
    const newBars = [
      { measure: "Range", value: measures.range, description: "Difference between highest and lowest returns" },
      { measure: "Mean Absolute Deviation", value: measures.mad, description: "Average of absolute deviations from the mean" },
      { measure: "Sample Standard Deviation", value: measures.stdDev, description: "Classic volatility measure (square root of variance)" },
      { measure: "Sample Downside Semideviation", value: measures.downSideSemiDev, description: "Standard deviation of negative returns only" },
      { measure: "Sample Target Demideviation", value: measures.targetDemiDev, description: "Deviation below a specific target return" },
    ];

    setBars(newBars);
    setCvPct(measures.cv);
    setCurrentReturns(returns);
    setMarketRegime(regime);
    setSimulationCount(prev => prev + 1);
  }, [targetPctInput, validateInputs]);

  // Update measures when target changes (without generating new data)
  React.useEffect(() => {
    if (!currentReturns || !targetPctInput) return;
    
    // Quick validation check
    const targetDecimal = parsePercentString(targetPctInput);
    if (!Number.isFinite(targetDecimal) || targetDecimal === 0 || Math.abs(targetDecimal) > 0.005) {
      return; // Skip update if invalid
    }
    
    const measures = calculateRiskMeasures(currentReturns, targetDecimal);
    
    const newBars = [
      { measure: "Range", value: measures.range, description: "Difference between highest and lowest returns" },
      { measure: "Mean Absolute Deviation", value: measures.mad, description: "Average of absolute deviations from the mean" },
      { measure: "Sample Standard Deviation", value: measures.stdDev, description: "Classic volatility measure (square root of variance)" },
      { measure: "Sample Downside Semideviation", value: measures.downSideSemiDev, description: "Standard deviation of negative returns only" },
      { measure: "Sample Target Demideviation", value: measures.targetDemiDev, description: "Deviation below a specific target return" },
    ];
    
    setBars(newBars);
  }, [targetPctInput, currentReturns]);

  // Initialize with first simulation on component mount
  React.useEffect(() => {
    if (simulationCount === 1) {
      generateNewSimulation();
    }
  }, [generateNewSimulation, simulationCount]);

  // Calculate dynamic CV axis bounds
  const cvAxisBounds = useMemo(() => {
    return calculateCVAxisBounds(cvPct);
  }, [cvPct]);

  // Chart data
  const composedData = useMemo(() => [
    ...bars,
    { 
      measure: "Coefficient of Variation", 
      value: null, 
      cvScaled: cvPct, // Use CV directly, no artificial scaling
      description: "Risk per unit of return (standard deviation divided by mean return)"
    },
  ], [bars, cvPct]);

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6" style={excelFont}>
      {/* Skip Links */}
      <div className="sr-only">
        <a href="#main-controls" className="focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded">
          Skip to main controls
        </a>
        <a href="#chart-section" className="focus:not-sr-only focus:absolute focus:top-2 focus:left-32 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded">
          Skip to chart
        </a>
        <a href="#data-table" className="focus:not-sr-only focus:absolute focus:top-2 focus:left-64 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded">
          Skip to data table
        </a>
      </div>

      {/* Header */}
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-2" style={{ color: excelAxis }}>
          Measures of Return Dispersion Calculator
        </h1>
        <p className="text-sm text-gray-600">
          Interactive Monte Carlo simulation demonstrating risk measures across different market conditions. 
          Each simulation generates 372 random daily returns representing bull markets (positive mean returns), 
          bear markets (negative mean returns), or neutral markets (returns near your target).
          Based on CFA Institute Quantitative Methods Learning Module 3, Learning Outcome Statement 2.
        </p>
      </header>

      {/* Main Controls */}
      <section id="main-controls" className="mb-6">
        <div className="bg-white rounded-lg border p-4 shadow-sm">
          <h2 className="text-lg font-semibold mb-4" style={{ color: excelAxis }}>
            Input Parameters
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <FormField
              id="target-input"
              label="Daily Target Return"
              error={errors.target}
              helpText="Enter your target daily return (-0.5% to +0.5%). Only Target Demideviation changes as you type - try -0.1%, 0%, +0.1%, +0.3%"
              required
              className="md:col-span-1"
            >
              <NumericInput
                id="target-input"
                value={targetPctInput}
                onChange={handleTargetChange}
                error={errors.target}
                placeholder="0.0500%"
              />
            </FormField>
            
            <button
              onClick={generateNewSimulation}
              disabled={Object.keys(errors).length > 0}
              className="rounded-lg bg-blue-600 px-4 py-2 text-white shadow hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-gray-400 disabled:cursor-not-allowed"
              aria-describedby="generate-help"
            >
              🎲 Generate New Simulation
            </button>
            <div id="generate-help" className="sr-only">
              Generates completely new random return data and recalculates all risk measures, simulating a different market scenario
            </div>
            
            <div className="text-sm bg-blue-50 p-2 rounded" style={{ color: excelAxis }}>
              <div className="font-medium">Current Results:</div>
              <div>CV: {cvPct.toFixed(2)} {cvPct > 0 ? "(Positive)" : cvPct < 0 ? "(Negative)" : ""}</div>
              <div className="text-xs text-gray-600">Simulation #{simulationCount}</div>
              <div className="text-xs font-medium text-blue-700">{marketRegime || "Click Generate to start"}</div>
              <div className="text-xs text-gray-500">Axis: {cvAxisBounds.min} to {cvAxisBounds.max}</div>
              <div className="text-xs text-orange-600 mt-1">
                <strong>Target Demideviation:</strong> {formatNumber(bars.find(b => b.measure === "Sample Target Demideviation")?.value || 0, 4)}
              </div>
            </div>
          </div>
          {/* Quick Test Suggestions */}
          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="text-sm text-yellow-800">
              <strong>💡 Try these target values to see Target Demideviation change:</strong>
              <div className="flex flex-wrap gap-2 mt-2">
                <button 
                  onClick={() => setTargetPctInput("-0.2%")} 
                  className="px-2 py-1 bg-yellow-200 hover:bg-yellow-300 rounded text-xs"
                >
                  -0.2%
                </button>
                <button 
                  onClick={() => setTargetPctInput("0%")} 
                  className="px-2 py-1 bg-yellow-200 hover:bg-yellow-300 rounded text-xs"
                >
                  0%
                </button>
                <button 
                  onClick={() => setTargetPctInput("0.1%")} 
                  className="px-2 py-1 bg-yellow-200 hover:bg-yellow-300 rounded text-xs"
                >
                  0.1%
                </button>
                <button 
                  onClick={() => setTargetPctInput("0.3%")} 
                  className="px-2 py-1 bg-yellow-200 hover:bg-yellow-300 rounded text-xs"
                >
                  0.3%
                </button>
              </div>
              <div className="text-xs mt-2 text-yellow-700">
                Only the <strong>Target Demideviation</strong> bar should change - the others depend only on the actual return data!
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What Changes Explanation */}
      <section className="mb-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <h3 className="font-semibold text-amber-800 mb-2">📊 What Changes When You Adjust Your Target?</h3>
          <div className="text-sm text-amber-700 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <strong className="text-green-700">✅ Changes with Target:</strong>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li><strong>Target Demideviation</strong> - measures returns below your target</li>
              </ul>
            </div>
            <div>
              <strong className="text-blue-700">🔒 Stays the Same:</strong>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Range, MAD, Std Dev (depend only on actual returns)</li>
                <li>Downside Semideviation (uses mean, not target)</li>
                <li>Coefficient of Variation (uses mean, not target)</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Chart Section */}
      <section id="chart-section" className="mb-6">
        <div className="bg-white rounded-lg border p-4 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold" id="chart-title" style={{ color: excelAxis }}>
              Risk Measure Visualization
            </h2>
            <button
              onClick={() => setShowDataTable(!showDataTable)}
              className="text-sm px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded border focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-expanded={showDataTable}
              aria-controls="data-table-section"
            >
              {showDataTable ? 'Hide' : 'Show'} Data Table
            </button>
          </div>

          <div 
            className="h-96 sm:h-[520px]" 
            role="img" 
            aria-labelledby="chart-title" 
            aria-describedby="chart-description"
          >
            <div className="sr-only">
              <p id="chart-description">
                Bar chart showing six measures of return dispersion. Five measures (Range, Mean Absolute Deviation, 
                Sample Standard Deviation, Sample Downside Semideviation, and Sample Target Demideviation) are 
                displayed as blue bars using the left "Return Dispersion" axis. The Coefficient of Variation is shown as an orange 
                bar using the right "Coefficient of Variation" axis (currently ranging from {cvAxisBounds.min} to {cvAxisBounds.max}) with matching orange axis labels. Current coefficient of variation is {cvPct.toFixed(2)}. CV can be negative when mean returns are negative.
              </p>
            </div>

            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart 
                data={composedData} 
                margin={{ top: 20, right: 60, bottom: 60, left: 20 }}
              >
                <CartesianGrid stroke={excelGrid} strokeDasharray="3 3" />
                <XAxis
                  dataKey="measure"
                  interval={0}
                  tick={{ ...excelFont, fontSize: 11, fill: excelAxis }}
                  angle={-15}
                  textAnchor="end"
                  height={80}
                  stroke={excelAxis}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ ...excelFont, fontSize: 11, fill: excelAxis }}
                  tickFormatter={(v) => formatNumber(v, 3)}
                  width={80}
                  stroke={excelAxis}
                  label={{ 
                    value: 'Return Dispersion', 
                    angle: -90, 
                    position: 'insideLeft',
                    style: { textAnchor: 'middle', fill: excelAxis }
                  }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[cvAxisBounds.min, cvAxisBounds.max]}
                  ticks={cvAxisBounds.ticks}
                  tick={{ ...excelFont, fontSize: 11, fill: excelOrange }}
                  width={60}
                  stroke={excelOrange}
                  label={{ 
                    value: 'Coefficient of Variation', 
                    angle: 90, 
                    position: 'insideRight',
                    style: { textAnchor: 'middle', fill: excelOrange }
                  }}
                />
                
                <Tooltip content={<CustomTooltip />} />
                
                <Bar yAxisId="left" dataKey="value" name="Dispersion Measure" fill={excelBlue}>
                  <LabelList 
                    dataKey="value" 
                    formatter={(v) => formatNumber(v)} 
                    position="top" 
                    style={{ fontSize: 10, ...excelFont, fill: excelAxis }} 
                  />
                </Bar>
                
                <Bar yAxisId="right" dataKey="cvScaled" name="Coefficient of Variation" fill={excelOrange}>
                  <LabelList 
                    dataKey="cvScaled" 
                    position="top" 
                    formatter={(v) => typeof v === 'number' ? v.toFixed(1) : ''} 
                    style={{ fontSize: 10, ...excelFont, fill: excelOrange }} 
                  />
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap gap-6 text-sm" style={{ color: excelAxis }}>
            <div className="flex items-center">
              <div className="w-4 h-4 rounded mr-2" style={{ backgroundColor: excelBlue }}></div>
              <span>Return Dispersion Measures (left axis)</span>
            </div>
            <div className="flex items-center">
              <div className="w-4 h-4 rounded mr-2" style={{ backgroundColor: excelOrange }}></div>
              <span>Coefficient of Variation (right axis: {cvAxisBounds.min} to {cvAxisBounds.max})</span>
            </div>
          </div>
        </div>
      </section>

      {/* Accessible Data Table (always present for screen readers) */}
      <div className="sr-only">
        <h3>Risk Measure Data Table</h3>
        <table>
          <caption>
            Complete data for all risk measures including current values and descriptions
          </caption>
          <thead>
            <tr>
              <th scope="col">Risk Measure</th>
              <th scope="col">Value</th>
              <th scope="col">Description</th>
            </tr>
          </thead>
          <tbody>
            {composedData.map((item, index) => (
              <tr key={index}>
                <th scope="row">{item.measure}</th>
                <td>
                  {item.measure === "Coefficient of Variation" 
                    ? cvPct.toFixed(2)
                    : formatNumber(item.value)
                  }
                </td>
                <td>{item.description || "Statistical measure of return dispersion"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visible Data Table (toggleable) */}
      {showDataTable && (
        <section id="data-table-section" className="mb-6">
          <div className="bg-white rounded-lg border p-4 shadow-sm">
            <h3 className="text-lg font-semibold mb-4" style={{ color: excelAxis }}>
              Detailed Risk Measure Data
            </h3>
            
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <caption className="text-left text-xs text-gray-600 mb-2 sr-only">
                  Complete breakdown of all risk measures with current calculated values
                </caption>
                <thead>
                  <tr className="bg-gray-50">
                    <th scope="col" className="border border-gray-300 px-3 py-2 text-left font-semibold">
                      Risk Measure
                    </th>
                    <th scope="col" className="border border-gray-300 px-3 py-2 text-right font-semibold">
                      Current Value
                    </th>
                    <th scope="col" className="border border-gray-300 px-3 py-2 text-left font-semibold">
                      Description
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {composedData.map((item, index) => (
                    <tr key={index} className="hover:bg-gray-25">
                      <th scope="row" className="border border-gray-300 px-3 py-2 font-semibold bg-gray-50 text-left">
                        {item.measure}
                      </th>
                      <td className="border border-gray-300 px-3 py-2 text-right font-mono">
                        {item.measure === "Coefficient of Variation" 
                          ? cvPct.toFixed(2)
                          : formatNumber(item.value)
                        }
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-sm">
                        {item.description || "Statistical measure of return dispersion"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Educational Context */}
      <section className="bg-blue-50 rounded-lg p-4 text-sm">
        <h3 className="font-semibold mb-2" style={{ color: excelAxis }}>
          About Risk Dispersion Measures
        </h3>
        <div className="space-y-2 text-gray-700">
          <p>
            <strong>Target-Specific Learning:</strong> Only Target Demideviation changes when you adjust your target return. 
            This teaches the difference between absolute risk measures (based on actual data) and target-relative measures 
            (based on your benchmark).
          </p>
          <p>
            <strong>Realistic Input Bounds:</strong> Daily returns are limited to ±0.5% (realistic range). 
            Use the quick-test buttons to see dramatic Target Demideviation changes.
          </p>
          <p>
            <strong>Market Simulation:</strong> Each simulation randomly generates one of three market regimes - 
            Bull Markets 🐂 (positive CV), Bear Markets 🐻 (negative CV), or Neutral Markets ⚖️ (CV near zero).
          </p>
          <p>
            <strong>Dynamic Visualization:</strong> The CV axis automatically adjusts to fit the data range, 
            ensuring optimal visibility whether CV is positive (bull markets) or negative (bear markets).
          </p>
          <p>
            <strong>CFA Context:</strong> Understanding which risk measures depend on your chosen benchmark vs. 
            market conditions is fundamental to portfolio theory and performance evaluation.
          </p>
        </div>
      </section>

      {/* Technical Notes */}
      <footer className="mt-6 p-3 bg-gray-50 rounded text-xs text-gray-600">
        <p>
          <strong>Technical Note:</strong> Each simulation generates 372 normally distributed daily returns representing 
          realistic market conditions: 40% bear markets (negative mean), 30% bull markets (positive mean > target), 
          30% neutral markets (mean ≈ target). Daily targets limited to ±0.5% for realism. 
          Target Demideviation = √(Σ(returns below target)²/n-1), the only measure that changes with your benchmark.
        </p>
      </footer>
    </div>
  );
}