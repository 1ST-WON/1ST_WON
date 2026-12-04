import type { ReactNode } from "react";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import {
  ATTEMPT_LABELS,
  IDENTITY_LABELS,
  OPERATION_LABELS,
  REGISTRATION_LABELS,
  VERIFICATION_LABELS,
  type AttemptStatus,
  type IdentityStatus,
  type OperationStatus,
  type RegistrationStatus,
  type VerificationStatus,
} from "../types";

export const panel =
  "rounded-2xl border border-line bg-white px-6 py-5 shadow-card";
export const rowClass = (selected: boolean) =>
  `relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"}`;
export const linkClass =
  "font-medium text-foreground before:absolute before:inset-0";

const REG: Record<RegistrationStatus, StatusTone> = {
  PENDING: "progress",
  VERIFIED: "done",
  FAILED: "fail",
  REVOKED: "neutral",
};
const VER: Record<VerificationStatus, StatusTone> = {
  PENDING: "progress",
  VERIFIED: "done",
  REJECTED: "fail",
  EXPIRED: "neutral",
  REVOKED: "neutral",
};
const IDN: Record<IdentityStatus, StatusTone> = {
  PENDING: "progress",
  REGISTERED: "done",
  VERIFIED: "done",
  FAILED: "fail",
  REVOKED: "neutral",
};
const OPS: Record<OperationStatus, StatusTone> = {
  PENDING: "neutral",
  PROCESSING: "progress",
  WAITING_APPROVAL: "caution",
  WAITING_FINALITY: "interim",
  RECONCILING: "interim",
  COMPLETED: "done",
  FAILED: "fail",
  ON_HOLD: "fail",
};
const ATT: Record<AttemptStatus, StatusTone> = {
  CREATED: "neutral",
  SIGNED: "neutral",
  SUBMITTED: "progress",
  MINED: "interim",
  FINALIZED: "done",
  REVERTED: "fail",
  UNKNOWN: "fail",
  REPLACED: "caution",
  REJECTED: "fail",
};

export const RegistrationText = ({
  status,
}: {
  status: RegistrationStatus;
}) => <StatusText tone={REG[status]}>{REGISTRATION_LABELS[status]}</StatusText>;
export const VerificationText = ({
  status,
}: {
  status: VerificationStatus;
}) => <StatusText tone={VER[status]}>{VERIFICATION_LABELS[status]}</StatusText>;
export const IdentityText = ({ status }: { status: IdentityStatus }) => (
  <StatusText tone={IDN[status]}>{IDENTITY_LABELS[status]}</StatusText>
);
export const OperationText = ({ status }: { status: OperationStatus }) => (
  <StatusText tone={OPS[status]}>{OPERATION_LABELS[status]}</StatusText>
);
export const AttemptText = ({ status }: { status: AttemptStatus }) => (
  <StatusText tone={ATT[status]}>{ATTEMPT_LABELS[status]}</StatusText>
);

export function InfoRows({
  rows,
  labelWidth = 150,
}: {
  rows: Array<[string, ReactNode]>;
  labelWidth?: number;
}) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
          className="grid border-b border-line/70 text-small last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
          <dd className="break-all px-3 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const th = "px-3 py-3 font-medium";
