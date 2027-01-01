import { APPLICATION_STATUS, STEP_STATES } from "../constants";

const Pill = ({ config }) => (
  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${config.className}`}>{config.label}</span>
);
export const StatusBadge = ({ status }) => <Pill config={APPLICATION_STATUS[status] || APPLICATION_STATUS.submitted} />;
export const StepBadge = ({ state }) => <Pill config={STEP_STATES[state] || STEP_STATES.pending} />;
