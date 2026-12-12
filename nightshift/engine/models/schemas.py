"""Versioned integration contract. Time intervals are half-open slot indices."""
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from typing_extensions import NotRequired, TypedDict


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Source(Model):
    name: str
    url: str
    retrieved_at: datetime


class Vulnerability(Model):
    cve_id: str = Field(pattern=r"^CVE-\d{4}-\d{4,}$")
    vendor: str
    product: str
    description: str
    published_at: datetime | None = None
    cvss_score: float | None = Field(default=None, ge=0, le=10)
    cvss_version: str | None = None
    cvss_source: str | None = None
    cvss_vector: str | None = None
    cvss_alternatives: list[dict] = Field(default_factory=list)
    epss_probability: float | None = Field(default=None, ge=0, le=1)
    epss_percentile: float | None = Field(default=None, ge=0, le=1)
    epss_date: str | None = None
    kev: bool | None = None
    kev_added_date: str | None = None
    ransomware: Literal["Known", "Unknown"] = "Unknown"
    sources: list[Source] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    inclusion_reason: str


class Window(Model):
    start: int = Field(ge=0, le=336)
    end: int = Field(gt=0, le=336)

    @model_validator(mode="after")
    def ordered(self):
        if self.end <= self.start:
            raise ValueError("Window end must exceed start")
        return self


class Gateway(Model):
    id: str = Field(min_length=1)
    name: str
    product: str
    vulnerability_ids: list[str]
    redundancy_group: str
    capacity: int = Field(gt=0, le=10000)
    patch_duration_slots: int = Field(gt=0, le=336)
    engineers_required: int = Field(default=1, gt=0, le=20)
    maintenance_windows: list[Window]
    patch_available_slot: int = Field(default=0, ge=0, le=336)
    patch_available: bool = True
    exposure: float = Field(default=1, ge=0, le=2)
    initially_available: bool = True


class Service(Model):
    id: str
    name: str
    criticality: float = Field(gt=0, le=10)
    minimum_capacity: int = Field(ge=0, le=100000)
    gateway_ids: list[str] = Field(min_length=1)


class Inventory(Model):
    id: str
    name: str
    synthetic: Literal[True] = True
    gateways: list[Gateway] = Field(min_length=1, max_length=20)
    services: list[Service] = Field(min_length=1, max_length=30)
    assumptions: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def references(self):
        gateway_ids = [g.id for g in self.gateways]
        service_ids = [s.id for s in self.services]
        if len(set(gateway_ids)) != len(gateway_ids) or len(set(service_ids)) != len(service_ids):
            raise ValueError("Gateway and service IDs must each be unique")
        if set(gateway_ids) & set(service_ids):
            raise ValueError("Gateway and service IDs must use separate namespaces")
        for gateway in self.gateways:
            if len(set(gateway.vulnerability_ids)) != len(gateway.vulnerability_ids):
                raise ValueError(f"Duplicate vulnerability reference on {gateway.id}")
        for service in self.services:
            if len(set(service.gateway_ids)) != len(service.gateway_ids):
                raise ValueError(f"Duplicate gateway reference on {service.id}")
            if not set(service.gateway_ids) <= set(gateway_ids):
                raise ValueError(f"Unknown gateway reference on {service.id}")
        return self


class Scenario(Model):
    id: str
    probability: float = Field(ge=0, le=1)
    missing_epss: float = Field(ge=0, le=1)
    missing_cvss: float = Field(ge=0, le=10)
    epss_multiplier: float = Field(default=1, ge=0, le=5)
    unknown_kev_urgency: float = Field(default=0, ge=0, le=1)
    cvss_conflict_policy: Literal["selected", "maximum"] = "selected"


def default_scenarios():
    return [
        Scenario(id="nominal", probability=0.5, missing_epss=0.1, missing_cvss=7),
        Scenario(id="higher-risk", probability=0.3, missing_epss=0.35, missing_cvss=8.5, epss_multiplier=1.25, cvss_conflict_policy="maximum"),
        Scenario(id="missing-data-stress", probability=0.2, missing_epss=0.8, missing_cvss=9.5, unknown_kev_urgency=0.25, cvss_conflict_policy="maximum"),
    ]


class RiskModelConfig(Model):
    base_weight: float = Field(default=0.15, ge=0, le=1)
    epss_weight: float = Field(default=0.50, ge=0, le=1)
    kev_weight: float = Field(default=0.35, ge=0, le=1)
    severity_exponent: float = Field(default=1, ge=0.25, le=3)
    clinical_weight: float = Field(default=1, ge=0, le=1)
    exposure_exponent: float = Field(default=1, ge=0.25, le=3)
    aggregation: Literal["max", "capped_sum"] = "max"

    @model_validator(mode="after")
    def normalised_weights(self):
        if abs(self.base_weight + self.epss_weight + self.kev_weight - 1) > 1e-8:
            raise ValueError("Risk base, EPSS and KEV weights must sum to one")
        return self


class OptimiseRequest(Model):
    inventory_id: Literal["demo", "missing-intelligence", "limited-engineers", "reduced-windows", "redundancy-loss", "high-demand", "uncertain-inputs"] = "demo"
    inventory: Inventory | None = None
    horizon_slots: int = Field(default=16, ge=1, le=96)
    slot_minutes: int = Field(default=30, ge=5, le=120)
    engineers: int = Field(default=2, ge=0, le=20)
    risk_aversion: float = Field(default=0.5, ge=0, le=5)
    scenarios: list[Scenario] = Field(default_factory=default_scenarios, min_length=1, max_length=8)
    start_time: datetime = datetime(2026, 12, 12, 22, 0, tzinfo=timezone.utc)
    seed: int = Field(default=42, ge=0, le=2147483647)
    solver_seconds: float = Field(default=5, ge=0.05, le=30)
    include_baselines: bool = True
    baseline_set: Literal["legacy", "extended"] = "legacy"
    risk_model: RiskModelConfig = Field(default_factory=RiskModelConfig)
    evidence_dataset: Literal["original", "expanded"] = "original"
    study_case_id: Literal["disclosed"] | None = None

    @model_validator(mode="after")
    def probabilities(self):
        if abs(sum(s.probability for s in self.scenarios) - 1) > 1e-8:
            raise ValueError("Scenario probabilities must sum to 1")
        if len({s.id for s in self.scenarios}) != len(self.scenarios):
            raise ValueError("Scenario IDs must be unique")
        if self.start_time.tzinfo is None:
            raise ValueError("start_time requires an ISO 8601 timezone")
        if self.study_case_id and (self.inventory is not None or self.evidence_dataset != "original"):
            raise ValueError("The disclosed frozen study case uses its original inventory and evidence snapshot")
        return self


class ScheduledJob(Model):
    gateway_id: str
    start_slot: int = Field(ge=0)
    end_slot: int = Field(gt=0)
    vulnerability_ids: list[str]
    explanation: str


class UnscheduledJob(Model):
    gateway_id: str
    reason: str


class RiskSummary(Model):
    gateway_id: str
    scenario_risks: dict[str, float]
    expected_risk: float
    worst_case_risk: float
    cvss_priority: float
    epss_priority: float
    kev_count: int
    missing_fields: list[str]
    explanation: list[str]


class AvailabilityCheck(TypedDict):
    slot: int
    service_id: str
    available_capacity: int
    required_capacity: int
    valid: bool


class RiskTrajectoryPoint(TypedDict):
    slot: int
    scenario_risks: dict[str, float]
    expected_risk: float
    worst_case_risk: float


class ScheduleMetrics(TypedDict):
    cumulative_risk: float
    worst_case_cumulative_risk: float
    scenario_cumulative_risk: dict[str, float]
    residual_risk: float
    completed_jobs: int
    deferred_jobs: int
    availability_violations: int
    kev_mean_completion_slot: float | None
    kev_mean_completion_hours_censored: float | None
    kev_deferred_instances: int
    objective: float
    risk_units: str
    kev_time_note: str
    solver_objective_note: NotRequired[str]


class ValidationResult(Model):
    valid: bool
    violations: list[str]
    availability: list[AvailabilityCheck]


class SolverCertificate(Model):
    objective_type: Literal["nominal_only", "scenario_expectation", "mean_plus_worst_case"]
    integer_incumbent: int
    integer_best_bound: int
    integer_relative_gap: float
    primary_integer_incumbent: int
    primary_integer_best_bound: int
    primary_relative_gap: float
    primary_index_hours: float
    primary_bound_index_hours: float
    risk_scale: int
    probability_scale: int
    aversion_scale: int
    lexicographic_multiplier: int
    deferred_tie_break: int
    effective_risk_aversion: float
    note: str


class ScheduleConstraints(Model):
    force_gateways: list[str] = Field(default_factory=list)
    complete_by_slot: dict[str, int] = Field(default_factory=dict)


class ScheduleResult(Model):
    method: str
    status: str
    solver_status: str
    scheduled_jobs: list[ScheduledJob]
    unscheduled_jobs: list[UnscheduledJob]
    risks: list[RiskSummary]
    risk_trajectory: list[RiskTrajectoryPoint]
    metrics: ScheduleMetrics
    validation: ValidationResult
    runtime_seconds: float
    objective_bound: float | None = None
    optimality_gap: float | None = None
    certificate: SolverCertificate | None = None
    planning_risks: list[RiskSummary] | None = None
    decision_constraints: ScheduleConstraints | None = None


class OptimiseResponse(Model):
    schema_version: Literal["1.0"] = "1.0"
    synthetic: Literal[True] = True
    generated_at: datetime
    request: OptimiseRequest
    inventory: Inventory
    result: ScheduleResult
    baselines: list[ScheduleResult]
    sources: list[Source]
    assumptions: list[str]


class CounterfactualRequest(Model):
    request: OptimiseRequest = Field(default_factory=OptimiseRequest)
    action: Literal["force_gateway", "complete_earlier", "add_engineers", "extend_windows", "change_aversion"]
    gateway_id: str | None = None
    complete_by_slot: int | None = Field(default=None, ge=1, le=96)
    additional_engineers: int = Field(default=1, ge=1, le=10)
    additional_window_slots: int = Field(default=2, ge=1, le=48)
    alternative_risk_aversion: float = Field(default=1, ge=0, le=5)

    @model_validator(mode="after")
    def action_arguments(self):
        if self.action in ("force_gateway", "complete_earlier") and not self.gateway_id:
            raise ValueError("This counterfactual requires gateway_id")
        if self.action == "complete_earlier" and self.complete_by_slot is None:
            raise ValueError("complete_earlier requires complete_by_slot")
        return self


class CounterfactualResponse(Model):
    schema_version: Literal["1.0"] = "1.0"
    synthetic: Literal[True] = True
    action: str
    reference: ScheduleResult
    alternative: ScheduleResult
    reference_request: OptimiseRequest
    alternative_request: OptimiseRequest
    reference_inventory: Inventory
    alternative_inventory: Inventory
    comparison: dict
    binding_constraints: dict
    limitations: list[str]
