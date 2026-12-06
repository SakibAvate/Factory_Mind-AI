import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Factory,
  Gauge,
  LayoutDashboard,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Thermometer,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import "./App.css";

const API = "/api/v1";

type Reading = {
  id: number;
  entity_id: string;
  timestamp: string;
  metric: string;
  value: number;
  unit: string;
  is_anomaly: boolean;
};

type Anomaly = {
  id: number;
  sensor_reading_id: number;
  entity_id: string;
  timestamp: string;
  metric: string;
  value: number;
  unit: string;
  anomaly_score: number;
  history_count: number;
};

type HealthStatus = "healthy" | "warning" | "critical" | "unknown";
type StatusFilter = "all" | HealthStatus;
type AppPage = "overview" | "machines" | "anomalies" | "settings";

type MachineHealth = {
  entity_id: string;
  status: HealthStatus;
  message: string;
  latest_reading_at: string | null;
  readings_count: number;
  anomalies_last_hour: number;
  assessed_at: string;
};

type Machine = {
  id: string;
  health: MachineHealth | null;
  latest: Reading | null;
  readings: Reading[];
  anomalies: Anomaly[];
  isDemo?: boolean;
};

const statusLabels: Record<HealthStatus, string> = {
  healthy: "Healthy",
  warning: "Warning",
  critical: "Critical",
  unknown: "Unknown",
};

function formatDate(value?: string | null) {
  if (!value) return "No reading yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Invalid timestamp";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isTestMachine(entityId: string) {
  const id = entityId
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  return (
    id.startsWith("api_detection_") ||
    id.startsWith("health_test_") ||
    id.startsWith("test_machine_") ||
    id.startsWith("test_")
  );
}

function isDisplayableReading(reading: Reading) {
  const metric = String(reading.metric ?? "")
    .trim()
    .toLowerCase();
  const unit = String(reading.unit ?? "")
    .trim()
    .toLowerCase();

  // Hide known placeholder records, not valid numeric sensor readings.
  if (!metric || metric === "mse" || unit === "string" || !unit) {
    return false;
  }

  return (
    reading.value !== null &&
    reading.value !== undefined &&
    Number.isFinite(Number(reading.value))
  );
}

function displayMachineName(entityId: string) {
  const knownNames: Record<string, string> = {
    machine_001: "Machine 001",
    machine_01: "Machine 01",
    demo_press_01: "Demo · Press Line 01",
    demo_press_02: "Demo · Press Line 02",
    demo_motor_01: "Demo · Motor 01",
    demo_motor_02: "Demo · Motor 02",
    demo_pump_01: "Demo · Pump 01",
    demo_conveyor_01: "Demo · Conveyor 01",
    demo_compressor_01: "Demo · Compressor 01",
    demo_sensor_offline: "Demo · Offline Sensor",
  };

  return (
    knownNames[entityId] ??
    entityId
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function displayMetricName(metric?: string | null) {
  if (!metric) return "Sensor reading";
  const names: Record<string, string> = {
    temperature: "Temperature",
    vibration: "Vibration",
    pressure: "Pressure",
    humidity: "Humidity",
    rpm: "Rotational speed",
  };
  return (
    names[metric.toLowerCase()] ??
    metric.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function displayUnit(unit?: string | null) {
  if (!unit) return "";
  const normalized = unit.trim().toLowerCase();
  const units: Record<string, string> = {
    c: "°C",
    celsius: "°C",
    "°c": "°C",
    f: "°F",
    fahrenheit: "°F",
    "°f": "°F",
    rpm: "rpm",
    percent: "%",
    percentage: "%",
    "%": "%",
    kpa: "kPa",
    bar: "bar",
    psi: "psi",
    mm_s: "mm/s",
    "mm/s": "mm/s",
    hz: "Hz",
  };
  return units[normalized] ?? unit.trim();
}

function formatReadingValue(reading?: Reading | null) {
  if (!reading || !Number.isFinite(Number(reading.value))) return "—";
  const value = Number(reading.value);
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1");
  const unit = displayUnit(reading.unit);
  return unit ? `${formatted} ${unit}` : formatted;
}

function isTimestampInFuture(value?: string | null) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time > Date.now() + 5 * 60 * 1000;
}

// Use the same status rule in fleet rows, detail panel, and summary cards.
// A future-dated latest reading cannot be trusted as a current health assessment.
function getMachineStatus(machine: Machine): HealthStatus {
  if (isTimestampInFuture(machine.latest?.timestamp)) return "unknown";
  return machine.health?.status ?? "unknown";
}

function createDemoMachines(): Machine[] {
  const now = Date.now();
  const definitions: Array<{
    id: string;
    status: HealthStatus;
    metric: string;
    unit: string;
    values: number[];
    message: string;
    anomalyCount: number;
  }> = [
    {
      id: "demo_press_01",
      status: "healthy",
      metric: "temperature",
      unit: "C",
      values: [59, 60, 60.5, 60, 61, 60],
      message: "Recent readings are stable. No anomaly events detected.",
      anomalyCount: 0,
    },
    {
      id: "demo_press_02",
      status: "healthy",
      metric: "temperature",
      unit: "C",
      values: [63, 62.5, 63, 63.2, 62.8, 63],
      message: "Operating within its expected range.",
      anomalyCount: 0,
    },
    {
      id: "demo_motor_01",
      status: "healthy",
      metric: "vibration",
      unit: "mm/s",
      values: [2.1, 2.2, 2.0, 2.1, 2.2, 2.1],
      message: "Vibration levels are stable.",
      anomalyCount: 0,
    },
    {
      id: "demo_motor_02",
      status: "healthy",
      metric: "temperature",
      unit: "C",
      values: [66, 65.8, 66.1, 66.3, 66, 65.9],
      message: "Recent readings are stable. No anomaly events detected.",
      anomalyCount: 0,
    },
    {
      id: "demo_pump_01",
      status: "warning",
      metric: "temperature",
      unit: "C",
      values: [70, 71, 72, 83, 78, 80],
      message: "Temperature is elevated. Inspect cooling and load conditions.",
      anomalyCount: 1,
    },
    {
      id: "demo_conveyor_01",
      status: "warning",
      metric: "vibration",
      unit: "mm/s",
      values: [2.2, 2.3, 2.4, 5.8, 4.9, 4.6],
      message: "Vibration is above its usual range. Schedule an inspection.",
      anomalyCount: 2,
    },
    {
      id: "demo_compressor_01",
      status: "critical",
      metric: "temperature",
      unit: "C",
      values: [74, 78, 91, 108, 132, 148],
      message:
        "Multiple abnormal readings detected. Inspect the machine promptly.",
      anomalyCount: 3,
    },
    {
      id: "demo_sensor_offline",
      status: "unknown",
      metric: "temperature",
      unit: "C",
      values: [],
      message:
        "No recent sensor readings are available. Check sensor connectivity.",
      anomalyCount: 0,
    },
  ];

  return definitions.map((definition, index) => {
    const readings: Reading[] = definition.values.map((value, valueIndex) => ({
      id: -(index * 100 + valueIndex + 1),
      entity_id: definition.id,
      timestamp: new Date(
        now - (definition.values.length - valueIndex) * 5 * 60_000,
      ).toISOString(),
      metric: definition.metric,
      value,
      unit: definition.unit,
      is_anomaly:
        definition.status === "critical"
          ? valueIndex >= 3
          : definition.status === "warning" && valueIndex >= 3,
    }));

    const anomalyEvents: Anomaly[] = Array.from(
      { length: definition.anomalyCount },
      (_, eventIndex) => {
        const reading = readings[Math.max(0, readings.length - 1 - eventIndex)];
        return {
          id: -(index * 100 + eventIndex + 1),
          sensor_reading_id: reading?.id ?? 0,
          entity_id: definition.id,
          timestamp:
            reading?.timestamp ??
            new Date(now - eventIndex * 60_000).toISOString(),
          metric: definition.metric,
          value: reading?.value ?? 0,
          unit: definition.unit,
          anomaly_score:
            definition.status === "critical"
              ? 8.4 + eventIndex
              : 3.8 + eventIndex,
          history_count: 20,
        };
      },
    );

    const latest = readings[readings.length - 1] ?? null;
    const health: MachineHealth = {
      entity_id: definition.id,
      status: definition.status,
      message: definition.message,
      latest_reading_at: latest?.timestamp ?? null,
      readings_count: readings.length,
      anomalies_last_hour: definition.anomalyCount,
      assessed_at: new Date(now).toISOString(),
    };

    return {
      id: definition.id,
      health,
      latest,
      readings,
      anomalies: anomalyEvents,
      isDemo: true,
    };
  });
}

function App() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedMachine, setSelectedMachine] = useState(
    () => new URLSearchParams(window.location.search).get("machine") ?? "",
  );
  const [machineDetailsOpen, setMachineDetailsOpen] = useState(() =>
    Boolean(new URLSearchParams(window.location.search).get("machine")),
  );
  const [search, setSearch] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [currentPage, setCurrentPage] = useState<AppPage>("overview");
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);

  async function loadDashboard(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const [readingsResponse, anomaliesResponse] = await Promise.all([
        axios.get<Reading[]>(`${API}/readings`, {
          params: { limit: 1000 },
        }),
        axios.get<Anomaly[]>(`${API}/anomalies`, {
          params: { limit: 1000 },
        }),
      ]);
      setApiConnected(true);

      const readings = readingsResponse.data.filter(
        (reading) =>
          !isTestMachine(reading.entity_id) && isDisplayableReading(reading),
      );

      const anomalies = anomaliesResponse.data.filter(
        (anomaly) =>
          !isTestMachine(anomaly.entity_id) &&
          String(anomaly.metric ?? "")
            .trim()
            .toLowerCase() !== "mse" &&
          String(anomaly.unit ?? "")
            .trim()
            .toLowerCase() !== "string" &&
          String(anomaly.unit ?? "").trim() !== "" &&
          Number.isFinite(Number(anomaly.value)),
      );

      // Deduplicate entity IDs and sort deterministically so refreshes do not
      // reorder the fleet when the API returns records in a different order.
      const machineIds = Array.from(
        new Set([
          ...readings.map((item) => item.entity_id),
          ...anomalies.map((item) => item.entity_id),
        ]),
      ).sort((a, b) => a.localeCompare(b));

      const results = await Promise.all(
        machineIds.map(async (id): Promise<Machine> => {
          const machineReadings = readings
            .filter((item) => item.entity_id === id)
            .sort(
              (a, b) =>
                new Date(b.timestamp).getTime() -
                new Date(a.timestamp).getTime(),
            );

          const machineAnomalies = anomalies
            .filter((item) => item.entity_id === id)
            .sort(
              (a, b) =>
                new Date(b.timestamp).getTime() -
                new Date(a.timestamp).getTime(),
            );

          let health: MachineHealth | null = null;

          try {
            const response = await axios.get<MachineHealth>(
              `/api/v1/machines/${encodeURIComponent(id)}/health`,
            );
            health = response.data;
          } catch {
            // Keep the readings and alerts visible if health is unavailable.
          }

          return {
            id,
            health,
            latest: machineReadings[0] ?? null,
            readings: machineReadings,
            anomalies: machineAnomalies,
          };
        }),
      );

      // Demo machines are intentionally labelled and kept separate from live data.
      // Deduplicate by ID so an API entity can never be counted twice.
      const combinedById = new Map<string, Machine>();
      for (const machine of [...results, ...createDemoMachines()]) {
        if (!combinedById.has(machine.id))
          combinedById.set(machine.id, machine);
      }
      const combinedResults = Array.from(combinedById.values()).sort((a, b) => {
        // Keep demo machines together at the end and sort each group by display name.
        if (Boolean(a.isDemo) !== Boolean(b.isDemo)) return a.isDemo ? 1 : -1;
        return displayMachineName(a.id).localeCompare(displayMachineName(b.id));
      });
      setMachines(combinedResults);

      // Keep the selected machine stable across automatic refreshes.
      setSelectedMachine((current) => {
        if (
          current &&
          combinedResults.some((machine) => machine.id === current)
        )
          return current;
        return (
          combinedResults.find(
            (machine) =>
              machine.isDemo && getMachineStatus(machine) === "healthy",
          )?.id ??
          combinedResults[0]?.id ??
          ""
        );
      });
      const requestedMachine = new URLSearchParams(window.location.search).get(
        "machine",
      );
      if (
        requestedMachine &&
        combinedResults.some((machine) => machine.id === requestedMachine)
      ) {
        setSelectedMachine(requestedMachine);
        setMachineDetailsOpen(true);
      }

      setLastUpdated(new Date());
    } catch {
      setApiConnected(false);
      setError(
        "Could not load dashboard data. Check that the FastAPI backend is running and the API routes are available.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
    if (!autoRefreshEnabled) return;
    const timer = window.setInterval(() => void loadDashboard(true), 30000);
    return () => window.clearInterval(timer);
  }, [autoRefreshEnabled]);

  const filteredMachines = useMemo(
    () =>
      machines.filter((machine) => {
        const matchesSearch =
          machine.id.toLowerCase().includes(search.toLowerCase()) ||
          displayMachineName(machine.id)
            .toLowerCase()
            .includes(search.toLowerCase());
        const matchesStatus =
          statusFilter === "all" || getMachineStatus(machine) === statusFilter;
        return matchesSearch && matchesStatus;
      }),
    [machines, search, statusFilter],
  );

  const selected = machines.find((machine) => machine.id === selectedMachine);

  const counts = useMemo(() => {
    const result = {
      healthy: 0,
      warning: 0,
      critical: 0,
      unknown: 0,
    };

    machines.forEach((machine) => {
      const status = getMachineStatus(machine);
      result[status] += 1;
    });

    return result;
  }, [machines]);

  const statusFilterOptions: Array<{
    value: StatusFilter;
    label: string;
    count: number;
  }> = [
    { value: "all", label: "All", count: machines.length },
    { value: "healthy", label: "Healthy", count: counts.healthy },
    { value: "warning", label: "Warning", count: counts.warning },
    { value: "critical", label: "Critical", count: counts.critical },
    { value: "unknown", label: "Unknown", count: counts.unknown },
  ];

  const allAnomalies = useMemo(
    () =>
      machines
        .flatMap((machine) => machine.anomalies)
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        )
        .slice(0, 8),
    [machines],
  );

  const chartData = useMemo(() => {
    if (!selected) return [];

    return [...selected.readings]
      .filter((reading) => reading.metric === selected.latest?.metric)
      .sort(
        (a, b) =>
          new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
      )
      .slice(-30)
      .map((reading) => ({
        time: new Date(reading.timestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        timestamp: reading.timestamp,
        value: Number(reading.value),
        anomaly: reading.is_anomaly,
      }));
  }, [selected]);

  const latestValue = formatReadingValue(selected?.latest);
  const selectedStatus = selected ? getMachineStatus(selected) : "unknown";
  const latestIsFuture = isTimestampInFuture(selected?.latest?.timestamp);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Factory size={23} />
          </div>
          <div>
            <div className="brand-name">
              FactoryMind<span>AI</span>
            </div>
            <div className="brand-subtitle">INDUSTRIAL INTELLIGENCE</div>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="navigation">
          <button
            className={`nav-item ${currentPage === "overview" ? "active" : ""}`}
            onClick={() => setCurrentPage("overview")}
          >
            <LayoutDashboard size={18} />
            <span>Overview</span>
          </button>
          <button
            className={`nav-item ${currentPage === "machines" ? "active" : ""}`}
            onClick={() => setCurrentPage("machines")}
          >
            <Gauge size={18} />
            <span>Machines</span>
            <span className="nav-count">{machines.length}</span>
          </button>
          <button
            className={`nav-item ${currentPage === "anomalies" ? "active" : ""}`}
            onClick={() => setCurrentPage("anomalies")}
          >
            <Bell size={18} />
            <span>Anomaly Events</span>
            {allAnomalies.length > 0 && (
              <span className="nav-count alert-count">
                {allAnomalies.length}
              </span>
            )}
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-card">
            <div
              className={`connection-icon ${apiConnected === false ? "connection-offline" : ""}`}
            >
              {apiConnected === false ? (
                <WifiOff size={17} />
              ) : (
                <Wifi size={17} />
              )}
            </div>
            <div>
              <strong>API connection</strong>
              <span>
                {apiConnected === null
                  ? "Checking FastAPI…"
                  : apiConnected
                    ? "Connected to FastAPI"
                    : "Backend unavailable"}
              </span>
            </div>
            <span
              className={`connection-dot ${apiConnected === false ? "connection-dot-offline" : apiConnected === null ? "connection-dot-checking" : ""}`}
            />
          </div>
          <div className="nav-label">SYSTEM</div>
          <button
            className={`nav-item ${currentPage === "settings" ? "active" : ""}`}
            onClick={() => setCurrentPage("settings")}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>
          <div className="sidebar-footer">
            <span className="footer-dot" />
            FactoryMind AI
            <span className="version">v0.2</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />{" "}
            <strong>
              {currentPage === "settings"
                ? "Settings"
                : currentPage === "machines"
                  ? "Machines"
                  : currentPage === "anomalies"
                    ? "Anomaly Events"
                    : "Overview"}
            </strong>
          </div>
          <div className="topbar-actions">
            <span
              className={`live-indicator ${apiConnected === false ? "live-indicator-offline" : ""}`}
            >
              <span />{" "}
              {apiConnected === false
                ? "Backend disconnected"
                : apiConnected === null
                  ? "Connecting…"
                  : "Live + demo simulation"}
            </span>
            <button
              className="icon-button"
              title="Refresh dashboard"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
            >
              <RefreshCw size={17} className={refreshing ? "spin" : ""} />
            </button>
            <div className="avatar">FM</div>
          </div>
        </header>

        <div className="page-content">
          {currentPage === "settings" ? (
            <section className="settings-page">
              <div className="page-heading">
                <div>
                  <div className="eyebrow">SYSTEM CONFIGURATION</div>
                  <h1>Settings</h1>
                  <p>Manage dashboard monitoring and connection preferences.</p>
                </div>
              </div>

              <div className="settings-grid">
                <section className="panel settings-card">
                  <div className="panel-heading">
                    <div>
                      <h2>Monitoring preferences</h2>
                      <p>Control how the dashboard refreshes live data.</p>
                    </div>
                    <Activity size={19} className="heading-icon" />
                  </div>
                  <div className="settings-row">
                    <div>
                      <strong>Automatic refresh</strong>
                      <span>
                        Refresh machine readings and anomaly events every 30
                        seconds.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoRefreshEnabled}
                      className={`toggle-switch ${autoRefreshEnabled ? "toggle-on" : ""}`}
                      onClick={() =>
                        setAutoRefreshEnabled((enabled) => !enabled)
                      }
                    >
                      <span />
                    </button>
                  </div>
                  <div className="settings-row">
                    <div>
                      <strong>Refresh interval</strong>
                      <span>Current automatic refresh interval.</span>
                    </div>
                    <span className="settings-value">30 seconds</span>
                  </div>
                  <div className="settings-row">
                    <div>
                      <strong>Last successful update</strong>
                      <span>Time the dashboard last retrieved API data.</span>
                    </div>
                    <span className="settings-value">
                      {lastUpdated
                        ? lastUpdated.toLocaleTimeString()
                        : "Not available"}
                    </span>
                  </div>
                </section>

                <section className="panel settings-card">
                  <div className="panel-heading">
                    <div>
                      <h2>Backend connection</h2>
                      <p>
                        Current connection state reported by dashboard API
                        requests.
                      </p>
                    </div>
                    {apiConnected ? (
                      <Wifi size={19} className="heading-icon" />
                    ) : (
                      <WifiOff size={19} className="heading-icon" />
                    )}
                  </div>
                  <div className="connection-status-large">
                    <span
                      className={`connection-status-indicator ${apiConnected === false ? "offline" : apiConnected === null ? "checking" : ""}`}
                    />
                    <div>
                      <strong>
                        {apiConnected === null
                          ? "Checking connection"
                          : apiConnected
                            ? "Connected"
                            : "Disconnected"}
                      </strong>
                      <span>
                        {apiConnected
                          ? "FastAPI data endpoints responded successfully."
                          : apiConnected === false
                            ? "The dashboard could not retrieve live API data. Check that the backend is running."
                            : "Waiting for the first API response."}
                      </span>
                    </div>
                  </div>
                  <button
                    className="primary-action"
                    type="button"
                    onClick={() => void loadDashboard(true)}
                    disabled={refreshing}
                  >
                    <RefreshCw size={15} className={refreshing ? "spin" : ""} />
                    Test connection and refresh
                  </button>
                </section>

                <section className="panel settings-card settings-wide">
                  <div className="panel-heading">
                    <div>
                      <h2>Data integrity</h2>
                      <p>How FactoryMind AI presents machine information.</p>
                    </div>
                    <ShieldAlert size={19} className="heading-icon" />
                  </div>
                  <ul className="settings-list">
                    <li>
                      Live machine health is taken from the backend health
                      endpoint.
                    </li>
                    <li>
                      Stale or unverified readings remain classified as Unknown.
                    </li>
                    <li>
                      Demo machines are synthetic examples and are labelled
                      separately.
                    </li>
                    <li>
                      Anomaly scores are deviation signals, not failure
                      probabilities or confirmed root causes.
                    </li>
                  </ul>
                </section>
              </div>
            </section>
          ) : currentPage === "machines" ? (
            <section className="workspace-page">
              <div className="page-heading">
                <div>
                  <div className="eyebrow">ASSET MANAGEMENT</div>
                  <h1>Machines</h1>
                  <p>
                    Browse monitored equipment and open a complete machine
                    profile.
                  </p>
                </div>
              </div>
              <div className="panel workspace-list-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Machine directory</h2>
                    <p>{filteredMachines.length} matching assets</p>
                  </div>
                  <span className="subtle-pill">{machines.length} total</span>
                </div>
                <div className="search-box">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search machine ID or name..."
                  />
                </div>
                <div
                  className="machine-filters"
                  role="group"
                  aria-label="Filter machines by health status"
                >
                  {statusFilterOptions.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      className={`filter-chip ${statusFilter === option.value ? "filter-chip-active" : ""}`}
                      onClick={() => setStatusFilter(option.value)}
                      aria-pressed={statusFilter === option.value}
                    >
                      {option.label}
                      <span>{option.count}</span>
                    </button>
                  ))}
                </div>
                <div className="machine-list workspace-machine-list">
                  {filteredMachines.map((machine) => (
                    <button
                      key={machine.id}
                      type="button"
                      className="machine-row"
                      onClick={() => {
                        setSelectedMachine(machine.id);
                        setMachineDetailsOpen(true);
                      }}
                    >
                      <div className="machine-symbol">
                        <Factory size={20} />
                      </div>
                      <div className="machine-info">
                        <strong>{displayMachineName(machine.id)}</strong>
                        <span>
                          {machine.latest
                            ? `Latest: ${displayMetricName(machine.latest.metric)} · ${formatReadingValue(machine.latest)}`
                            : "No sensor reading"}
                          {machine.isDemo
                            ? " · Demo simulation"
                            : " · Live backend"}
                        </span>
                      </div>
                      <div className="machine-row-right">
                        <StatusBadge status={getMachineStatus(machine)} />
                        <ChevronRight size={16} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : currentPage === "anomalies" ? (
            <section className="workspace-page">
              <div className="page-heading">
                <div>
                  <div className="eyebrow">EVENT MONITORING</div>
                  <h1>Anomaly Events</h1>
                  <p>
                    Review detected deviations and investigate the affected
                    machine.
                  </p>
                </div>
              </div>
              <div className="panel workspace-list-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Recent anomaly events</h2>
                    <p>Latest recorded events across the fleet</p>
                  </div>
                  <span className="subtle-pill">
                    {machines.reduce((sum, m) => sum + m.anomalies.length, 0)}{" "}
                    events
                  </span>
                </div>
                {machines
                  .flatMap((machine) =>
                    machine.anomalies.map((event) => ({
                      ...event,
                      machineName: displayMachineName(machine.id),
                    })),
                  )
                  .sort(
                    (a, b) =>
                      new Date(b.timestamp).getTime() -
                      new Date(a.timestamp).getTime(),
                  )
                  .map((event) => (
                    <button
                      type="button"
                      className="alert-row alert-row-button"
                      key={`${event.entity_id}-${event.id}`}
                      onClick={() => {
                        setSelectedMachine(event.entity_id);
                        setMachineDetailsOpen(true);
                      }}
                    >
                      <span className="alert-icon">
                        <AlertTriangle size={17} />
                      </span>
                      <span className="alert-info">
                        <strong>
                          {event.machineName} ·{" "}
                          {displayMetricName(event.metric)}
                        </strong>
                        <span>
                          {event.value} {displayUnit(event.unit)} ·{" "}
                          {formatDate(event.timestamp)}
                        </span>
                        <small>
                          Anomaly score {Number(event.anomaly_score).toFixed(2)}{" "}
                          · {event.history_count} historical samples
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                {machines.every(
                  (machine) => machine.anomalies.length === 0,
                ) && (
                  <div className="empty-state">No anomaly events recorded.</div>
                )}
              </div>
            </section>
          ) : (
            <>
              <section className="page-heading">
                <div>
                  <div className="eyebrow">
                    INDUSTRIAL MONITORING / OVERVIEW
                  </div>
                  <h1>Machine Health Center</h1>
                  <p>
                    Monitor equipment health, sensor activity, and anomaly
                    events.
                  </p>
                </div>
                <div className="updated-label">
                  <Clock3 size={15} />
                  <span>
                    Updated{" "}
                    {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}
                  </span>
                </div>
              </section>

              {error && (
                <div className="error-banner">
                  <WifiOff size={19} />
                  <div>
                    <strong>Unable to load live data</strong>
                    <p>{error}</p>
                  </div>
                  <button onClick={() => void loadDashboard(true)}>
                    Retry
                  </button>
                </div>
              )}

              <div
                role="note"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 14px",
                  marginBottom: 18,
                  color: "#78551a",
                  background: "#fff7e6",
                  border: "1px solid #f3dfb3",
                  borderRadius: 9,
                  fontSize: 11,
                  lineHeight: 1.5,
                }}
              >
                <AlertTriangle size={17} />
                <span>
                  <strong>Demo simulation enabled.</strong> Machines labelled
                  “Demo” and their health states are synthetic examples for UI
                  testing. Other machines use backend health data.
                </span>
              </div>

              <section className="summary-grid">
                <SummaryCard
                  label="Total machines"
                  value={loading ? "—" : machines.length}
                  note="Machines with recorded data"
                  icon={<Factory size={20} />}
                  tone="blue"
                />
                <SummaryCard
                  label="Healthy"
                  value={loading ? "—" : counts.healthy}
                  note="No recent anomaly events"
                  icon={<CheckCircle2 size={20} />}
                  tone="green"
                />
                <SummaryCard
                  label="Needs attention"
                  value={loading ? "—" : counts.warning}
                  note="Recent anomalies detected"
                  icon={<AlertTriangle size={20} />}
                  tone="amber"
                />
                <SummaryCard
                  label="Critical"
                  value={loading ? "—" : counts.critical}
                  note="Multiple recent anomalies"
                  icon={<ShieldAlert size={20} />}
                  tone="red"
                />
              </section>

              <section className="content-grid">
                <div className="panel machine-panel" id="machine-section">
                  <div className="panel-heading">
                    <div>
                      <h2>Machine fleet</h2>
                      <p>Current status of monitored equipment</p>
                    </div>
                    <span className="subtle-pill">
                      {machines.length} machines
                    </span>
                  </div>

                  <div className="search-box">
                    <Search size={16} />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search machine ID or name..."
                    />
                  </div>

                  <div
                    className="machine-filters"
                    role="group"
                    aria-label="Filter machines by health status"
                  >
                    {statusFilterOptions.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={`filter-chip ${statusFilter === option.value ? "filter-chip-active" : ""}`}
                        onClick={() => setStatusFilter(option.value)}
                        aria-pressed={statusFilter === option.value}
                      >
                        {option.label}
                        <span>{option.count}</span>
                      </button>
                    ))}
                  </div>

                  {loading ? (
                    <div className="empty-state">
                      <RefreshCw className="spin" size={23} />
                      <span>Loading machine data...</span>
                    </div>
                  ) : filteredMachines.length === 0 ? (
                    <div className="empty-state">
                      <Factory size={25} />
                      <strong>No machines found</strong>
                      <span>
                        Submit sensor readings through the FastAPI endpoint to
                        populate the fleet.
                      </span>
                    </div>
                  ) : (
                    <div className="machine-list">
                      {filteredMachines.map((machine) => (
                        <button
                          key={machine.id}
                          className={`machine-row ${
                            selectedMachine === machine.id ? "selected" : ""
                          }`}
                          onClick={() => {
                            setSelectedMachine(machine.id);
                            setMachineDetailsOpen(true);
                          }}
                        >
                          <div className="machine-symbol">
                            <Factory size={20} />
                          </div>
                          <div className="machine-info">
                            <strong>{displayMachineName(machine.id)}</strong>
                            <span>
                              {machine.isDemo ? "DEMO SIMULATION · " : ""}
                              {machine.latest
                                ? `Latest: ${displayMetricName(machine.latest.metric)}`
                                : "No sensor reading"}
                            </span>
                          </div>
                          <div className="machine-row-right">
                            <StatusBadge status={getMachineStatus(machine)} />
                            <ChevronRight size={16} />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel detail-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Machine details</h2>
                      <p>Selected equipment overview</p>
                    </div>
                    <Activity size={19} className="heading-icon" />
                  </div>

                  {selected ? (
                    <>
                      <div className="selected-machine">
                        <div className="selected-machine-icon">
                          <Factory size={25} />
                        </div>
                        <div className="selected-machine-name">
                          <span>EQUIPMENT ID</span>
                          <h3>{displayMachineName(selected.id)}</h3>
                        </div>
                        <StatusBadge status={selectedStatus} />
                      </div>

                      <div className="detail-stats">
                        <div className="detail-stat">
                          <span>
                            Latest {displayMetricName(selected.latest?.metric)}
                          </span>
                          <strong>{latestValue}</strong>
                        </div>
                        <div className="detail-stat">
                          <span>Events · last hour</span>
                          <strong>
                            {selected.health?.anomalies_last_hour ?? 0}
                          </strong>
                        </div>
                      </div>

                      <div className="health-message">
                        {selected.health?.status === "critical" ? (
                          <ShieldAlert size={18} />
                        ) : selected.health?.status === "warning" ? (
                          <AlertTriangle size={18} />
                        ) : selected.health?.status === "healthy" ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <CircleHelp size={18} />
                        )}
                        <div>
                          <strong>
                            {latestIsFuture
                              ? "Timestamp needs review"
                              : `${statusLabels[selectedStatus]} status`}
                          </strong>
                          <p>
                            {latestIsFuture
                              ? "The latest reading is dated in the future. Check the sensor clock or demo data timestamp before relying on this status."
                              : (selected.health?.message ??
                                "Health assessment is not available.")}
                          </p>
                        </div>
                      </div>

                      <div className="detail-meta">
                        <span>Latest sensor update</span>
                        <strong>
                          {latestIsFuture
                            ? "Future timestamp"
                            : formatDate(selected.latest?.timestamp)}
                        </strong>
                      </div>
                      <div className="detail-meta">
                        <span>Readings in last hour</span>
                        <strong>{selected.health?.readings_count ?? 0}</strong>
                      </div>
                      <div className="detail-meta">
                        <span>Sensor connectivity</span>
                        <strong className="connected-label">
                          <span />
                          {latestIsFuture
                            ? "Check timestamp"
                            : selectedStatus === "unknown"
                              ? "Stale / unverified"
                              : "Reading received"}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <div className="empty-state detail-empty">
                      <CircleHelp size={24} />
                      <span>Select a machine to see its details.</span>
                    </div>
                  )}
                </div>
              </section>

              <section className="content-grid lower-grid">
                <div className="panel chart-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Sensor trend</h2>
                      <p>
                        {selected
                          ? `${displayMachineName(selected.id)} · ${displayMetricName(selected.latest?.metric)}`
                          : "Select a machine to view its readings"}
                      </p>
                    </div>
                    <div className="chart-legend">
                      <span /> Sensor value
                    </div>
                  </div>

                  {chartData.length < 2 ? (
                    <div className="empty-state chart-empty">
                      <Activity size={25} />
                      <strong>Not enough trend data</strong>
                      <span>
                        At least two readings for the same metric are needed to
                        draw a trend.
                      </span>
                    </div>
                  ) : (
                    <div className="chart-container">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={chartData}
                          margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                        >
                          <CartesianGrid
                            stroke="#e8edf3"
                            strokeDasharray="4 5"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="time"
                            tick={{ fill: "#8995a5", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: "#8995a5", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            labelFormatter={(label, payload) => {
                              const timestamp =
                                payload?.[0]?.payload?.timestamp;
                              return timestamp ? formatDate(timestamp) : label;
                            }}
                            contentStyle={{
                              borderRadius: 10,
                              border: "1px solid #e6ebf2",
                              fontSize: 12,
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="value"
                            name={selected?.latest?.metric ?? "Value"}
                            stroke="#3478f6"
                            strokeWidth={2.5}
                            dot={{ r: 3, fill: "#3478f6", strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  {selected?.latest && (
                    <div className="chart-footnote">
                      <Thermometer size={14} />
                      Showing the latest {chartData.length} readings for{" "}
                      {selected.latest.metric}. This chart uses recorded data.
                    </div>
                  )}
                </div>

                <div className="panel alerts-panel" id="alerts-section">
                  <div className="panel-heading">
                    <div>
                      <h2>Recent anomalies</h2>
                      <p>Confirmed anomaly events from the API</p>
                    </div>
                    <span className="alert-total">{allAnomalies.length}</span>
                  </div>

                  {allAnomalies.length === 0 ? (
                    <div className="empty-state alerts-empty">
                      <CheckCircle2 size={25} />
                      <strong>No recorded anomalies</strong>
                      <span>
                        Confirmed anomaly events will appear here automatically.
                      </span>
                    </div>
                  ) : (
                    <div className="alerts-list">
                      {allAnomalies.map((anomaly) => (
                        <button
                          type="button"
                          className={`alert-row alert-row-button ${selectedAnomaly?.id === anomaly.id && selectedAnomaly?.entity_id === anomaly.entity_id ? "alert-row-selected" : ""}`}
                          key={`${anomaly.entity_id}-${anomaly.id}`}
                          onClick={() => setSelectedAnomaly(anomaly)}
                          aria-label={`Investigate anomaly for ${displayMachineName(anomaly.entity_id)}`}
                        >
                          <div className="alert-icon">
                            <Zap size={17} />
                          </div>
                          <div className="alert-info">
                            <strong>
                              {displayMachineName(anomaly.entity_id)}
                            </strong>
                            <span>
                              {displayMetricName(anomaly.metric)}:{" "}
                              {formatReadingValue({
                                ...anomaly,
                                is_anomaly: true,
                              })}
                            </span>
                            <small>{formatDate(anomaly.timestamp)}</small>
                          </div>
                          <span className="event-score">
                            {Number(anomaly.anomaly_score).toFixed(1)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedAnomaly && (
                    <section className="investigation-panel" aria-live="polite">
                      <div className="investigation-heading">
                        <div>
                          <span className="investigation-eyebrow">
                            ANOMALY INVESTIGATION
                          </span>
                          <h3>
                            {displayMachineName(selectedAnomaly.entity_id)}
                          </h3>
                        </div>
                        <button
                          type="button"
                          className="investigation-close"
                          onClick={() => setSelectedAnomaly(null)}
                          aria-label="Close anomaly investigation"
                        >
                          ×
                        </button>
                      </div>
                      <p className="investigation-summary">
                        A confirmed anomaly was recorded for{" "}
                        {displayMetricName(
                          selectedAnomaly.metric,
                        ).toLowerCase()}
                        . Review the recorded measurement and detector context
                        below.
                      </p>
                      <div className="investigation-grid">
                        <div>
                          <span>Observed value</span>
                          <strong>
                            {formatReadingValue({
                              ...selectedAnomaly,
                              is_anomaly: true,
                            })}
                          </strong>
                        </div>
                        <div>
                          <span>Anomaly score</span>
                          <strong>
                            {Number(selectedAnomaly.anomaly_score).toFixed(2)}
                          </strong>
                        </div>
                        <div>
                          <span>Historical samples</span>
                          <strong>{selectedAnomaly.history_count}</strong>
                        </div>
                        <div>
                          <span>Reading reference</span>
                          <strong>#{selectedAnomaly.sensor_reading_id}</strong>
                        </div>
                      </div>
                      <div className="investigation-meta">
                        <span>Recorded</span>
                        <strong>{formatDate(selectedAnomaly.timestamp)}</strong>
                      </div>
                      <div className="investigation-meta">
                        <span>Detection method</span>
                        <strong>Robust modified Z-score</strong>
                      </div>
                      <p className="investigation-note">
                        The score measures deviation from recent historical
                        readings. It is an anomaly signal, not a confirmed root
                        cause or a machine-failure probability.
                      </p>
                    </section>
                  )}
                </div>
              </section>

              <footer className="page-footer">
                <span>FactoryMind AI · Machine Intelligence Platform</span>
                <span>
                  <span className="footer-dot" />{" "}
                  {autoRefreshEnabled
                    ? "Auto-refresh every 30 seconds"
                    : "Automatic refresh paused"}
                </span>
              </footer>
            </>
          )}

          {machineDetailsOpen && selected && (
            <div
              className="machine-modal-backdrop"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget)
                  setMachineDetailsOpen(false);
              }}
            >
              <section
                className="machine-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="machine-modal-title"
              >
                <header className="machine-modal-header">
                  <div className="machine-modal-title-wrap">
                    <div className="selected-machine-icon">
                      <Factory size={24} />
                    </div>
                    <div>
                      <div className="eyebrow">MACHINE PROFILE</div>
                      <h2 id="machine-modal-title">
                        {displayMachineName(selected.id)}
                      </h2>
                      <p>
                        {selected.isDemo
                          ? "DEMO SIMULATION DATA"
                          : "LIVE BACKEND DATA"}
                      </p>
                    </div>
                  </div>
                  <div className="machine-modal-actions">
                    <StatusBadge status={selectedStatus} />
                    <button
                      className="modal-icon-button"
                      type="button"
                      title="Close details"
                      onClick={() => setMachineDetailsOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                </header>
                <div className="machine-modal-body">
                  <div className="machine-modal-kpis">
                    <div className="detail-stat">
                      <span>
                        Latest {displayMetricName(selected.latest?.metric)}
                      </span>
                      <strong>{formatReadingValue(selected.latest)}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>Total readings loaded</span>
                      <strong>{selected.readings.length}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>Anomaly events</span>
                      <strong>{selected.anomalies.length}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>Events · last hour</span>
                      <strong>
                        {selected.health?.anomalies_last_hour ?? 0}
                      </strong>
                    </div>
                  </div>
                  <div className="health-message">
                    <Activity size={18} />
                    <div>
                      <strong>
                        {statusLabels[selectedStatus]} · Health assessment
                      </strong>
                      <p>
                        {selected.health?.message ??
                          "Health assessment is not available."}
                      </p>
                    </div>
                  </div>
                  <section className="machine-modal-section">
                    <div className="panel-heading">
                      <div>
                        <h3>Sensor history</h3>
                        <p>Chronological readings for this machine</p>
                      </div>
                      <span className="subtle-pill">
                        {selected.readings.length} records
                      </span>
                    </div>
                    {chartData.length >= 2 ? (
                      <div className="chart-container modal-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={chartData}
                            margin={{
                              top: 10,
                              right: 12,
                              left: -16,
                              bottom: 0,
                            }}
                          >
                            <CartesianGrid
                              stroke="rgba(148,170,202,.16)"
                              strokeDasharray="4 5"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="time"
                              tick={{ fill: "#91a4bd", fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: "#91a4bd", fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={{
                                background: "#101d30",
                                border: "1px solid rgba(148,170,202,.2)",
                                borderRadius: 9,
                                color: "#e7eef8",
                              }}
                            />
                            <Line
                              type="monotone"
                              dataKey="value"
                              name={selected.latest?.metric ?? "Value"}
                              stroke="#54a4ff"
                              strokeWidth={2.5}
                              dot={{ r: 3, fill: "#54a4ff", strokeWidth: 0 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="empty-state">
                        Not enough readings to plot a trend.
                      </div>
                    )}
                    <div className="modal-table-wrap">
                      <table className="machine-data-table">
                        <thead>
                          <tr>
                            <th>Timestamp</th>
                            <th>Metric</th>
                            <th>Value</th>
                            <th>Signal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selected.readings.slice(0, 20).map((reading) => (
                            <tr key={reading.id}>
                              <td>{formatDate(reading.timestamp)}</td>
                              <td>{displayMetricName(reading.metric)}</td>
                              <td>{formatReadingValue(reading)}</td>
                              <td>
                                <span
                                  className={`table-signal ${reading.is_anomaly ? "signal-anomaly" : "signal-normal"}`}
                                >
                                  {reading.is_anomaly ? "Anomaly" : "Normal"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {selected.readings.length === 0 && (
                        <div className="empty-state">
                          No sensor readings recorded for this machine.
                        </div>
                      )}
                    </div>
                  </section>
                  <section className="machine-modal-section">
                    <div className="panel-heading">
                      <div>
                        <h3>Anomaly history</h3>
                        <p>
                          Recorded anomaly events associated with this machine
                        </p>
                      </div>
                      <span className="alert-total">
                        {selected.anomalies.length}
                      </span>
                    </div>
                    {selected.anomalies.length ? (
                      <div className="modal-table-wrap">
                        <table className="machine-data-table">
                          <thead>
                            <tr>
                              <th>Recorded</th>
                              <th>Metric</th>
                              <th>Observed value</th>
                              <th>Anomaly score</th>
                              <th>History</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selected.anomalies.map((event) => (
                              <tr key={`${event.entity_id}-${event.id}`}>
                                <td>{formatDate(event.timestamp)}</td>
                                <td>{displayMetricName(event.metric)}</td>
                                <td>
                                  {formatReadingValue({
                                    ...event,
                                    is_anomaly: true,
                                  })}
                                </td>
                                <td>
                                  {Number(event.anomaly_score).toFixed(2)}
                                </td>
                                <td>{event.history_count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="empty-state">
                        No anomaly events recorded for this machine.
                      </div>
                    )}
                  </section>
                </div>
                <footer className="machine-modal-footer">
                  <span>
                    Data shown is limited to records currently loaded by the
                    dashboard API.
                  </span>
                  <button
                    type="button"
                    className="primary-action"
                    onClick={() =>
                      window.open(
                        `${window.location.origin}${window.location.pathname}?machine=${encodeURIComponent(selected.id)}`,
                        "_blank",
                        "noopener,noreferrer",
                      )
                    }
                  >
                    Open in new tab ↗
                  </button>
                </footer>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: string | number;
  note: string;
  icon: React.ReactNode;
  tone: "blue" | "green" | "amber" | "red";
}) {
  return (
    <div className="summary-card">
      <div className="summary-card-top">
        <span>{label}</span>
        <div className={`summary-icon ${tone}`}>{icon}</div>
      </div>
      <div className="summary-value">{value}</div>
      <div className="summary-note">{note}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: HealthStatus }) {
  return (
    <span className={`status-badge status-${status}`}>
      <span />
      {statusLabels[status]}
    </span>
  );
}

export default App;
