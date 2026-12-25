import { CLASS_STYLES } from "../classes";
import { peopleLabel, plainCoordinates } from "../maps";
import type { EvidenceKind, HotspotDetail, ThermalClass } from "../types";
import MapsLink from "./MapsLink";

interface Props {
  detail: HotspotDetail | null;
  loading: boolean;
  /** Set when detail came from the snapshot file rather than the API. */
  fromSnapshot: boolean;
  /** Set when neither the API nor the snapshot had detail for this selection. */
  unavailable: boolean;
  /** Set when fetching the detail failed — distinct from it not existing. */
  error: string | null;
  onBack: () => void;
}

function metres(value: number | null): string {
  if (value === null) return "—";
  return value >= 1000 ? `${(value / 1000).toFixed(1)} km` : `${Math.round(value)} m`;
}

export interface CriterionLine {
  title: string;
  /** "neutral" is neither met nor failed: not judged, not evidence, or the model's note. */
  state: "met" | "unmet" | "neutral";
  detail: string;
}

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const mw = (value: unknown): string => (num(value) === null ? "—" : `${num(value)!.toFixed(1)} MW`);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/**
 * One line per criterion the rules (or the model) recorded, worded from the
 * recorded values and thresholds so it says what the rule actually decided.
 */
export function formatCriterion(c: Record<string, unknown>): CriterionLine {
  const passed = c.passed === true;
  const met: CriterionLine["state"] = passed ? "met" : "unmet";
  switch (c.criterion) {
    case "context_surveyed":
      return {
        title: "Industrial survey",
        state: met,
        detail: passed
          ? "Mapped industry around this location was checked"
          : "Not surveyed: whether industry is nearby can't be said either way",
      };
    case "industrial_proximity": {
      const threshold = num(c.threshold_m) === null ? "the threshold" : metres(num(c.threshold_m));
      const facility = typeof c.facility === "string" && c.facility ? ` (${c.facility})` : "";
      if (num(c.distance_m) === null) {
        return { title: "Near industry", state: met, detail: "No mapped industrial feature within 10 km" };
      }
      return {
        title: "Near industry",
        state: met,
        detail: passed
          ? `Nearest mapped industry is ${metres(num(c.distance_m))} away${facility}, within ${threshold}`
          : `Nearest mapped industry is ${metres(num(c.distance_m))} away${facility}, beyond ${threshold}`,
      };
    }
    case "recurrence": {
      const days = num(c.distinct_days) ?? 0;
      const needed = num(c.threshold_days);
      const window = num(c.global_window_days);
      const rule = needed !== null && window !== null
        ? `persistent needs ${needed} of the ${window} days of data`
        : "below the persistence threshold";
      return {
        title: "Recurs over many days",
        state: met,
        detail: passed
          ? `Seen on ${plural(days, "day")} (${rule}), over ${plural(num(c.observations) ?? 0, "satellite pass", "satellite passes")}`
          : `Not persistent: seen on ${plural(days, "day")}; ${rule}`,
      };
    }
    case "upper_excursion": {
      if (c.baseline_usable !== true) {
        return { title: "Above its usual level", state: "neutral", detail: "Not judged: too few observations to know its usual level" };
      }
      const ratio = num(c.ratio) === null ? "—" : `${num(c.ratio)}×`;
      const rule = `needs ≥ ${num(c.ratio_threshold) ?? "—"}× and ≥ ${num(c.absolute_floor_mw) ?? "—"} MW`;
      return {
        title: "Above its usual level",
        state: met,
        detail: `${passed ? "Yes" : "No marked jump"}: its 90th-percentile heat ${mw(c.p90_frp_mw)} is ${ratio} its median ${mw(c.median_frp_mw)} (${rule})`,
      };
    }
    case "vegetation_context": {
      const cover = typeof c.land_cover === "string" ? c.land_cover : "unknown";
      return cover === "unknown"
        ? { title: "Land cover", state: "neutral", detail: "Unknown: no mapped land parcel nearby, so not evidence either way" }
        : { title: "Land cover", state: met, detail: `${cover}, from the nearest mapped land parcel (approximate)` };
    }
    case "no_rule_matched":
      return { title: "No class fits", state: "unmet", detail: "The evidence meets no class's criteria, so it is left unclassified" };
    case "model_consulted": {
      const top = num(c.top_probability);
      const floor = num(c.abstain_below);
      return {
        title: "Model estimate",
        state: "neutral",
        detail: passed
          ? `Used only because the rules couldn't decide: top probability ${top ?? "—"}`
          : `The model declined: its top probability ${top ?? "—"} is below ${floor ?? "its minimum"}`,
      };
    }
    case "model_class_suppressed": {
      const label = typeof c.suppressed_label === "string" && c.suppressed_label in CLASS_STYLES
        ? CLASS_STYLES[c.suppressed_label as ThermalClass].shortLabel
        : "a class";
      return {
        title: "Model guess not shown",
        state: "neutral",
        detail: `It guessed "${label}", but its measured precision for that class (${num(c.measured_precision) ?? "—"}) is below the ${num(c.minimum_precision) ?? "—"} needed`,
      };
    }
    default:
      return {
        title: String(c.criterion ?? "Condition").replace(/_/g, " "),
        state: met,
        detail: typeof c.note === "string" ? c.note : "",
      };
  }
}

const CRITERION_ICON: Record<CriterionLine["state"], string> = { met: "✓", unmet: "—", neutral: "·" };

const KIND_LABEL: Record<EvidenceKind, string> = {
  observed: "Measured",
  derived: "Computed",
  absent: "Not established",
};

export default function DetailPanel({
  detail,
  loading,
  fromSnapshot,
  unavailable,
  error,
  onBack,
}: Props) {
  const back = (
    <button type="button" className="back-button" onClick={onBack}>
      ← Back to feed
    </button>
  );

  if (loading) {
    return (
      <div className="detail">
        {back}
        <p className="detail__empty">Loading detail…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="detail">
        {back}
        <h2 className="detail__label">Detail could not be loaded</h2>
        <p className="detail__absent">
          {error} This is a failed download, not an absence of evidence. Check
          the connection and select the location again.
        </p>
      </div>
    );
  }

  if (unavailable) {
    return (
      <div className="detail">
        {back}
        <h2 className="detail__label">Detail unavailable</h2>
        <p className="detail__empty">
          This build of the snapshot has no stored evidence for this location,
          either because it was exported without per-location detail or because
          the file could not be found. Nothing is shown rather than a partial
          panel. Select another mark, or run the API to see detail for any
          detection.
        </p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="detail">
        {back}
        <p className="detail__empty">No detail was returned for this location.</p>
      </div>
    );
  }

  const { observation: obs, persistence: p, context: ctx, classification: cls } = detail;

  return (
    <div className="detail">
      {back}
      <div className="detail__heading">
        <span className={`dot dot--lg dot--${cls.label}`} aria-hidden="true" />
        <h2 className="detail__label">{cls.display_label}</h2>
      </div>
      <p className="detail__coords">
        <span className="turn__coords" title="Paste into any map search">
          {plainCoordinates(detail.latitude, detail.longitude)}
        </span>{" "}
        <MapsLink latitude={detail.latitude} longitude={detail.longitude} />
      </p>

      {/* Where the verdict came from, and — for rules — that a probability
          would be meaningless rather than merely missing. */}
      <div className="detail__origin">
        {cls.source === "rule" ? (
          <>
            <span className="chip chip--rule">Deterministic rules</span>
            <span className="detail__origin-note">
              Decided by thresholds over this location's multi-day history. No
              probability is reported, because a threshold comparison does not
              have one.
            </span>
          </>
        ) : (
          <>
            <span className="chip chip--model">Model estimate</span>
            <span className="detail__origin-note">
              {cls.abstained
                ? "The model declined to classify this detection."
                : `Single-observation estimate${
                    cls.confidence !== null
                      ? `, probability ${cls.confidence.toFixed(2)}`
                      : ""
                  }. Used only because the rules could not decide.`}
            </span>
          </>
        )}
      </div>

      {cls.criteria && cls.criteria.length > 0 && (
        <div className="criteria-card">
          <h3 className="section-title">How this was decided</h3>
          <ul className="criteria-list">
            {cls.criteria.map((c, idx) => {
              const item = formatCriterion(c);
              return (
                <li key={idx} className={`criteria-item is-${item.state}`}>
                  <span className="criteria-icon" aria-hidden="true">
                    {CRITERION_ICON[item.state]}
                  </span>
                  <div className="criteria-body">
                    <span className="criteria-title">{item.title}</span>
                    <span className="criteria-detail">{item.detail}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="detail__caution">{detail.caution}</p>

      {fromSnapshot && (
        <p className="detail__snapshot">
          From the snapshot file, not a live query. The timestamp is the real
          acquisition time.
        </p>
      )}

      {detail.evidence.length > 0 && (
        <>
          <h3 className="section-title">Evidence</h3>
          <ul className="evidence">
            {detail.evidence.map((item) => (
              <li key={item.statement} className={`evidence__item evidence__item--${item.kind}`}>
                <span className={`evidence__kind evidence__kind--${item.kind}`}>
                  {KIND_LABEL[item.kind]}
                </span>
                <span className="evidence__text">{item.statement}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="section-title">Measured by satellite</h3>
      <div className="detail__card">
        <dl className="kv">
          <dt>Coordinates</dt>
          <dd>
            {detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)}
          </dd>
          <dt>Acquired</dt>
          <dd>{new Date(detail.acquired_at).toLocaleString()}</dd>
          <dt>Platform</dt>
          <dd>
            {obs.satellite} / {obs.instrument}
          </dd>
          <dt>Fire radiative power</dt>
          <dd>{obs.frp_mw.toFixed(2)} MW</dd>
          <dt>Brightness (4 µm)</dt>
          <dd>{obs.brightness_k.toFixed(1)} K</dd>
          <dt>Brightness (11 µm)</dt>
          <dd>{obs.brightness_long_k.toFixed(1)} K</dd>
          <dt>Dual-band separation</dt>
          <dd>{obs.dual_band_delta_k.toFixed(1)} K</dd>
          <dt>Source confidence</dt>
          <dd>
            {obs.confidence_tier}
            {obs.confidence_raw !== obs.confidence_tier && ` (${obs.confidence_raw})`}
          </dd>
          <dt>Day / night</dt>
          <dd>{obs.day_night === "D" ? "Day" : "Night"}</dd>
        </dl>
      </div>

      <h3 className="section-title">Computed from history</h3>
      {p ? (
        <div className="detail__card">
          <dl className="kv">
            <dt>Distinct days</dt>
            <dd>
              {p.distinct_days} of {p.window_days}
            </dd>
            <dt>Observations</dt>
            <dd>{p.observation_count}</dd>
            <dt>Median FRP</dt>
            <dd>{p.median_frp_mw.toFixed(2)} MW</dd>
            <dt>90th percentile FRP</dt>
            <dd>{p.p90_frp_mw.toFixed(2)} MW</dd>
            <dt>Deviation ratio</dt>
            <dd>
              {p.deviation_ratio !== null ? (
                `${p.deviation_ratio.toFixed(2)}x`
              ) : (
                <span className="kv__absent">baseline too thin</span>
              )}
            </dd>
            <dt>Night fraction</dt>
            <dd>{(p.night_fraction * 100).toFixed(0)}%</dd>
            <dt>First seen</dt>
            <dd>{new Date(p.first_seen).toLocaleDateString()}</dd>
            <dt>Last seen</dt>
            <dd>{new Date(p.last_seen).toLocaleDateString()}</dd>
          </dl>
        </div>
      ) : (
        <p className="detail__empty">No history computed for this location.</p>
      )}

      <h3 className="section-title">Geographic context</h3>
      {ctx.coverage === "not_surveyed" ? (
        <p className="detail__absent">
          Industrial infrastructure here has not been surveyed. This is a gap in
          our coverage, not evidence that no industry is nearby.
        </p>
      ) : (
        <div className="detail__card">
          <dl className="kv">
            <dt>Nearest facility</dt>
            <dd>{ctx.nearest_facility_name ?? "unnamed / none within 10 km"}</dd>
            <dt>Category</dt>
            <dd>{ctx.nearest_facility_category ?? "—"}</dd>
            <dt>Distance</dt>
            <dd>{metres(ctx.distance_to_facility_m)}</dd>
            <dt>Facilities within 5 km</dt>
            <dd>{ctx.facilities_within_5km}</dd>
            <dt>Land cover</dt>
            <dd>{ctx.land_cover}</dd>
            <dt>People within 5 km</dt>
            <dd>
              {ctx.population_5km !== undefined && ctx.population_5km !== null
                ? `${peopleLabel(ctx.population_5km)} (WorldPop 2020 estimate)`
                : "No figure: outside the population data, or not computed in this build"}
            </dd>
          </dl>
        </div>
      )}
    </div>
  );
}
